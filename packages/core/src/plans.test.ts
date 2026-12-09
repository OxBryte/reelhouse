import { describe, expect, it } from "vitest";
import { accessFor, addMonth, allowedRung, getPlan, prorate, type SubscriptionLike } from "./plans";

const now = new Date("2026-06-15T12:00:00Z");
const day = 86_400_000;
const sub = (over: Partial<SubscriptionLike>): SubscriptionLike => ({
  plan: "standard", status: "active", currentPeriodEnd: new Date(now.getTime() + 10 * day), cancelAtPeriodEnd: false, trialEnd: null, ...over,
});

describe("accessFor", () => {
  it("lets active and trial plans watch", () => {
    expect(accessFor(sub({}), now)).toMatchObject({ ok: true, state: "active" });
    expect(accessFor(sub({ status: "trialing", trialEnd: new Date(now.getTime() + day) }), now)).toMatchObject({ ok: true, state: "trial" });
  });
  it("ends trials on time", () => {
    expect(accessFor(sub({ status: "trialing", trialEnd: new Date(now.getTime() - 1) }), now)).toEqual({ ok: false, reason: "ended" });
  });
  it("keeps a cancelled plan until the paid period ends", () => {
    expect(accessFor(sub({ status: "canceled" }), now)).toMatchObject({ ok: true, state: "ending" });
    expect(accessFor(sub({ status: "canceled", currentPeriodEnd: new Date(now.getTime() - 1) }), now)).toEqual({ ok: false, reason: "ended" });
    expect(accessFor(sub({ cancelAtPeriodEnd: true }), now)).toMatchObject({ ok: true, state: "ending" });
  });
  it("gives failed payments a short grace period", () => {
    const end = new Date(now.getTime() - day);
    expect(accessFor(sub({ status: "past_due", currentPeriodEnd: end }), now)).toMatchObject({ ok: true, state: "grace" });
    expect(accessFor(sub({ status: "past_due", currentPeriodEnd: new Date(now.getTime() - 4 * day) }), now)).toEqual({ ok: false, reason: "unpaid" });
  });
  it("blocks missing, unknown and incomplete plans", () => {
    expect(accessFor(null, now)).toEqual({ ok: false, reason: "none" });
    expect(accessFor(sub({ plan: "gold" }), now)).toEqual({ ok: false, reason: "none" });
    expect(accessFor(sub({ status: "incomplete" }), now)).toEqual({ ok: false, reason: "incomplete" });
  });
});

describe("plan limits", () => {
  it("caps stream quality by plan", () => {
    expect(allowedRung("540p", 540)).toBe(true);
    expect(allowedRung("720p", 540)).toBe(false);
    expect(allowedRung("thumbs", 720)).toBe(false);
  });
  it("charges the unused share of an upgrade now, and nothing for a downgrade", () => {
    const basic = getPlan("basic")!, premium = getPlan("premium")!;
    const start = new Date("2026-06-01T00:00:00Z"), end = new Date("2026-07-01T00:00:00Z");
    expect(prorate(basic, premium, start, end, new Date("2026-06-16T00:00:00Z"))).toEqual({ charge: 500, when: "now" });
    expect(prorate(premium, basic, start, end, now)).toEqual({ charge: 0, when: "renewal" });
  });
  it("renews on the same day next month, or the last day of a short month", () => {
    expect(addMonth(new Date("2026-01-31T09:00:00Z")).toISOString()).toBe("2026-02-28T09:00:00.000Z");
    expect(addMonth(new Date("2026-03-15T09:00:00Z")).toISOString()).toBe("2026-04-15T09:00:00.000Z");
    expect(addMonth(new Date("2026-12-31T09:00:00Z")).toISOString()).toBe("2027-01-31T09:00:00.000Z");
  });
});
