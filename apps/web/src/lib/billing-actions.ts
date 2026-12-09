"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getPlan, isPlanId } from "@reelhouse/core/plans";
import { activeProvider, getAccess, getSubscription, providerOf, trialEligible } from "./billing";
import { payDemoCheckout, simulate } from "./billing/demo";
import { sendNotice } from "./account-mail";
import { requireUser } from "./session";
import { demoTools } from "./demo-tools";
import { siteUrl } from "./site";

export type BillingResult = { ok?: string; error?: string };

const live = (status: string) => ["trialing", "active", "past_due"].includes(status);

/** Starts a plan, or switches to it if one is already running. */
export async function choosePlan(planId: string): Promise<BillingResult> {
  const user = await requireUser();
  if (!isPlanId(planId)) return { error: "Pick a plan." };
  const plan = getPlan(planId)!;
  const sub = await getSubscription(user.id);
  if (sub && live(sub.status) && (await getAccess(user)).ok) {
    if (sub.plan === plan.id) return { ok: `You're already on ${plan.name}.` };
    try {
      const message = await providerOf(sub).changePlan(sub, plan);
      await sendNotice(user.email, "plan-changed", `You're now on Reelhouse ${plan.name}`, `You're on ${plan.name}`, [message], { label: "See billing", path: "/account/billing" });
      revalidatePath("/", "layout");
      return { ok: message };
    } catch (e) {
      console.error("plan change failed", e);
      return { error: "The plan change didn't go through. Nothing was charged; try again in a minute." };
    }
  }
  let url: string;
  try {
    url = await activeProvider().checkout({ id: user.id, email: user.email }, plan, await trialEligible(user.id), await siteUrl());
  } catch (e) {
    console.error("checkout failed", e);
    return { error: "We couldn't open the checkout. Try again in a minute." };
  }
  redirect(url);
}

export async function cancelPlan(): Promise<BillingResult> {
  const user = await requireUser();
  const sub = await getSubscription(user.id);
  if (!sub || !live(sub.status)) return { error: "There's no plan to cancel." };
  await providerOf(sub).setCancelAtPeriodEnd(sub, true);
  const until = sub.currentPeriodEnd.toLocaleDateString("en-US", { month: "long", day: "numeric" });
  await sendNotice(user.email, "plan-cancelled", "Your Reelhouse plan is cancelled", "Sorry to see you go",
    [`Your plan stays on until ${until}, and you won't be charged again.`, "Changed your mind? Restart it any time before then and nothing changes."], { label: "Keep my plan", path: "/account/billing" });
  revalidatePath("/", "layout");
  return { ok: `Cancelled. You can keep watching until ${until}.` };
}

export async function resumePlan(): Promise<BillingResult> {
  const user = await requireUser();
  const sub = await getSubscription(user.id);
  if (!sub || !sub.cancelAtPeriodEnd || !live(sub.status)) return { error: "There's nothing to restart. Pick a plan instead." };
  await providerOf(sub).setCancelAtPeriodEnd(sub, false);
  revalidatePath("/", "layout");
  return { ok: "Welcome back. Your plan carries on as before." };
}

export async function openPortal(): Promise<BillingResult> {
  const user = await requireUser();
  const url = await activeProvider().portal({ id: user.id, email: user.email }, await siteUrl());
  if (!url) return { error: "The payment page isn't available right now." };
  redirect(url);
}

export async function payDemo(checkoutId: string): Promise<BillingResult> {
  const user = await requireUser();
  const r = await payDemoCheckout(checkoutId, user.id);
  if (!r.ok) return { error: r.error };
  await sendNotice(user.email, "welcome", `Welcome to Reelhouse ${r.plan.name}`, "You're all set",
    [`Your ${r.plan.name} plan is ready. Make a profile for everyone who watches, then press play.`], { label: "Start watching", path: "/profiles" });
  revalidatePath("/", "layout");
  redirect("/profiles?welcome=1");
}

/** Test buttons for the demo provider. Hidden and refused in production. */
export async function simulateBilling(what: "renew" | "fail" | "recover"): Promise<BillingResult> {
  const user = await requireUser();
  if (!demoTools() && user.role !== "admin") return { error: "Not available." };
  const message = await simulate(user.id, what);
  revalidatePath("/", "layout");
  return { ok: message };
}
