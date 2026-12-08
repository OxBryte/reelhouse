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
```

Turborepo runs tasks across all of them:

| Command | What it does |
|---|---|
| `npm run dev` | Start the site on port 5195 |
| `npm run check` | Lint, type-check and test everything |
| `npm run build` | Build everything for production |
| `npm run db:generate` | Make a migration after changing `packages/db/src/schema.ts` |
| `npm run db:migrate` | Apply migrations |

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

## Before a public launch

- Add a limit on sign-in attempts, email confirmation and password reset.
- Films stream from the Internet Archive, which can be slow. Copy them to your own storage.
- Check each film's rights for your country. Old films can be free in the US but not elsewhere,
  and some restored versions or music may have their own rights.
- Age ratings marked on the open films are our own guess, not official.

Local test account (only exists on the machine that made it): `demo@reelhouse.test` / `popcorn-demo-1`
