import "server-only";
import { cache } from "react";
import { and, eq, gt, sql } from "drizzle-orm";
import { FILMS, filmsFor, getFilm, toTitle } from "@reelhouse/core/catalog";
import {
  buildCoWatch, buildIndex, matchPercent, pickSeeds, popularityScores, recommend, similarTo, tasteVector, toSignal,
  type CoWatch, type Engagement, type Reason, type Signal,
} from "@reelhouse/core/recommend";
import { MOOD_LABEL, type Title } from "@reelhouse/core/types";
import { listItems, progress, ratings } from "@reelhouse/db/schema";
import { db } from "@/db";

const index = buildIndex(FILMS);

// ---------------------------------------------------------------- shared model

type Model = { coWatch: CoWatch; popularity: Map<string, number>; builtAt: number; profiles: number };
const MODEL_TTL = 10 * 60_000;
const store = globalThis as unknown as { recModel?: Model; recBuilding?: Promise<Model> };

/** What every profile enjoyed, turned into co-watching and popularity. Rebuilt every 10 minutes. */
async function buildModel(): Promise<Model> {
  const since = sql`now() - interval '180 days'`;
  const [liked, watched, plays] = await Promise.all([
    db.select({ profileId: ratings.profileId, titleId: ratings.titleId }).from(ratings).where(gt(ratings.value, 0)),
    db.select({ profileId: progress.profileId, titleId: progress.titleId }).from(progress)
      .where(and(sql`${progress.position} >= ${progress.duration} * 0.5`, gt(progress.updatedAt, since))),
    db.select({ titleId: progress.titleId, n: sql<number>`count(*)::int` }).from(progress)
      .where(and(sql`${progress.position} >= 60`, gt(progress.updatedAt, since))).groupBy(progress.titleId),
  ]);
  const byProfile = new Map<string, string[]>();
  for (const r of [...liked, ...watched]) {
    if (!getFilm(r.titleId)) continue;
    byProfile.set(r.profileId, [...(byProfile.get(r.profileId) ?? []), r.titleId]);
  }
  return {
    coWatch: buildCoWatch([...byProfile.values()]),
    popularity: popularityScores(new Map(plays.map((p) => [p.titleId, p.n]))),
    builtAt: Date.now(),
    profiles: byProfile.size,
  };
}

export async function getModel(): Promise<Model> {
  const m = store.recModel;
  if (m && Date.now() - m.builtAt < MODEL_TTL) return m;
  // One rebuild at a time; others keep using the old model until it's ready.
  store.recBuilding ??= buildModel().then((fresh) => { store.recModel = fresh; return fresh; }).finally(() => { store.recBuilding = undefined; });
  return m ?? store.recBuilding;
}

// ---------------------------------------------------------------- one profile

/** Ratings, viewing and My List for a profile, merged per title. */
export const getSignals = cache(async (profileId: string) => {
  const [rated, watched, saved] = await Promise.all([
    db.select().from(ratings).where(eq(ratings.profileId, profileId)),
    db.select().from(progress).where(eq(progress.profileId, profileId)),
    db.select().from(listItems).where(eq(listItems.profileId, profileId)),
  ]);
  const all = new Map<string, Engagement>();
  const get = (titleId: string, at: Date) => {
    let e = all.get(titleId);
    if (!e) all.set(titleId, (e = { titleId, at }));
    if (at > e.at) e.at = at;
    return e;
  };
  // Ratings carry no date; they count as fresh, since people rate what's on their mind.
  for (const r of rated) get(r.titleId, new Date()).rating = r.value;
  for (const p of watched) Object.assign(get(p.titleId, p.updatedAt), { position: p.position, duration: p.duration });
  for (const l of saved) get(l.titleId, l.createdAt).inList = true;
  const engagements = [...all.values()];
  const signals = engagements.flatMap((e) => toSignal(e) ?? []);
  // Already handled elsewhere on the page or not wanted: rated, finished, under way, or saved.
  const seen = new Set(engagements.filter((e) => e.rating != null || e.inList || (e.position ?? 0) >= 5).map((e) => e.titleId));
  return { signals, seen };
});

export type Pick = { title: Title; match: number | null; why: string };

const VERB: Record<Signal["verb"], string> = { loved: "you loved", liked: "you liked", watched: "you watched", saved: "you saved", skipped: "you watched", disliked: "you watched" };

export function describeReason(r: Reason): string {
  if (r.kind === "because") return `Because ${VERB[r.verb]} ${getFilm(r.titleId)?.name ?? "a film"}`;
  if (r.kind === "mood") return `${MOOD_LABEL[r.mood]} pick`;
  return "Popular on Reelhouse";
}

/** The home page's personal rows. */
export async function getHomeRecs(profileId: string, kids: boolean) {
  const [{ signals, seen }, model] = await Promise.all([getSignals(profileId), getModel()]);
  const candidates = filmsFor(kids).map((f) => f.id).filter((id) => !seen.has(id));
  const top = recommend({ index, signals, candidates, coWatch: model.coWatch, popularity: model.popularity, n: 12, diversity: 0.6 });
  const warm = signals.some((s) => s.weight > 0);
  // Each "Because you…" row skips what's at the front of Top picks and in the rows above it,
  // so the page doesn't show the same handful of films three times.
  const shown = new Set(top.slice(0, 4).map((r) => r.id));
  const because = pickSeeds(index, signals, 2).flatMap((seed) => {
    const titles = similarTo(index, seed.titleId, candidates.filter((c) => !shown.has(c)), model.coWatch, 10).filter((x) => x.score > 0.15);
    const film = getFilm(seed.titleId);
    if (!film || titles.length < 3) return [];
    for (const t of titles.slice(0, 5)) shown.add(t.id);
    return [{ seed: film.name, label: `Because ${VERB[seed.verb]} ${film.name}`, titles: titles.map((x) => toTitle(getFilm(x.id)!)) }];
  });
  const picks: Pick[] = top.map((r) => ({ title: toTitle(getFilm(r.id)!), match: r.match, why: describeReason(r.reason) }));
  return { warm, picks, because };
}

/** Match and reason for one title's page, plus films like it. */
export async function getTitleRecs(profileId: string, titleId: string, kids: boolean) {
  if (!getFilm(titleId)) return null;
  const [{ signals }, model] = await Promise.all([getSignals(profileId), getModel()]);
  const vec = index.vectors.get(titleId)!;
  const ranked = recommend({ index, signals, candidates: [titleId], coWatch: model.coWatch });
  const allowed = filmsFor(kids).map((f) => f.id);
  return {
    match: matchPercent(tasteVector(index, signals), vec),
    why: ranked[0] && ranked[0].reason.kind === "because" ? describeReason(ranked[0].reason) : null,
    similar: similarTo(index, titleId, allowed, model.coWatch, 6).map((x) => toTitle(getFilm(x.id)!)),
  };
}
