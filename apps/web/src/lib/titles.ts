import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { listItems, progress, ratings } from "@reelhouse/db/schema";
import { filmsFor, getFilm, similarFilms, toTitle } from "@reelhouse/core/catalog";
import { parseTmdbId, tmdbDetail } from "./tmdb";
import type { Title, TitleDetail } from "@reelhouse/core/types";

const KIDS_OK = new Set(["G", "PG"]);

export async function getDetail(id: string, kids: boolean): Promise<TitleDetail | null> {
  const film = getFilm(id);
  if (!film) {
    const detail = await tmdbDetail(id);
    if (!detail) return null;
    if (!kids) return detail;
    return detail.rating && KIDS_OK.has(detail.rating) ? { ...detail, similar: [] } : null;
  }
  if (kids && !KIDS_OK.has(film.rating)) return null;
  return {
    ...toTitle(film),
    duration: film.duration, cast: film.cast, director: film.director, trailerKey: null,
    license: film.license, source: film.source, similar: similarFilms(film, kids).map(toTitle),
  };
}

export const isValidTitleId = (id: string) => Boolean(getFilm(id) || parseTmdbId(id));

export async function getList(profileId: string): Promise<string[]> {
  const rows = await db.select({ id: listItems.titleId }).from(listItems).where(eq(listItems.profileId, profileId)).orderBy(desc(listItems.createdAt));
  return rows.map((r) => r.id);
}

export async function getListTitles(profileId: string, kids: boolean): Promise<Title[]> {
  const ids = await getList(profileId);
  const found = await Promise.all(ids.map((id) => getDetail(id, kids)));
  return found.filter((t) => t !== null).map(toTitle);
}

export type Resume = { title: Title; position: number; duration: number };

/** Started, but not yet at the credits. */
export async function getContinueWatching(profileId: string, kids: boolean): Promise<Resume[]> {
  const rows = await db.select().from(progress)
    .where(and(eq(progress.profileId, profileId), sql`${progress.position} >= 5`, sql`${progress.position} < ${progress.duration} * 0.95`))
    .orderBy(desc(progress.updatedAt)).limit(20);
  const allowed = new Map(filmsFor(kids).map((f) => [f.id, f]));
  return rows.flatMap((r) => {
    const film = allowed.get(r.titleId);
    return film ? [{ title: toTitle(film), position: r.position, duration: r.duration }] : [];
  });
}

export async function getTitleState(profileId: string, titleId: string) {
  const [[saved], [rate], [prog]] = await Promise.all([
    db.select().from(listItems).where(and(eq(listItems.profileId, profileId), eq(listItems.titleId, titleId))),
    db.select().from(ratings).where(and(eq(ratings.profileId, profileId), eq(ratings.titleId, titleId))),
    db.select().from(progress).where(and(eq(progress.profileId, profileId), eq(progress.titleId, titleId))),
  ]);
  const unfinished = prog && prog.position >= 5 && prog.position < prog.duration * 0.95;
  return { inList: Boolean(saved), rating: rate?.value ?? 0, position: unfinished ? prog.position : 0 };
}
