import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { profiles, sessions, users } from "@reelhouse/db/schema";

const SESSION = "rh_session";
const PROFILE = "rh_profile";
const DAYS_30 = 60 * 60 * 24 * 30;
const scryptAsync = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const cookieOptions = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DAYS_30 } as const;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scryptAsync(password, salt, 64)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const expected = Buffer.from(hash, "hex");
  return timingSafeEqual(await scryptAsync(password, Buffer.from(salt, "hex"), 64), expected);
}

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessions).values({ id: sha(token), userId, expiresAt: new Date(Date.now() + DAYS_30 * 1000) });
  const jar = await cookies();
  jar.set(SESSION, token, cookieOptions);
  jar.delete(PROFILE);
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, sha(token)));
  jar.delete(SESSION);
  jar.delete(PROFILE);
}

export const getUser = cache(async () => {
  const token = (await cookies()).get(SESSION)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ id: users.id, email: users.email, role: users.role })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sha(token)), gt(sessions.expiresAt, new Date())));
  return row ?? null;
});

export async function requireUser() {
  return (await getUser()) ?? redirect("/login");
}

/** Studio pages and actions. Anyone else gets a plain 404, so the studio's address isn't confirmed. */
export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") notFound();
  return user;
}

export async function setProfile(id: string) {
  (await cookies()).set(PROFILE, id, cookieOptions);
}

/** The profile cookie is only trusted if that profile belongs to the signed-in user. */
export const getProfile = cache(async () => {
  const user = await getUser();
  const id = (await cookies()).get(PROFILE)?.value;
  if (!user || !id || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const [row] = await db.select().from(profiles).where(and(eq(profiles.id, id), eq(profiles.userId, user.id)));
  return row ?? null;
});

export async function requireProfile() {
  await requireUser();
  return (await getProfile()) ?? redirect("/profiles");
}
