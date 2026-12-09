# Reelhouse

A streaming app in the style of Netflix, with one extra idea: **Showtime**.
Say how long you have and how you feel, and it plans a film night that ends on time.

## Run it

You need Node 20.9+ and Postgres.

```bash
npm install
cp apps/web/.env.example apps/web/.env.local
createdb reelhouse
npm run db:migrate
npm run dev
```

Open http://localhost:5195.

To add current movies and trailers, get a free key from https://www.themoviedb.org/settings/api,
put it in `apps/web/.env.local` as `TMDB_API_KEY`, and restart.

## How the code is laid out

```
apps/web         the viewer site (Next.js)
packages/core    film list, shared types, the Showtime planner and its tests
packages/db      database tables, migrations and connection
services/transcoder  the video worker: turns films into adaptive streams
```

Turborepo runs tasks across all of them:

| Command | What it does |
|---|---|
| `npm run dev` | Start the site on port 5195 |
| `npm run check` | Lint, type-check and test everything |
| `npm run build` | Build everything for production |
| `npm run db:generate` | Make a migration after changing `packages/db/src/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run worker` | Start the video worker |
| `npm run jobs -- add charge spring` | Queue films for conversion (`all` for every film) |
| `npm run jobs -- list` | Show recent conversion jobs |
| `npm run make-admin -- <email>` | Give an account access to the studio (`--remove` to take it away) |

Rebuilding the film list from the Internet Archive needs ffmpeg:
`npm run catalog:probe -w @reelhouse/core`, then `npm run catalog:publish -w @reelhouse/core`.

## What's inside

- Accounts, up to 5 profiles, kids profiles (G and PG only)
- Home rows, genres, search, My List, likes, picks based on likes
- Video player: resume, speed, keyboard keys, picture in picture, up next
- Showtime: `packages/core/src/lineup.ts`, with tests beside it

Built with Next.js 16, TypeScript, Tailwind, Postgres and Drizzle. Passwords are hashed with scrypt.

## How Showtime picks films

It is a knapsack problem: fit the best films into a fixed number of minutes.
Each film has a 0 to 3 score for six moods. A film is worth its length times its mood match squared,
so a close match beats filler. Breaks count as time, and lengths round up, so a plan never runs over.

## How films are streamed

Films start out as single files on the Internet Archive. The worker in `services/transcoder` turns each
one into a stream the player can adapt to the viewer's connection:

1. **Queue.** Jobs live in Postgres. Workers take one at a time with `FOR UPDATE SKIP LOCKED`, so you can
   run several. A job that fails is retried after 1, 4 and 16 minutes; a worker that goes quiet for
   10 minutes has its job handed to another.
2. **Encode.** One ffmpeg pass makes up to three qualities (720p, 540p, 360p; never larger than the source)
   as HLS in 6-second pieces. Keyframes line up across qualities so the player can switch without a glitch.
3. **Analyse.** A second pass over the smallest quality makes the scrub pictures (sheets of 100 small frames
   plus a WebVTT index) and finds black gaps, which suggest where the intro ends and the credits begin.
4. **Subtitles.** Any `.srt` files the Archive holds for the film are converted to WebVTT.
5. **Publish.** Everything is built in a scratch folder, then moved into `.media/<film>/r<n>` in one step,
   so viewers never see half a film.

The site serves those files through `/media/<film>/<token>/...`, where the token is signed with
`MEDIA_SECRET` and expires after 6 to 12 hours. Films that haven't been converted still play from the Archive.

In the player: **c** cycles subtitles, **s** skips the intro, **i** shows playback stats.

## The studio

Admins get a **Studio** link in the account menu (`/studio`). Everyone else gets a 404 there.

- **Overview**: streaming coverage, storage, plays per day, most watched, workers online.
- **Library**: every film with its stream status, qualities, subtitles and markers. Select films to convert them.
- **Film editor**: set Skip Intro and credits times from a preview player, or go back to what the worker
  detected. Upload `.srt` or `.vtt` subtitles, which survive later conversions.
- **Conversions**: live progress, cancel and retry. Workers check in every few seconds, so you can see who's online.
- **Members**: every account, its plan and status, and monthly revenue.
- **Activity**: every change, who made it, and when.

## Recommendations

The home page's **Top picks** and **Because you…** rows, and the match score on each film, come from
`packages/core/src/recommend.ts`. It blends three things:

- **What the film is like.** Genres, moods, director, cast, decade and length, with rare traits counting for
  more than common ones. Films you loved pull picks towards them; films you marked "Not for me", or gave up on
  early, push picks away. Older signals count for less (half after 45 days).
