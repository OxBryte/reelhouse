import type { Metadata } from "next";
import Link from "next/link";
import { accessFor, isPlanId } from "@reelhouse/core/plans";
import { PlainShell, SignOutLink } from "@/components/plain-shell";
import { PlanPicker } from "@/components/plan-picker";
import { getAccess, getSubscription, trialEligible } from "@/lib/billing";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Choose a plan" };
type Props = { searchParams: Promise<{ canceled?: string }> };

export default async function Plans({ searchParams }: Props) {
  const user = await requireUser();
  const [sub, access, trial, { canceled }] = await Promise.all([getSubscription(user.id), getAccess(user), trialEligible(user.id), searchParams]);
  const running = Boolean(sub && accessFor(sub).ok && ["trialing", "active", "past_due"].includes(sub.status));
  const lapsed = sub && !access.ok;

  return (
    <PlainShell right={access.ok ? <Link href="/browse" className="font-semibold text-dim hover:text-screen">Back to films</Link> : <SignOutLink />}>
      <p className="text-sm font-semibold uppercase tracking-widest text-dim">{running ? "Change plan" : "Step 1 of 2"}</p>
      <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{running ? "Pick a different plan" : "Choose the plan that’s right for you"}</h1>
      {canceled && <p role="status" className="mt-4 rounded bg-curtain px-4 py-3">Checkout was cancelled, and nothing was charged. Pick a plan whenever you’re ready.</p>}
      {lapsed && <p role="status" className="mt-4 rounded bg-curtain px-4 py-3">Your last plan has ended. Pick one to start watching again.</p>}
      {access.ok && access.state === "staff" && <p className="mt-4 rounded bg-curtain px-4 py-3">You’re an admin, so you can watch everything without a plan. You can still try the checkout here.</p>}
      <div className="mt-8"><PlanPicker current={sub && isPlanId(sub.plan) ? sub.plan : null} trial={trial} running={running} /></div>
    </PlainShell>
  );
}
