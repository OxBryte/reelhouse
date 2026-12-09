import "server-only";
import { and, count, eq, gt, inArray, lt } from "drizzle-orm";
import { authAttempts } from "@reelhouse/db/schema";
import { db } from "@/db";

type Rule = { key: string; max: number };

/**
 * Counts failed attempts in a sliding window. Returns how many minutes to wait if any
 * rule is over its limit, otherwise null.
 */
export async function blockedFor(rules: Rule[], windowMinutes = 15): Promise<number | null> {
  const since = new Date(Date.now() - windowMinutes * 60_000);
  for (const rule of rules) {
    const [{ n }] = await db.select({ n: count() }).from(authAttempts)
      .where(and(eq(authAttempts.key, rule.key), eq(authAttempts.ok, false), gt(authAttempts.at, since)));
    if (n >= rule.max) return windowMinutes;
  }
  return null;
}

export async function recordAttempt(keys: string[], ok: boolean) {
  await db.insert(authAttempts).values(keys.map((key) => ({ key, ok })));
  // A success clears the slate for that account, so one typo doesn't linger.
  const emails = keys.filter((k) => k.startsWith("email:"));
  if (ok && emails.length) await db.delete(authAttempts).where(and(inArray(authAttempts.key, emails), eq(authAttempts.ok, false)));
  // Keep the table small.
  if (Math.random() < 0.02) await db.delete(authAttempts).where(lt(authAttempts.at, new Date(Date.now() - 86_400_000)));
}
