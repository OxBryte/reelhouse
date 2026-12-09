import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { authTokens, type TokenKind } from "@reelhouse/db/schema";
import { db } from "@/db";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const LIFETIME: Record<TokenKind, number> = { verify: 48 * 3600, email: 24 * 3600, reset: 3600 };

/** Makes a one-time link token. Older unused tokens of the same kind stop working. */
export async function createToken(userId: string, kind: TokenKind, data?: { email?: string }) {
  const raw = randomBytes(32).toString("base64url");
  await db.update(authTokens).set({ usedAt: new Date() }).where(and(eq(authTokens.userId, userId), eq(authTokens.kind, kind), isNull(authTokens.usedAt)));
  await db.insert(authTokens).values({ id: sha(raw), userId, kind, data, expiresAt: new Date(Date.now() + LIFETIME[kind] * 1000) });
  return raw;
}

/** Looks a token up without using it, to show the right page. */
export async function peekToken(raw: string, kind: TokenKind) {
  if (!/^[\w-]{40,50}$/.test(raw)) return null;
  const [row] = await db.select().from(authTokens)
    .where(and(eq(authTokens.id, sha(raw)), eq(authTokens.kind, kind), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())));
  return row ?? null;
}

/** Uses a token up. Only one caller can ever win, even if two requests race. */
export async function consumeToken(raw: string, kind: TokenKind) {
  if (!/^[\w-]{40,50}$/.test(raw)) return null;
  const [row] = await db.update(authTokens).set({ usedAt: sql`now()` })
    .where(and(eq(authTokens.id, sha(raw)), eq(authTokens.kind, kind), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())))
    .returning();
  return row ?? null;
}
