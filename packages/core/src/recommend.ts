import { MOODS, type Film, type Mood } from "./types";

/**
 * Recommendations from three sources, blended:
 *  - content: films that share traits (genre, mood, director, cast, era, length) with what
 *    the profile enjoyed. Rare traits count for more than common ones.
 *  - co-watching: films that other profiles who liked the same things also liked.
 *  - popularity: what's being watched, which carries new profiles until they have history.
 * Results are then spread out so a row isn't ten versions of the same film.
 */

// ---------------------------------------------------------------- signals

/** Everything we know about one profile and one title. */
export type Engagement = {
  titleId: string;
  /** -1 not for me, 1 like, 2 love */
  rating?: number | null;
  /** Seconds watched and film length. */
  position?: number | null;
  duration?: number | null;
  inList?: boolean;
  at: Date;
};

export type Signal = { titleId: string; weight: number; verb: "loved" | "liked" | "watched" | "saved" | "skipped" | "disliked" };

const DAY = 86_400_000;
/** Taste drifts: a signal is worth half as much after this many days, but never less than a third. */
export const HALF_LIFE_DAYS = 45;

/** How much one engagement says about taste, and which way. */
export function toSignal(e: Engagement, now = new Date()): Signal | null {
  const frac = e.position != null && e.duration ? Math.min(1, e.position / e.duration) : null;
  let weight = 0;
  let verb: Signal["verb"] = "watched";
  if (e.rating === 2) { weight = 2; verb = "loved"; }
  else if (e.rating === 1) { weight = 1.2; verb = "liked"; }
  else if (e.rating === -1) { weight = -1.5; verb = "disliked"; }
  else if (frac != null) {
    if (frac >= 0.9) weight = 1;
    else if (frac >= 0.5) weight = 0.6;
    // Gave it a real go, then walked away early: a mild no.
    else if ((e.position ?? 0) >= 120 && frac < 0.15) { weight = -0.4; verb = "skipped"; }
    else weight = 0.15;
  }
  if (e.inList) {
    if (weight === 0) verb = "saved";
    weight += e.rating === -1 ? 0 : 0.5;
  }
  if (weight === 0) return null;
  const days = Math.max(0, (now.getTime() - e.at.getTime()) / DAY);
  const decay = Math.max(1 / 3, 0.5 ** (days / HALF_LIFE_DAYS));
  return { titleId: e.titleId, weight: weight * decay, verb };
}

// ---------------------------------------------------------------- content vectors

export type Vector = Map<string, number>;

/** Each film's traits as weighted tokens, before rarity is applied. */
export function traits(f: Film): Vector {
  const v: Vector = new Map();
  const add = (k: string, w: number) => { if (w > 0) v.set(k, (v.get(k) ?? 0) + w); };
  for (const g of f.genres) add(`genre:${g}`, 1);
  for (const m of MOODS) add(`mood:${m}`, (f.moods[m] ?? 0) / 3 * 1.2);
  if (f.director) add(`director:${f.director}`, 0.8);
  for (const c of f.cast.slice(0, 4)) add(`cast:${c}`, 0.5);
  if (f.year) add(`decade:${Math.floor(f.year / 10) * 10}`, 0.4);
  add(`length:${f.duration <= 20 * 60 ? "short" : f.duration <= 75 * 60 ? "medium" : "feature"}`, 0.5);
  return v;
}

export const dot = (a: Vector, b: Vector) => {
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  let s = 0;
  for (const [k, x] of small) { const y = big.get(k); if (y) s += x * y; }
  return s;
};

const norm = (v: Vector) => Math.sqrt(dot(v, v));

function normalise(v: Vector): Vector {
  const n = norm(v);
  if (!n) return v;
  return new Map([...v].map(([k, x]) => [k, x / n]));
}

export type FilmIndex = { films: Map<string, Film>; vectors: Map<string, Vector> };

