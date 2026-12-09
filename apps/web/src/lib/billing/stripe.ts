import "server-only";
import Stripe from "stripe";
import { getPlan, isPlanId, TRIAL_DAYS, type Plan } from "@reelhouse/core/plans";
import type { SubStatus } from "@reelhouse/db/schema";
import { getCustomerId, saveCustomer, saveInvoice, saveSubscription, userForCustomer } from "./store";
import type { InvoiceSnapshot, Provider, SubSnapshot } from "./types";

let client: Stripe | null = null;

/** Only test keys run outside production, so a live key in a dev .env can't charge anyone. */
export function stripeKey() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  if (key.startsWith("sk_live_") && process.env.NODE_ENV !== "production") {
    throw new Error("A live Stripe key is set outside production. Use a test key (sk_test_...) for development.");
  }
  return key;
}

export function stripe() {
  const key = stripeKey();
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  client ??= new Stripe(key, { appInfo: { name: "Reelhouse" } });
  return client;
}

/** Prices are made on first use, keyed by plan and amount, so no dashboard setup is needed. */
const priceIds = new Map<string, string>();
async function priceFor(plan: Plan) {
  const lookup = `reelhouse_${plan.id}_${plan.price}_monthly`;
  const cached = priceIds.get(lookup);
  if (cached) return cached;
  const found = await stripe().prices.list({ lookup_keys: [lookup], active: true, limit: 1 });
  let id = found.data[0]?.id;
  if (!id) {
    const product = await stripe().products.create({ name: `Reelhouse ${plan.name}`, description: plan.blurb, metadata: { plan: plan.id } });
    id = (await stripe().prices.create({
      product: product.id, unit_amount: plan.price, currency: "usd", recurring: { interval: "month" }, lookup_key: lookup, metadata: { plan: plan.id },
    })).id;
  }
  priceIds.set(lookup, id);
  return id;
}

async function customerFor(userId: string, email: string) {
  const known = await getCustomerId(userId, "stripe");
  if (known) return known;
  const c = await stripe().customers.create({ email, metadata: { userId } });
  await saveCustomer(userId, "stripe", c.id);
  return c.id;
}

const at = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000) : null);
const STATUS: Record<string, SubStatus> = {
  trialing: "trialing", active: "active", past_due: "past_due", canceled: "canceled",
  incomplete: "incomplete", incomplete_expired: "canceled", unpaid: "unpaid", paused: "unpaid",
};

/** Turns a Stripe subscription into our row. Billing periods live on the item in current API versions. */
export function snapshot(sub: Stripe.Subscription, userId: string): SubSnapshot {
  const item = sub.items.data[0];
  const fromPrice = item?.price.metadata?.plan;
  const plan = isPlanId(sub.metadata?.plan) ? sub.metadata.plan : isPlanId(fromPrice) ? fromPrice : "standard";
  const start = at(item?.current_period_start) ?? new Date(sub.created * 1000);
  const end = at(item?.current_period_end) ?? start;
  return {
    userId, provider: "stripe", providerId: sub.id, plan, status: STATUS[sub.status] ?? "incomplete",
    currentPeriodStart: start, currentPeriodEnd: end, cancelAtPeriodEnd: sub.cancel_at_period_end,
    trialEnd: at(sub.trial_end), canceledAt: at(sub.canceled_at),
  };
}

function invoiceSnapshot(inv: Stripe.Invoice, userId: string): InvoiceSnapshot | null {
  if (!inv.id) return null;
  const status = inv.status === "paid" ? "paid" : inv.status === "void" || inv.status === "uncollectible" ? "void" : inv.attempted ? "failed" : "open";
  const line = inv.lines?.data[0]?.description;
  return {
    userId, provider: "stripe", providerId: inv.id, amount: status === "paid" ? inv.amount_paid : inv.amount_due,
    currency: inv.currency, status, description: line ?? inv.description ?? "Reelhouse", url: inv.hosted_invoice_url ?? null,
    createdAt: new Date(inv.created * 1000),
  };
}

