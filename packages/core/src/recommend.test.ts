import { describe, expect, it } from "vitest";
import {
  buildCoWatch, buildIndex, contentSimilarity, diversify, matchPercent, pickSeeds, popularityScores,
  recommend, similarTo, tasteVector, toSignal, type Signal,
} from "./recommend";
import type { Film, Moods } from "./types";

const moods = (m: Partial<Moods>): Moods => ({ tense: 0, funny: 0, heartfelt: 0, adventurous: 0, spooky: 0, mindbending: 0, ...m });
const film = (id: string, genres: string[], m: Partial<Moods>, extra: Partial<Film> = {}): Film => ({
  id, name: id, kind: "film", year: 1960, synopsis: "", genres, rating: "PG", backdrop: null, poster: null,
  duration: 90 * 60, moods: moods(m), director: `dir-${id}`, cast: [], video: "", source: "", license: "", ...extra,
});

const FILMS = [
  film("night", ["Horror"], { spooky: 3, tense: 2 }, { director: "Romero" }),
  film("dawn", ["Horror"], { spooky: 3, tense: 2 }, { director: "Romero" }),
  film("carnival", ["Horror"], { spooky: 2, mindbending: 1 }),
  film("bunny", ["Animation", "Comedy"], { funny: 3 }, { duration: 10 * 60, year: 2008 }),
  film("sprite", ["Animation", "Comedy"], { funny: 2, spooky: 1 }, { duration: 10 * 60, year: 2021 }),
  film("detour", ["Noir"], { tense: 3 }),
  film("general", ["Silent", "Comedy"], { funny: 2, adventurous: 2 }, { year: 1926 }),
];
const index = buildIndex(FILMS);
const ids = FILMS.map((f) => f.id);
const sig = (titleId: string, weight: number, verb: Signal["verb"] = "liked"): Signal => ({ titleId, weight, verb });

describe("toSignal", () => {
  const now = new Date("2026-12-01");
  it("weighs ratings above watching", () => {
    expect(toSignal({ titleId: "a", rating: 2, at: now }, now)!.weight).toBe(2);
    expect(toSignal({ titleId: "a", position: 95, duration: 100, at: now }, now)!.weight).toBe(1);
    expect(toSignal({ titleId: "a", rating: -1, at: now }, now)!.weight).toBeLessThan(-1);
  });
  it("reads an early walk-out as a mild no", () => {
    const s = toSignal({ titleId: "a", position: 300, duration: 5400, at: now }, now)!;
    expect(s.weight).toBeLessThan(0);
    expect(s.verb).toBe("skipped");
  });
  it("fades old signals but never to nothing", () => {
    const old = toSignal({ titleId: "a", rating: 2, at: new Date("2026-10-17") }, now)!;
    expect(old.weight).toBeCloseTo(1, 1);
    expect(toSignal({ titleId: "a", rating: 2, at: new Date("2020-01-01") }, now)!.weight).toBeCloseTo(2 / 3, 5);
  });
  it("ignores titles with nothing to go on", () => {
    expect(toSignal({ titleId: "a", at: now }, now)).toBeNull();
  });
});

describe("content similarity", () => {
  it("finds the same-director horror closest", () => {
    expect(contentSimilarity(index, "night", "dawn")).toBeGreaterThan(contentSimilarity(index, "night", "carnival"));
    expect(contentSimilarity(index, "night", "carnival")).toBeGreaterThan(contentSimilarity(index, "night", "bunny"));
  });
  it("is 1 for a film and itself", () => {
    expect(contentSimilarity(index, "bunny", "bunny")).toBeCloseTo(1);
  });
});

describe("recommend", () => {
  it("follows taste and says why", () => {
    const recs = recommend({ index, signals: [sig("night", 2, "loved")], candidates: ids.filter((i) => i !== "night"), n: 3, diversity: 1 });
    expect(recs[0].id).toBe("dawn");
    expect(recs[0].reason).toEqual({ kind: "because", titleId: "night", verb: "loved" });
    expect(recs[0].match).toBeGreaterThan(recs[2].match!);
  });
  it("pushes away from dislikes", () => {
    const recs = recommend({ index, signals: [sig("bunny", 1), sig("night", -1.5, "disliked")], candidates: ["dawn", "sprite", "general"], diversity: 1 });
    expect(recs.at(-1)!.id).toBe("dawn");
  });
  it("uses co-watching to find what content alone would miss", () => {
    const co = buildCoWatch([["detour", "general"], ["detour", "general"], ["detour", "general", "bunny"]]);
    const withCo = recommend({ index, signals: [sig("detour", 2)], candidates: ["general", "carnival"], coWatch: co, diversity: 1 });
    expect(withCo[0].id).toBe("general");
  });
  it("falls back to popularity for a new profile", () => {
    const popularity = popularityScores(new Map([["sprite", 40], ["general", 3]]));
    const recs = recommend({ index, signals: [], candidates: ids, popularity, n: 2 });
    expect(recs[0]).toMatchObject({ id: "sprite", reason: { kind: "popular" }, match: null });
  });
});

describe("buildCoWatch", () => {
  it("ignores pairs seen once and is symmetric", () => {
    const co = buildCoWatch([["a", "b"], ["a", "b"], ["a", "c"]]);
    expect(co.get("a")?.get("b")).toBe(co.get("b")?.get("a"));
    expect(co.get("a")?.has("c")).toBe(false);
  });
  it("trusts more evidence more", () => {
    const few = buildCoWatch([["a", "b"], ["a", "b"]]).get("a")!.get("b")!;
    const many = buildCoWatch(Array.from({ length: 10 }, () => ["a", "b"])).get("a")!.get("b")!;
    expect(many).toBeGreaterThan(few);
    expect(many).toBeLessThan(1);
  });
});

describe("diversify", () => {
  it("swaps a near-duplicate for something different when asked", () => {
    const recs = [{ id: "night", score: 1 }, { id: "dawn", score: 0.95 }, { id: "bunny", score: 0.5 }].map((r) => ({ ...r, match: null, reason: { kind: "popular" as const } }));
    expect(diversify(index, recs, 2, 1).map((r) => r.id)).toEqual(["night", "dawn"]);
    expect(diversify(index, recs, 2, 0.5).map((r) => r.id)).toEqual(["night", "bunny"]);
  });
});

describe("helpers", () => {
  it("similarTo leaves out the film itself", () => {
    const out = similarTo(index, "bunny", ids, undefined, 3);
    expect(out.map((x) => x.id)).not.toContain("bunny");
    expect(out[0].id).toBe("sprite");
  });
  it("pickSeeds avoids two seeds that would make the same row", () => {
    const seeds = pickSeeds(index, [sig("night", 2), sig("dawn", 1.9), sig("bunny", 1)], 2);
    expect(seeds.map((s) => s.titleId)).toEqual(["night", "bunny"]);
  });
  it("matchPercent stays within 1 to 99", () => {
    const taste = tasteVector(index, [sig("night", 2)]);
    expect(matchPercent(taste, index.vectors.get("dawn")!)).toBeLessThanOrEqual(99);
    expect(matchPercent(new Map(), index.vectors.get("dawn")!)).toBeNull();
  });
});
