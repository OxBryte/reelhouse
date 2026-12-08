import { describe, expect, it } from "vitest";
import { BREAK_SECONDS, buildLineup, moodScore } from "./lineup";
import catalog from "../data/films.json";
import { MOODS, type LineupFilm, type Moods } from "./types";

const films = catalog as unknown as LineupFilm[];
const moods = (m: Partial<Moods>): Moods => ({ tense: 0, funny: 0, heartfelt: 0, adventurous: 0, spooky: 0, mindbending: 0, ...m });
const film = (id: string, minutes: number, m: Partial<Moods>): LineupFilm =>
  ({ id, name: id, year: 2000, duration: minutes * 60, moods: moods(m), backdrop: null, genres: [], rating: "G", synopsis: "" });

describe("buildLineup", () => {
  it("never runs past the budget, for any mood and length", () => {
    for (const mood of MOODS)
      for (let min = 5; min <= 240; min += 7)
        for (const seed of [0, 1, 2]) {
          const l = buildLineup(films, [mood], min * 60, seed);
          expect(l.total).toBeLessThanOrEqual(min * 60);
          const real = l.slots.reduce((s, x) => s + x.film.duration, 0) + Math.max(0, l.slots.length - 1) * BREAK_SECONDS;
          expect(l.total).toBe(real);
        }
  });
  it("accepts a film that exactly fills the time", () => {
    expect(buildLineup([film("a", 30, { funny: 3 })], ["funny"], 30 * 60).slots).toHaveLength(1);
  });
  it("leaves out films that don't suit the mood", () => {
    const l = buildLineup([film("scary", 20, { spooky: 3 }), film("silly", 20, { funny: 3 })], ["funny"], 3600);
    expect(l.slots.map((s) => s.film.id)).toEqual(["silly"]);
  });
  it("returns an empty programme when nothing fits", () => {
    expect(buildLineup(films, ["funny"], 30).slots).toEqual([]);
  });
  it("never repeats a film and is stable for a seed", () => {
    const a = buildLineup(films, ["funny"], 5400, 4);
    expect(new Set(a.slots.map((s) => s.film.id)).size).toBe(a.slots.length);
    expect(buildLineup(films, ["funny"], 5400, 4)).toEqual(a);
  });
  it("scores a perfect mood match as 1", () => {
    expect(moodScore(film("a", 10, { funny: 3 }), ["funny"])).toBe(1);
  });
});