/** Unit vectors for every film, with traits weighted by how rare they are in the catalogue. */
export function buildIndex(films: Film[]): FilmIndex {
  const raw = films.map((f) => [f.id, traits(f)] as const);
  const df = new Map<string, number>();
  for (const [, v] of raw) for (const k of v.keys()) df.set(k, (df.get(k) ?? 0) + 1);
  const idf = (k: string) => Math.log((films.length + 1) / ((df.get(k) ?? 0) + 1)) + 1;
  return {
    films: new Map(films.map((f) => [f.id, f])),
    vectors: new Map(raw.map(([id, v]) => [id, normalise(new Map([...v].map(([k, x]) => [k, x * idf(k)])))])),
  };
}

/** How alike two films are, from 0 to 1. */
export const contentSimilarity = (index: FilmIndex, a: string, b: string) => {
  const va = index.vectors.get(a), vb = index.vectors.get(b);
  return va && vb ? dot(va, vb) : 0;
};

/** The profile's taste as one vector: liked films pull towards their traits, disliked push away. */
export function tasteVector(index: FilmIndex, signals: Signal[]): Vector {
  const taste: Vector = new Map();
  for (const s of signals) {
    const v = index.vectors.get(s.titleId);
    if (!v) continue;
    for (const [k, x] of v) taste.set(k, (taste.get(k) ?? 0) + x * s.weight);
  }
  return normalise(taste);
}

/** A friendly "92% match" from -1..1 taste similarity. Unknown taste reads as no match. */
export function matchPercent(taste: Vector, film: Vector): number | null {
  if (!taste.size) return null;
  const c = dot(taste, film);
  return Math.max(1, Math.min(99, Math.round(55 + 50 * c)));
}

// ---------------------------------------------------------------- co-watching

export type CoWatch = Map<string, Map<string, number>>;

/**
 * Item-to-item similarity from what profiles enjoyed together. `histories` holds each
 * profile's liked titles. Pairs seen only once are ignored, and small counts are shrunk
 * so one coincidence doesn't look like a pattern.
 */
export function buildCoWatch(histories: string[][], minSupport = 2, shrink = 3): CoWatch {
  const n = new Map<string, number>();
  const pairs = new Map<string, number>();
  for (const h of histories) {
    const ids = [...new Set(h)].sort();
    for (const id of ids) n.set(id, (n.get(id) ?? 0) + 1);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const key = `${ids[i]}\u0000${ids[j]}`;
      pairs.set(key, (pairs.get(key) ?? 0) + 1);
    }
  }
  const out: CoWatch = new Map();
  const put = (a: string, b: string, s: number) => { let m = out.get(a); if (!m) out.set(a, (m = new Map())); m.set(b, s); };
  for (const [key, c] of pairs) {
    if (c < minSupport) continue;
    const [a, b] = key.split("\u0000");
    const s = (c / Math.sqrt(n.get(a)! * n.get(b)!)) * (c / (c + shrink));
    put(a, b, s);
    put(b, a, s);
  }
  return out;
}

export const coSimilarity = (co: CoWatch | undefined, a: string, b: string) => co?.get(a)?.get(b) ?? 0;

/** Play counts to 0..1, on a log scale so one smash hit doesn't flatten the rest. */
export function popularityScores(plays: Map<string, number>): Map<string, number> {
  const max = Math.max(0, ...plays.values());
  if (!max) return new Map();
  return new Map([...plays].map(([id, c]) => [id, Math.log1p(c) / Math.log1p(max)]));
}

// ---------------------------------------------------------------- ranking

export type Reason =
  | { kind: "because"; titleId: string; verb: Signal["verb"] }
  | { kind: "mood"; mood: Mood }
  | { kind: "popular" };

export type Rec = { id: string; score: number; match: number | null; reason: Reason };

export type RecommendInput = {
  index: FilmIndex;
  signals: Signal[];
  candidates: string[];
  coWatch?: CoWatch;
  popularity?: Map<string, number>;
  n?: number;
  /** 1 ranks purely by score; lower values trade score for variety. */
  diversity?: number;
};

export const WEIGHTS = { content: 0.6, collab: 0.4, popular: 0.12 };

