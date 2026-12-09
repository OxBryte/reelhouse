import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getPlan, money, TRIAL_DAYS } from "@reelhouse/core/plans";
import { demoCheckouts } from "@reelhouse/db/schema";
import { DemoPay } from "@/components/demo-pay";
import { PlainShell } from "@/components/plain-shell";
import { db } from "@/db";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Checkout" };
type Props = { params: Promise<{ id: string }> };

/** The demo provider's checkout page. With Stripe set up, people go to Stripe's page instead. */
export default async function DemoCheckout({ params }: Props) {
  const user = await requireUser();
  const { id } = await params;
  const [row] = await db.select().from(demoCheckouts).where(and(eq(demoCheckouts.id, id), eq(demoCheckouts.userId, user.id)));
  if (!row) notFound();
  const plan = getPlan(row.plan)!;
  const expired = row.status !== "open" || row.expiresAt < new Date();

  return (
    <PlainShell narrow right={<Link href="/plans?canceled=1" className="font-semibold text-dim hover:text-screen">Cancel</Link>}>
      <p className="text-sm font-semibold uppercase tracking-widest text-dim">Step 2 of 2</p>
      <h1 className="mt-2 text-3xl font-extrabold">Confirm your plan</h1>
      <div className="mt-6 rounded-lg bg-velvet p-5 ring-1 ring-screen/10">
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-lg font-bold">Reelhouse {plan.name}</p>
          <Link href="/plans" className="text-sm font-semibold text-sky-300 hover:underline">Change</Link>
        </div>
        <p className="text-dim">{plan.blurb}</p>
        <dl className="mt-4 space-y-2 border-t border-screen/10 pt-4">
          {row.trial && <div className="flex justify-between"><dt>Free trial</dt><dd>{TRIAL_DAYS} days</dd></div>}
          <div className="flex justify-between"><dt>Then each month</dt><dd>{money(plan.price)}</dd></div>
          <div className="flex justify-between text-lg font-bold"><dt>Due today</dt><dd>{money(row.amount)}</dd></div>
        </dl>
      </div>
      <div className="mt-6 rounded-lg border border-dashed border-amber-400/50 p-5">
        <p className="font-semibold text-amber-200">Demo payments</p>
        <p className="mt-1 text-sm text-dim">This copy of Reelhouse has no payment provider set up, so nothing is charged and no card is needed. Add Stripe test keys to use Stripe’s real checkout instead.</p>
      </div>
      {expired ? (
        <p className="mt-6 text-alarm">This checkout has expired. <Link href="/plans" className="underline">Start again</Link>.</p>
      ) : (
        <DemoPay id={row.id} label={row.trial ? "Start free trial" : `Pay ${money(row.amount)}`} />
      )}
      <p className="mt-4 text-sm text-dim">By continuing you agree that Reelhouse is a portfolio project and not a real streaming service.</p>
    </PlainShell>
  );
}
