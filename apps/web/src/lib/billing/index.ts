import "server-only";
import { cache } from "react";
import { accessFor, getPlan, type Access } from "@reelhouse/core/plans";
import { advanceDemo, demoProvider } from "./demo";
import { getInvoices, getSubscriptionRow } from "./store";
import { stripeKey, stripeProvider } from "./stripe";
import type { Provider, StoredSub } from "./types";

/** Stripe when a key is set, otherwise the built-in demo. */
export function activeProvider(): Provider {
  return stripeKey() ? stripeProvider : demoProvider;
}

/** A subscription's own provider, which may differ from the active one (say, a demo plan after adding Stripe keys). */
export function providerOf(sub: StoredSub): Provider {
  return sub.provider === "stripe" ? stripeProvider : demoProvider;
}

export const getSubscription = cache(async (userId: string): Promise<StoredSub | null> => {
  const sub = await getSubscriptionRow(userId);
  return sub ? advanceDemo(sub) : null;
});

/** Whether this account can watch now, and on which plan. Admins always can, on the top plan. */
export const getAccess = cache(async (user: { id: string; role: string }): Promise<Access> => {
  if (user.role === "admin") return { ok: true, plan: getPlan("premium")!, state: "staff", until: null };
  return accessFor(await getSubscription(user.id));
});

/** First-timers get a free trial; anyone who has had a plan before pays from day one. */
export async function trialEligible(userId: string) {
  return !(await getSubscriptionRow(userId));
}

export async function cancelForDeletion(userId: string) {
  const sub = await getSubscriptionRow(userId);
  if (sub && ["trialing", "active", "past_due"].includes(sub.status)) await providerOf(sub).cancelNow(sub);
}

export { getInvoices };
export type { StoredSub };
