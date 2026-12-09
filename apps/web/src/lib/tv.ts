import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull } from "drizzle-orm";
import { filmsFor, getFilm } from "@reelhouse/core/catalog";
import { partyCode } from "@reelhouse/core/party";
import type { Film, Title } from "@reelhouse/core/types";
import { tvLinks } from "@reelhouse/db/schema";
import { db } from "@/db";
import { getAccess } from "./billing";
import { getHomeRecs } from "./recommend";
import { getProfile, getUser } from "./session";
import { SHELVES } from "./shelves";
import { getContinueWatching, getList } from "./titles";

// ---------------------------------------------------------------- who's watching

/** The TV's own guards: no account → sign in with a code; no profile → the TV profile picker. */
export async function requireTvViewer() {
  const user = await getUser();
  if (!user) redirect("/tv/activate");
  const [profile, access] = await Promise.all([getProfile(), getAccess(user)]);
  if (!profile) redirect("/tv/profiles");
  return { user, profile, access };
}

// ---------------------------------------------------------------- what's on

/** Everything one card and the big picture at the top need. */
export type TvItem = {
  id: string; name: string; year: number; duration: number; rating: string; synopsis: string;
  backdrop: string | null; genres: string[]; progress?: number; match?: number | null; why?: string;
};
export type TvRow = { id: string; name: string; items: TvItem[] };

export const tvItem = (f: Film, extra: Partial<TvItem> = {}): TvItem => ({
  id: f.id, name: f.name, year: f.year, duration: f.duration, rating: f.rating, synopsis: f.synopsis,
  backdrop: f.backdrop, genres: f.genres, ...extra,
});

const asFilm = (t: Title) => getFilm(t.id);

/** The TV home page: only films that play here, no trailers. */
export async function getTvRows(profile: { id: string; name: string; kids: boolean }): Promise<TvRow[]> {
  const [resume, listIds, recs] = await Promise.all([
    getContinueWatching(profile.id, profile.kids), getList(profile.id), getHomeRecs(profile.id, profile.kids),
  ]);
  const films = filmsFor(profile.kids);
  const allowed = new Set(films.map((f) => f.id));
  const rows: TvRow[] = [];
  const push = (id: string, name: string, items: TvItem[]) => { if (items.length) rows.push({ id, name, items }); };

  push("resume", `Continue watching for ${profile.name}`, resume.flatMap((r) => {
    const f = asFilm(r.title);
    return f ? [tvItem(f, { progress: r.position / r.duration })] : [];
  }));
  push("picks", recs.warm ? `Top picks for ${profile.name}` : "Popular on Reelhouse",
    recs.picks.flatMap((p) => { const f = asFilm(p.title); return f ? [tvItem(f, { match: p.match, why: p.why })] : []; }));
  push("list", "My List", listIds.filter((id) => allowed.has(id)).flatMap((id) => { const f = getFilm(id); return f ? [tvItem(f)] : []; }));
  recs.because.forEach((b, i) => push(`because-${i}`, b.label, b.titles.flatMap((t) => { const f = asFilm(t); return f ? [tvItem(f)] : []; })));
  SHELVES.forEach(([name, test], i) => {
    const items = films.filter(test).map((f) => tvItem(f));
    if (items.length >= 2) push(`shelf-${i}`, name, items);
  });
  return rows;
}

// ---------------------------------------------------------------- signing in with a code

export const TV_LINK_MINUTES = 10;
export const TV_COOKIE = "rh_tv";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** "abcd-efgh" or "ABCD EFGH" → "ABCDEFGH". */
export const normaliseCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** A new code for a TV, and the secret only that TV keeps. */
export async function startTvLink(userAgent: string | null) {
  const secret = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TV_LINK_MINUTES * 60_000);
  for (let tries = 0; tries < 5; tries++) {
    const code = partyCode((n) => randomBytes(n));
    const [row] = await db.insert(tvLinks).values({ id: sha(secret), code, userAgent: userAgent?.slice(0, 300) ?? null, expiresAt })
      .onConflictDoNothing().returning();
    if (row) return { secret, code, expiresAt };
  }
  throw new Error("Couldn't make a TV code");
}

/** An unexpired code nobody has approved yet. */
export async function findOpenLink(code: string) {
  const [row] = await db.select().from(tvLinks)
    .where(and(eq(tvLinks.code, normaliseCode(code)), gt(tvLinks.expiresAt, new Date()), isNull(tvLinks.approvedAt)));
  return row ?? null;
}

export async function approveLink(code: string, userId: string) {
  const [row] = await db.update(tvLinks).set({ userId, approvedAt: new Date() })
    .where(and(eq(tvLinks.code, normaliseCode(code)), gt(tvLinks.expiresAt, new Date()), isNull(tvLinks.approvedAt)))
    .returning();
  return Boolean(row);
}

/**
 * What the TV sees when it checks in. Once approved, the link is used up in the same
 * statement that reads it, so two checks can't both sign in.
 */
export async function pollLink(secret: string): Promise<{ status: "pending" | "expired" } | { status: "approved"; userId: string }> {
  const id = sha(secret);
  const [used] = await db.update(tvLinks).set({ usedAt: new Date() })
    .where(and(eq(tvLinks.id, id), isNull(tvLinks.usedAt), gt(tvLinks.expiresAt, new Date()), gt(tvLinks.approvedAt, new Date(0))))
    .returning();
  if (used?.userId) return { status: "approved", userId: used.userId };
  const [row] = await db.select().from(tvLinks).where(eq(tvLinks.id, id));
  return !row || row.usedAt || row.expiresAt < new Date() ? { status: "expired" } : { status: "pending" };
}
