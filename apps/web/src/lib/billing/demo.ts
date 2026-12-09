import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { addMonth, getPlan, money, prorate, TRIAL_DAYS, type Plan } from "@reelhouse/core/plans";
import { demoCheckouts } from "@reelhouse/db/schema";
import { db } from "@/db";
import { getCustomerId, getSubscriptionRow, saveCustomer, saveInvoice, saveSubscription } from "./store";
import type { Provider, StoredSub } from "./types";

const id = (prefix: string) => `${prefix}_${randomBytes(12).toString("base64url")}`;
const DAY = 86_400_000;
const monthOf = (d: Date) => d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/**
 * A stand-in payment provider that runs entirely in this app. It behaves like Stripe
 * (trials, renewals, failed payments, cancel at period end) but never asks for a card,
 * so the whole flow can be tried without any account or keys.
 */
export const demoProvider: Provider = {
  id: "demo",
  label: "Demo payments (no real charges)",

  async checkout(customer, plan, trial) {
    if (!(await getCustomerId(customer.id, "demo"))) await saveCustomer(customer.id, "demo", id("dcus"));
    const checkoutId = id("dcs");
    await db.insert(demoCheckouts).values({
      id: checkoutId, userId: customer.id, plan: plan.id, trial, amount: trial ? 0 : plan.price,
      expiresAt: new Date(Date.now() + 30 * 60_000),
    });
    return `/billing/checkout/${checkoutId}`;
  },

  async changePlan(sub, plan) {
    const from = getPlan(sub.plan)!;
    if (sub.status === "trialing") {
      await saveSubscription({ ...sub, plan: plan.id });
      return `You're now on ${plan.name}. Your trial carries on, and the first bill will be ${money(plan.price)}.`;
    }
    const { charge } = prorate(from, plan, sub.currentPeriodStart, sub.currentPeriodEnd);
    if (charge > 0) {
      await saveInvoice({ userId: sub.userId, provider: "demo", providerId: id("din"), amount: charge, currency: "usd", status: "paid",
        description: `Upgrade from ${from.name} to ${plan.name} for the rest of this month`, url: null });
    }
    await saveSubscription({ ...sub, plan: plan.id });
    return charge > 0
      ? `You're now on ${plan.name}. We charged ${money(charge)} for the rest of this month; after that it's ${money(plan.price)} a month.`
      : `You're now on ${plan.name}. Your next bill will be ${money(plan.price)}.`;
  },

  async setCancelAtPeriodEnd(sub, cancel) {
    await saveSubscription({ ...sub, cancelAtPeriodEnd: cancel, canceledAt: cancel ? new Date() : null });
  },

  async cancelNow(sub) {
    await saveSubscription({ ...sub, status: "canceled", currentPeriodEnd: new Date(), cancelAtPeriodEnd: false, canceledAt: new Date() });
  },

  async portal() {
    return null;
  },
};

/** Finishes a demo checkout, as Stripe would after a successful payment. */
export async function payDemoCheckout(checkoutId: string, userId: string): Promise<{ ok: true; plan: Plan } | { ok: false; error: string }> {
  const [row] = await db.update(demoCheckouts).set({ status: "paid" })
    .where(and(eq(demoCheckouts.id, checkoutId), eq(demoCheckouts.userId, userId), eq(demoCheckouts.status, "open"), gt(demoCheckouts.expiresAt, sql`now()`)))
    .returning();
  if (!row) return { ok: false, error: "This checkout has expired or was already paid. Start again from the plans page." };
  const plan = getPlan(row.plan)!;
  const now = new Date();
  const end = row.trial ? new Date(now.getTime() + TRIAL_DAYS * DAY) : addMonth(now);
  await saveSubscription({
    userId, provider: "demo", providerId: id("dsub"), plan: plan.id, status: row.trial ? "trialing" : "active",
    currentPeriodStart: now, currentPeriodEnd: end, cancelAtPeriodEnd: false, trialEnd: row.trial ? end : null, canceledAt: null,
  });
  await saveInvoice({ userId, provider: "demo", providerId: id("din"), amount: row.amount, currency: "usd", status: "paid", url: null,
    description: row.trial ? `${plan.name}: ${TRIAL_DAYS}-day free trial` : `${plan.name}, ${monthOf(now)}` });
  return { ok: true, plan };
}

/**
 * Moves a demo subscription forward to now: renews each month that has passed, ends it
 * if it was set to cancel, or marks it past due if a failure is being simulated.
 * Stripe does this on its own servers; the demo does it when the subscription is read.
 */
export async function advanceDemo(sub: StoredSub, now = new Date(), fail = false): Promise<StoredSub> {
  if (sub.provider !== "demo" || !["active", "trialing"].includes(sub.status)) return sub;
  let s = { ...sub };
  for (let guard = 0; s.currentPeriodEnd <= now && guard < 24; guard++) {
    if (s.cancelAtPeriodEnd) {
      s = { ...s, status: "canceled", cancelAtPeriodEnd: false, canceledAt: s.canceledAt ?? s.currentPeriodEnd };
      break;
    }
    const plan = getPlan(s.plan)!;
    const start = s.currentPeriodEnd;
    if (fail) {
      await saveInvoice({ userId: s.userId, provider: "demo", providerId: id("din"), amount: plan.price, currency: "usd", status: "failed", url: null,
        description: `${plan.name}, ${monthOf(start)} (card declined)` });
      s = { ...s, status: "past_due" };
      break;
    }
    await saveInvoice({ userId: s.userId, provider: "demo", providerId: id("din"), amount: plan.price, currency: "usd", status: "paid", url: null,
      description: `${plan.name}, ${monthOf(start)}`, createdAt: start });
    s = { ...s, status: "active", trialEnd: s.status === "trialing" ? s.trialEnd : s.trialEnd, currentPeriodStart: start, currentPeriodEnd: addMonth(start) };
  }
  if (s !== sub) await saveSubscription(s);
  return s;
}

/** Test controls on the billing page, only for the demo provider. */
export async function simulate(userId: string, what: "renew" | "fail" | "recover") {
  const sub = await getSubscriptionRow(userId);
  if (!sub || sub.provider !== "demo") return "There's no demo plan to test with.";
  const now = new Date();
  if (what === "recover") {
    if (sub.status !== "past_due") return "Only a past-due plan can be paid off.";
    const plan = getPlan(sub.plan)!;
    await saveInvoice({ userId, provider: "demo", providerId: id("din"), amount: plan.price, currency: "usd", status: "paid", url: null, description: `${plan.name}, ${monthOf(now)} (retried)` });
    await saveSubscription({ ...sub, status: "active", currentPeriodStart: now, currentPeriodEnd: addMonth(now) });
    return "The retried payment went through. The plan is active again.";
  }
  if (!["active", "trialing"].includes(sub.status)) return "The plan isn't running, so there's nothing to renew.";
  const due = { ...sub, currentPeriodEnd: new Date(now.getTime() - 1000) };
  const after = await advanceDemo(due, now, what === "fail");
  return after.status === "past_due" ? "Renewal failed, as if the card was declined. The plan keeps working for a 3-day grace period."
    : after.status === "canceled" ? "The period ended and the plan was cancelled, as requested."
    : "Renewed for another month.";
}
