import { cookies, headers } from "next/headers";
import { blockedFor, recordAttempt } from "@/lib/rate-limit";
import { startSession } from "@/lib/session";
import { clientIp } from "@/lib/site";
import { pollLink, startTvLink, TV_COOKIE, TV_LINK_MINUTES } from "@/lib/tv";

const cookie = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/tv", maxAge: TV_LINK_MINUTES * 60 } as const;

/** A TV asks for a code to show. Its secret goes in a cookie only this route reads. */
export async function POST() {
  const key = `tv-code:${await clientIp()}`;
  if (await blockedFor([{ key, max: 30 }], 60)) return Response.json({ error: "Too many codes. Try again in a while." }, { status: 429 });
  await recordAttempt([key], false);
  const { secret, code, expiresAt } = await startTvLink((await headers()).get("user-agent"));
  (await cookies()).set(TV_COOKIE, secret, cookie);
  return Response.json({ code, expiresAt: expiresAt.toISOString() });
}

/** The TV checks in. Once someone approves the code, this signs the TV in. */
export async function GET() {
  const jar = await cookies();
  const secret = jar.get(TV_COOKIE)?.value;
  if (!secret) return Response.json({ status: "expired" });
  const result = await pollLink(secret);
  if (result.status === "approved") {
    await startSession(result.userId);
    jar.delete({ name: TV_COOKIE, path: "/api/tv" });
    return Response.json({ status: "approved" });
  }
  if (result.status === "expired") jar.delete({ name: TV_COOKIE, path: "/api/tv" });
  return Response.json({ status: result.status }, { headers: { "Cache-Control": "no-store" } });
}
