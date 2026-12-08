import { MOODS, type LineupFilm, type Mood } from "./types";

/** Gap between films so people can stretch. */
export const BREAK_SECONDS = 120;
const MAX_FILMS = 5;

export type Slot = { film: LineupFilm; start: number; end: number };
export type Lineup = { slots: Slot[]; total: number; spare: number; match: number };

/** 0..1: how well a film suits the chosen moods, judged against its own strongest moods. */
export function moodScore(film: LineupFilm, moods: Mood[]): number {
  if (!moods.length) return 0.6;
  const wanted = moods.reduce((sum, m) => sum + film.moods[m], 0) / (moods.length * 3);
  const best = Math.max(...moods.map((m) => film.moods[m])) / 3;
  return 0.6 * wanted + 0.4 * best;
}

/** Deterministic noise, so one seed always gives the same programme. */
function noise(id: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/**
 * Picks the films that best fit a time budget and a mood.
 *
 * It's a 0/1 knapsack over whole minutes, limited to MAX_FILMS. A film's value is
 * its minutes times its mood match squared, so a close match wins over filler but
 * the programme still uses the time it was given. Runtimes round up, so the real
 * programme never runs past the budget.
 */
export function buildLineup(films: LineupFilm[], moods: Mood[], budgetSeconds: number, seed = 0): Lineup {
  // A break follows every film but the last, so give the budget one free break.
  const cap = Math.floor((budgetSeconds + BREAK_SECONDS) / 60);
  const pool = films
    .map((film) => ({
      film,
      cost: Math.ceil((film.duration + BREAK_SECONDS) / 60),
      score: moodScore(film, moods),
    }))
    .filter((c) => c.cost <= cap && c.score >= (moods.length ? 0.35 : 0));

  type Cell = { value: number; picks: number[] };
  const best: (Cell | null)[][] = Array.from({ length: MAX_FILMS + 1 }, () => Array<Cell | null>(cap + 1).fill(null));
  best[0][0] = { value: 0, picks: [] };
  pool.forEach((c, i) => {
    const value = c.film.duration * c.score * c.score * (seed ? 0.55 + 0.9 * noise(c.film.id, seed) : 1);
    for (let n = MAX_FILMS - 1; n >= 0; n--)
      for (let t = cap - c.cost; t >= 0; t--) {
        const from = best[n][t];
        if (!from) continue;
        const into = best[n + 1][t + c.cost];
        if (!into || from.value + value > into.value)
          best[n + 1][t + c.cost] = { value: from.value + value, picks: [...from.picks, i] };
      }
  });

  let winner: Cell = { value: 0, picks: [] };
  for (const row of best) for (const cell of row) if (cell && cell.value > winner.value) winner = cell;

  // Shorts first, feature last, like a real cinema programme.
  const chosen = winner.picks.map((i) => pool[i]).sort((a, b) => a.film.duration - b.film.duration);
  let clock = 0;
  const slots = chosen.map(({ film }, i) => {
    if (i) clock += BREAK_SECONDS;
    const start = clock;
    clock += film.duration;
    return { film, start, end: clock };
  });
  const playing = chosen.reduce((s, c) => s + c.film.duration, 0);
  return {
    slots,
    total: clock,
    spare: Math.max(0, budgetSeconds - clock),
    match: playing ? chosen.reduce((s, c) => s + c.score * c.film.duration, 0) / playing : 0,
  };
}

export function isMood(value: string): value is Mood {
  return (MOODS as readonly string[]).includes(value);
}