export const stripeProvider: Provider = {
  id: "stripe",
  label: "Stripe (test mode)",

  async checkout(customer, plan, trial, site) {
    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      customer: await customerFor(customer.id, customer.email),
      client_reference_id: customer.id,
      line_items: [{ price: await priceFor(plan), quantity: 1 }],
      subscription_data: { metadata: { userId: customer.id, plan: plan.id }, ...(trial ? { trial_period_days: TRIAL_DAYS } : {}) },
      success_url: `${site}/billing/return?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/plans?canceled=1`,
      allow_promotion_codes: true,
    });
    if (!session.url) throw new Error("Stripe didn't return a checkout page");
    return session.url;
  },

  async changePlan(sub, plan) {
    const current = await stripe().subscriptions.retrieve(sub.providerId);
    const from = getPlan(sub.plan);
    const upgrade = !from || plan.price > from.price;
    const updated = await stripe().subscriptions.update(sub.providerId, {
      items: [{ id: current.items.data[0].id, price: await priceFor(plan) }],
      metadata: { ...current.metadata, plan: plan.id },
      // Upgrades bill the difference now; downgrades start at the next bill.
      proration_behavior: upgrade && current.status === "active" ? "always_invoice" : "none",
    });
    await saveSubscription(snapshot(updated, sub.userId));
    return upgrade ? `You're now on ${plan.name}. Stripe charged the difference for the rest of this month.` : `You're now on ${plan.name}. Your next bill will be lower.`;
  },

  async setCancelAtPeriodEnd(sub, cancel) {
    const updated = await stripe().subscriptions.update(sub.providerId, { cancel_at_period_end: cancel });
    await saveSubscription(snapshot(updated, sub.userId));
  },

  async cancelNow(sub) {
    const done = await stripe().subscriptions.cancel(sub.providerId).catch(() => null);
    if (done) await saveSubscription(snapshot(done, sub.userId));
  },

  async portal(customer, site) {
    const id = await getCustomerId(customer.id, "stripe");
    if (!id) return null;
    // Fails if the customer portal hasn't been saved once in the Stripe dashboard; the page then hides the link.
    const s = await stripe().billingPortal.sessions.create({ customer: id, return_url: `${site}/account/billing` }).catch(() => null);
    return s?.url ?? null;
  },
};

/** After checkout, read the result straight from Stripe, so it works even before webhooks are set up. */
export async function syncCheckout(sessionId: string, userId: string) {
  const session = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["subscription", "invoice"] });
  if (session.client_reference_id !== userId) return false;
  const sub = session.subscription;
  if (sub && typeof sub !== "string") await saveSubscription(snapshot(sub, userId));
  const inv = session.invoice;
  if (inv && typeof inv !== "string") { const i = invoiceSnapshot(inv, userId); if (i) await saveInvoice(i); }
  return session.status === "complete";
}

/** Applies one webhook event. Returns false for events we don't use. */
export async function applyStripeEvent(event: Stripe.Event): Promise<boolean> {
  const ownerOf = async (customer: string | { id: string } | null) => (customer ? userForCustomer(typeof customer === "string" ? customer : customer.id) : null);
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.trial_will_end": {
      const sub = event.data.object;
      const userId = (await ownerOf(sub.customer)) ?? sub.metadata?.userId;
      if (!userId) return false;
      await saveSubscription(snapshot(sub, userId));
      return true;
    }
    case "checkout.session.completed": {
      const s = event.data.object;
      if (!s.client_reference_id || !s.subscription) return false;
      const sub = await stripe().subscriptions.retrieve(typeof s.subscription === "string" ? s.subscription : s.subscription.id);
      await saveSubscription(snapshot(sub, s.client_reference_id));
      return true;
    }
    case "invoice.paid":
    case "invoice.payment_failed":
    case "invoice.finalized":
    case "invoice.voided": {
      const inv = event.data.object;
      const userId = await ownerOf(inv.customer);
      const snap = userId ? invoiceSnapshot(inv, userId) : null;
      if (!snap) return false;
      await saveInvoice(snap);
      return true;
    }
    default:
      return false;
  }
}
