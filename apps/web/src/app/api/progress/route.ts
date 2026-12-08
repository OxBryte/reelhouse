import { z } from "zod";
import { db } from "@/db";
import { progress } from "@reelhouse/db/schema";
import { getFilm } from "@reelhouse/core/catalog";
import { getProfile } from "@/lib/session";

const body = z.object({ id: z.string().max(80), position: z.number().min(0) });

/** A plain route, not a server action, so the player can call it with sendBeacon as the tab closes. */
export async function POST(req: Request) {
  const profile = await getProfile();
  if (!profile) return Response.json({ error: "Sign in first" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  const film = parsed.success ? getFilm(parsed.data.id) : null;
  if (!parsed.success || !film) return Response.json({ error: "Unknown film" }, { status: 400 });
  const position = Math.min(film.duration, Math.round(parsed.data.position));
  await db.insert(progress).values({ profileId: profile.id, titleId: film.id, position, duration: film.duration })
    .onConflictDoUpdate({ target: [progress.profileId, progress.titleId], set: { position, duration: film.duration, updatedAt: new Date() } });
  return new Response(null, { status: 204 });
}