- **What other people watched together.** Films that profiles who liked yours also liked. One coincidence
  isn't enough: a pair needs at least two profiles behind it.
- **What's popular**, which carries brand-new profiles until they have history.

Picks are spread out so a row isn't five versions of the same film, and each says why it's there.
The shared part of the model is rebuilt every 10 minutes.

## Watch parties

**Watch together** on any film opens a party with an 8-letter invite code. Up to 8 people on any account can
join with the link. Everyone stays on the same second of the film; there's chat, and reactions float over the picture.

- The host has the remote, and can hand it to everyone. If the host leaves, it passes to whoever has been there
  longest, so the film never gets stuck.
- The server keeps one record per party: "at this moment the film was at this point, playing or paused".
  Each viewer measures the gap between their clock and the server's, works out where the film should be, and
  plays a little faster or slower to catch up, or jumps if they're more than 2 seconds out.
- Updates go out through Postgres `LISTEN/NOTIFY` and a live event stream to each viewer, so it works with
  more than one server and needs nothing else running.
- Parties count towards each viewer's own screen limit and picture quality. Kids profiles can't join, since parties have open chat.

## Plans and accounts

New accounts pick a plan before they can watch. Everyone gets one 7-day free trial.

| Plan | Price | Picture | Screens at once | Profiles |
| --- | --- | --- | --- | --- |
| Basic | $6.99 | 540p | 1 | 2 |
| Standard | $11.99 | 720p | 2 | 5 |
| Premium | $16.99 | 720p | 4 | 5 |

The server enforces each limit, so changing the page or the player doesn't get around them:

- **Picture**: the signed media link carries the plan's top quality. Higher qualities are removed
  from the playlist and refused if asked for directly.
- **Screens**: the player checks in every 30 seconds while it plays. When every screen is busy,
  the next one is told who's watching and asked to wait.
- **Profiles**: after a downgrade, the newest profiles over the limit are kept but can't be opened.

Upgrades start straight away and charge the difference for the rest of the month. Downgrades also start
straight away, with no refund; the next bill is the lower price. A failed payment leaves 3 days to fix it.
Admins can watch without a plan.

**Payments.** With no Stripe key set, a built-in demo checkout runs the same flow without asking for a
card, and the billing page has buttons to fake a renewal or a declined card. To use real Stripe
test mode, put a test key (`sk_test_...`) in `apps/web/.env.local` as `STRIPE_SECRET_KEY`. Products and
prices are created on first use. Then forward webhooks:

```bash
stripe listen --forward-to localhost:5195/api/billing/stripe
```

and set `STRIPE_WEBHOOK_SECRET` to the secret it prints. Pay with Stripe's test card `4242 4242 4242 4242`.

**Accounts.** Sign-ups get a confirmation email; there's also password reset, email change, a list of signed-in
devices, and account deletion (which cancels the plan). Sign-in allows 5 wrong passwords per email and 30 per
address in 15 minutes. Emails go to an `outbox` table rather than out to the world: read them at
`/dev/mail` (anyone in development, admins only in production).

## Tests

```bash
npm run check                          # lint, types and unit tests
npm run test:e2e -w @reelhouse/web     # browser tests
```

The browser tests (Playwright, `apps/web/e2e`) sign up, pay with demo payments, watch, reset passwords,
run a two-person watch party, and check that plan limits hold even when the page is bypassed. Every run
wipes and rebuilds its own database, `reelhouse_e2e` (it refuses to touch one whose name doesn't end in
`_e2e`), and serves a production build on port 5296 from `.next-e2e`, so it can run beside `npm run dev`.
TMDB and Stripe are switched off for tests. Locally they use the installed Chrome. Set `E2E_FRESH=1` to
rebuild the test server after changing app code; otherwise a running one is reused.

`DEMO_TOOLS=1` turns on the demo billing buttons in a production build, as the tests and a portfolio demo need.

GitHub Actions (`.github/workflows/ci.yml`) runs both on every pull request, with Postgres as a service,
and keeps the Playwright report when something fails.

## Before a public launch

- Send the `outbox` through a real mail service (Postmark, Resend or SES) from a small worker.
- Swap Stripe test keys for live ones and turn on Stripe Tax if you charge outside the US.
- Convert every film (`npm run jobs -- add all`, about 25 GB) and move `.media` to object storage
  behind a CDN. `services/transcoder/src/storage.ts` is the one place to change.
- Check each film's rights for your country. Old films can be free in the US but not elsewhere,
  and some restored versions or music may have their own rights.
- Age ratings marked on the open films are our own guess, not official.

Local test account (only exists on the machine that made it): `demo@reelhouse.test` / `popcorn-demo-1`