function topMood(f: Film): Mood {
  return MOODS.reduce((best, m) => ((f.moods[m] ?? 0) > (f.moods[best] ?? 0) ? m : best), MOODS[0]);
}

/** Ranks candidates for one profile, with a reason for each pick. */
export function recommend({ index, signals, candidates, coWatch, popularity, n = 12, diversity = 0.75 }: RecommendInput): Rec[] {
  const total = signals.reduce((s, x) => s + Math.abs(x.weight), 0);
  const warm = signals.some((s) => s.weight > 0);
  const taste = tasteVector(index, signals);
  const scored = candidates.flatMap((id): Rec[] => {
    const film = index.films.get(id);
    const vec = index.vectors.get(id);
    if (!film || !vec) return [];
    let content = 0, collab = 0;
    let best: { s: Signal; pull: number } | null = null;
    for (const s of signals) {
      const c = contentSimilarity(index, s.titleId, id);
      const k = coSimilarity(coWatch, s.titleId, id);
      content += s.weight * c;
      collab += s.weight * k;
      const pull = s.weight * (WEIGHTS.content * c + WEIGHTS.collab * k);
      if (s.weight > 0 && (!best || pull > best.pull)) best = { s, pull };
    }
    const pop = popularity?.get(id) ?? 0;
    const score = warm && total
      ? (WEIGHTS.content * content + WEIGHTS.collab * collab) / total + WEIGHTS.popular * pop
      : pop + 0.001 * (vec.size ? 1 : 0);
    const reason: Reason = !warm ? (pop > 0 ? { kind: "popular" } : { kind: "mood", mood: topMood(film) })
      : best && best.pull > 0.05 ? { kind: "because", titleId: best.s.titleId, verb: best.s.verb }
      : { kind: "mood", mood: topMood(film) };
    return [{ id, score, match: matchPercent(taste, vec), reason }];
  });
  return diversify(index, scored, n, diversity);
}

/**
 * Maximal marginal relevance: each next pick is the best balance of its own score and
 * how different it is from the picks already made.
 */
export function diversify(index: FilmIndex, recs: Rec[], n: number, lambda: number): Rec[] {
  if (!recs.length) return [];
  const pool = [...recs].sort((a, b) => b.score - a.score);
  const hi = pool[0].score, lo = pool.at(-1)!.score;
  const scale = (s: number) => (hi === lo ? 1 : (s - lo) / (hi - lo));
  const picked: Rec[] = [];
  while (picked.length < n && pool.length) {
    let bestAt = 0, bestValue = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const overlap = picked.reduce((m, p) => Math.max(m, contentSimilarity(index, p.id, pool[i].id)), 0);
      const value = lambda * scale(pool[i].score) - (1 - lambda) * overlap;
      if (value > bestValue) { bestValue = value; bestAt = i; }
    }
    picked.push(pool.splice(bestAt, 1)[0]);
  }
  return picked;
}

/** Films most like one film, for "More like this" and "Because you watched". */
export function similarTo(index: FilmIndex, id: string, candidates: string[], coWatch?: CoWatch, n = 6): { id: string; score: number }[] {
  return candidates
    .filter((c) => c !== id)
    .map((c) => ({ id: c, score: WEIGHTS.content * contentSimilarity(index, id, c) + WEIGHTS.collab * coSimilarity(coWatch, id, c) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

/**
 * The seeds for "Because you watched X" rows: the strongest recent positive signals,
 * skipping any too alike to an earlier seed so two rows don't show the same films.
 */
export function pickSeeds(index: FilmIndex, signals: Signal[], count = 2, maxOverlap = 0.8): Signal[] {
  const seeds: Signal[] = [];
  for (const s of [...signals].filter((x) => x.weight > 0).sort((a, b) => b.weight - a.weight)) {
    if (!index.films.has(s.titleId)) continue;
    if (seeds.some((p) => contentSimilarity(index, p.titleId, s.titleId) > maxOverlap)) continue;
    seeds.push(s);
    if (seeds.length === count) break;
  }
  return seeds;
}
