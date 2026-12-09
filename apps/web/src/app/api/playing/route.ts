import { and, eq, gt, lt, ne } from "drizzle-orm";
import { z } from "zod";
import { getFilm } from "@reelhouse/core/catalog";
import { playbackSessions, profiles } from "@reelhouse/db/schema";
import { db } from "@/db";
import { getAccess } from "@/lib/billing";
import { getProfile, getUser } from "@/lib/session";

/** A device that hasn't checked in for this long has stopped watching. */
const STALE_SECONDS = 90;
const body = z.object({ deviceId: z.string().regex(/^[\w-]{8,64}$/), titleId: z.string().max(80), stop: z.boolean().optional() });

/**
 * The player checks in here while it plays. If the plan's screens are already in use on
 * other devices, it's told to stop, along with who is watching what.
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !getFilm(parsed.data.titleId)) return Response.json({ error: "Bad request" }, { status: 400 });
  const { deviceId, titleId, stop } = parsed.data;
  const mine = and(eq(playbackSessions.userId, user.id), eq(playbackSessions.deviceId, deviceId));

  if (stop) {
    await db.delete(playbackSessions).where(mine);
    return Response.json({ ok: true });
  }
  const access = await getAccess(user);
  if (!access.ok) return Response.json({ error: "No plan", plans: "/plans" }, { status: 402 });

  const fresh = new Date(Date.now() - STALE_SECONDS * 1000);
  await db.delete(playbackSessions).where(and(eq(playbackSessions.userId, user.id), lt(playbackSessions.seenAt, fresh)));
  const others = await db.select({ titleId: playbackSessions.titleId, profile: profiles.name })
    .from(playbackSessions).leftJoin(profiles, eq(profiles.id, playbackSessions.profileId))
    .where(and(eq(playbackSessions.userId, user.id), ne(playbackSessions.deviceId, deviceId), gt(playbackSessions.seenAt, fresh)));

  if (others.length >= access.plan.screens) {
    return Response.json({
      error: "Too many screens",
      screens: access.plan.screens, plan: access.plan.name,
      watching: others.map((o) => ({ profile: o.profile ?? "Someone", title: getFilm(o.titleId)?.name ?? "a film" })),
    }, { status: 409 });
  }
  const profile = await getProfile();
  await db.insert(playbackSessions).values({ userId: user.id, deviceId, titleId, profileId: profile?.id ?? null })
    .onConflictDoUpdate({ target: [playbackSessions.userId, playbackSessions.deviceId], set: { titleId, profileId: profile?.id ?? null, seenAt: new Date() } });
  return Response.json({ ok: true, screens: access.plan.screens, inUse: others.length + 1 });
}
