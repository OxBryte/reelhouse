import type { Metadata } from "next";
import Link from "next/link";
import { accessFor, getPlan, money } from "@reelhouse/core/plans";
import { BillingControls } from "@/components/billing-controls";
import { PlainShell } from "@/components/plain-shell";
import { activeProvider, getInvoices, getSubscription, providerOf } from "@/lib/billing";
import { demoTools } from "@/lib/demo-tools";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Billing" };
const date = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const STATUS: Record<string, string> = { trialing: "Free trial", active: "Active", past_due: "Payment failed", canceled: "Ended", incomplete: "Not finished", unpaid: "Unpaid" };

export default async function Billing() {
  const user = await requireUser();
  const [sub, invoices] = await Promise.all([getSubscription(user.id), getInvoices(user.id)]);
  const plan = getPlan(sub?.plan);
  const access = accessFor(sub);
  const provider = sub ? providerOf(sub) : activeProvider();
  const running = Boolean(sub && ["trialing", "active", "past_due"].includes(sub.status));

  return (
    <PlainShell right={<Link href="/account" className="font-semibold text-dim hover:text-screen">Account</Link>}>
      <h1 className="text-4xl font-extrabold">Billing</h1>
      <p className="mt-1 text-dim">Payments by {provider.label}.</p>

      <section className="mt-8 rounded-lg bg-velvet p-6 ring-1 ring-screen/10">
        {sub && plan ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-2xl font-bold">{plan.name} <span className="text-base font-normal text-dim">{money(plan.price)} a month</span></p>
                <p className="mt-1">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${sub.status === "past_due" ? "bg-bulb/20 text-alarm" : access.ok ? "bg-emerald-500/15 text-emerald-300" : "bg-screen/10 text-dim"}`}>{sub.cancelAtPeriodEnd && running ? "Cancelled" : STATUS[sub.status]}</span>
                </p>
              </div>
              <Link href="/plans" className={`btn ${running ? "btn-soft" : "btn-main"}`}>{running ? "Change plan" : "Choose a plan"}</Link>
            </div>
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <div><dt className="text-dim">{sub.status === "trialing" ? "Trial ends" : sub.status === "past_due" ? "Payment due" : running && !sub.cancelAtPeriodEnd ? "Next bill" : "Access until"}</dt><dd className="text-base">{date(sub.status === "trialing" && sub.trialEnd ? sub.trialEnd : sub.currentPeriodEnd)}</dd></div>
              <div><dt className="text-dim">Next amount</dt><dd className="text-base">{running && !sub.cancelAtPeriodEnd ? money(plan.price) : "Nothing"}</dd></div>
              <div><dt className="text-dim">Screens and picture</dt><dd className="text-base">{plan.screens} at once, up to {plan.maxHeight}p</dd></div>
            </dl>
            {sub.status === "past_due" && <p className="rounded bg-bulb/15 px-4 py-3 text-alarm">Your last payment didn’t go through. You can keep watching for a few days while it’s retried.</p>}
            <BillingControls canCancel={running && !sub.cancelAtPeriodEnd} canResume={running && sub.cancelAtPeriodEnd}
              portal={sub.provider === "stripe"} demo={running && sub.provider === "demo" && demoTools()} pastDue={sub.status === "past_due"} />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4"><p className="text-dim">You don’t have a plan yet.</p><Link href="/plans" className="btn btn-main">Choose a plan</Link></div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="mb-3 text-xl font-bold">Payment history</h2>
        {invoices.length === 0 ? <p className="text-dim">No payments yet.</p> : (
          <div className="overflow-x-auto rounded-lg ring-1 ring-screen/10">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="bg-velvet text-dim"><tr><th className="p-3 font-medium">Date</th><th className="p-3 font-medium">Description</th><th className="p-3 font-medium">Status</th><th className="p-3 text-right font-medium">Amount</th></tr></thead>
              <tbody className="divide-y divide-screen/10">
                {invoices.map((i) => (
                  <tr key={i.id}>
                    <td className="whitespace-nowrap p-3 text-dim">{date(i.createdAt)}</td>
                    <td className="p-3">{i.url ? <a href={i.url} target="_blank" rel="noreferrer" className="underline">{i.description}</a> : i.description}</td>
                    <td className={`p-3 ${i.status === "failed" ? "text-alarm" : i.status === "paid" ? "text-emerald-300" : "text-dim"}`}>{i.status === "paid" ? "Paid" : i.status === "failed" ? "Declined" : i.status === "void" ? "Void" : "Due"}</td>
                    <td className="p-3 text-right tabular-nums">{money(i.amount, i.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PlainShell>
  );
}
