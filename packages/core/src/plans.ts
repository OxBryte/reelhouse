/**
 * Plans and what each one allows. Pure functions, shared by the site, the media
 * route and the studio, so every check agrees on the rules.
 */

export type PlanId = "basic" | "standard" | "premium";

export type Plan = {
  id: PlanId;
  name: string;
  /** Monthly price in US cents. */
  price: number;
  /** Tallest picture the plan streams, in rung height (540 means up to the 540p stream). */
  maxHeight: number;
  /** Devices that can play at the same time. */
  screens: number;
  profiles: number;
  blurb: string;
};

export const PLANS: readonly Plan[] = [
  { id: "basic", name: "Basic", price: 699, maxHeight: 540, screens: 1, profiles: 2, blurb: "One screen, good picture" },
  { id: "standard", name: "Standard", price: 1199, maxHeight: 720, screens: 2, profiles: 5, blurb: "Two screens in HD" },
  { id: "premium", name: "Premium", price: 1699, maxHeight: 720, screens: 4, profiles: 5, blurb: "The whole household, in HD" },
];

export const TRIAL_DAYS = 7;
/** Days a failed renewal keeps working while the card is retried. */
export const GRACE_DAYS = 3;

export const getPlan = (id: string | null | undefined): Plan | null => PLANS.find((p) => p.id === id) ?? null;
export const isPlanId = (id: unknown): id is PlanId => typeof id === "string" && PLANS.some((p) => p.id === id);

export const money = (cents: number, currency = "usd") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);

/** The labels Stripe uses, which the demo provider copies so both behave the same. */
export type SubStatus = "trialing" | "active" | "past_due" | "canceled" | "incomplete" | "unpaid";

export type SubscriptionLike = {
  plan: string;
  status: SubStatus;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
  trialEnd: Date | null;
};

export type Access =
  | { ok: true; plan: Plan; state: "trial" | "active" | "grace" | "ending" | "staff"; until: Date | null }
  | { ok: false; reason: "none" | "ended" | "unpaid" | "incomplete" };

/** Can this subscription watch right now, and on which plan? */
export function accessFor(sub: SubscriptionLike | null, now = new Date()): Access {
  if (!sub) return { ok: false, reason: "none" };
  const plan = getPlan(sub.plan);
  if (!plan) return { ok: false, reason: "none" };
  const end = sub.currentPeriodEnd;
  switch (sub.status) {
    case "trialing": {
      const until = sub.trialEnd ?? end;
      return until > now ? { ok: true, plan, state: "trial", until } : { ok: false, reason: "ended" };
    }
    case "active":
      if (end > now) return { ok: true, plan, state: sub.cancelAtPeriodEnd ? "ending" : "active", until: end };
      // Renewal is usually seconds late; treat a just-lapsed period as still good for a day.
      return end.getTime() + 86_400_000 > now.getTime() ? { ok: true, plan, state: "active", until: end } : { ok: false, reason: "ended" };
    case "past_due": {
      const until = new Date(end.getTime() + GRACE_DAYS * 86_400_000);
      return until > now ? { ok: true, plan, state: "grace", until } : { ok: false, reason: "unpaid" };
    }
    case "canceled":
      // Cancelled mid-period still runs to the end of what was paid for.
      return end > now ? { ok: true, plan, state: "ending", until: end } : { ok: false, reason: "ended" };
    case "incomplete":
      return { ok: false, reason: "incomplete" };
    case "unpaid":
      return { ok: false, reason: "unpaid" };
  }
}

/** Stream rungs ("720p", "540p"...) a plan may play. */
export const allowedRung = (rung: string, maxHeight: number) => {
  const h = Number(/^(\d+)p$/.exec(rung)?.[1]);
  return Number.isFinite(h) && h <= maxHeight;
};

/**
 * What a plan change costs today. Upgrades charge the unused share of the price gap
 * now; downgrades take effect at renewal and charge nothing.
 */
export function prorate(from: Plan, to: Plan, periodStart: Date, periodEnd: Date, now = new Date()): { charge: number; when: "now" | "renewal" } {
  if (to.price <= from.price) return { charge: 0, when: "renewal" };
  const total = periodEnd.getTime() - periodStart.getTime();
  const left = Math.min(1, Math.max(0, (periodEnd.getTime() - now.getTime()) / (total || 1)));
  return { charge: Math.round((to.price - from.price) * left), when: "now" };
}

/** The same date next month, clamped to the month's last day (Jan 31 renews Feb 28). */
export function addMonth(date: Date): Date {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}
