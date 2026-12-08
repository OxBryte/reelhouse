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
- **Activity**: every change, who made it, and when.

## Before a public launch

- Add a limit on sign-in attempts, email confirmation and password reset.
- Convert every film (`npm run jobs -- add all`, about 25 GB) and move `.media` to object storage
  behind a CDN. `services/transcoder/src/storage.ts` is the one place to change.
- Check each film's rights for your country. Old films can be free in the US but not elsewhere,
  and some restored versions or music may have their own rights.
- Age ratings marked on the open films are our own guess, not official.

Local test account (only exists on the machine that made it): `demo@reelhouse.test` / `popcorn-demo-1`
