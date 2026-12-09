import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, gt, and } from "drizzle-orm";
import { money } from "@reelhouse/core/plans";
import { sessions } from "@reelhouse/db/schema";
import { DeleteAccount, Devices, EmailForm, PasswordForm, ResendVerification } from "@/components/account-forms";
import { PlainShell, SignOutLink } from "@/components/plain-shell";
import { db } from "@/db";
import { getAccess, getSubscription } from "@/lib/billing";
import { describeAgent } from "@/lib/devices";
import { requireUser } from "@/lib/session";
import { ago } from "@/lib/studio-format";

export const metadata: Metadata = { title: "Account" };

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-screen/15 py-8 md:grid-cols-[14rem_1fr]">
      <div><h2 className="text-lg font-bold text-dim">{title}</h2>{aside}</div>
      <div className="min-w-0 space-y-4">{children}</div>
    </section>
  );
}

const date = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export default async function Account() {
  const user = await requireUser();
  const [access, sub, rows] = await Promise.all([
    getAccess(user), getSubscription(user.id),
    db.select().from(sessions).where(and(eq(sessions.userId, user.id), gt(sessions.expiresAt, new Date()))).orderBy(desc(sessions.lastSeenAt)),
  ]);
  const devices = rows.map((s) => ({
    id: s.id, current: s.id === user.sessionId, label: describeAgent(s.userAgent),
    detail: `Signed in ${ago(s.createdAt)} · last active ${s.id === user.sessionId ? "now" : ago(s.lastSeenAt)}`,
  })).sort((a, b) => Number(b.current) - Number(a.current));

  return (
    <PlainShell right={<div className="flex items-center gap-6"><Link href="/browse" className="font-semibold text-dim hover:text-screen">Back to films</Link><SignOutLink /></div>}>
      <h1 className="text-4xl font-extrabold">Account</h1>
      <p className="mt-1 text-dim">Member since {date(rows.at(-1)?.createdAt ?? new Date())}</p>

      <div className="mt-8">
        <Section title="Membership">
          {access.ok ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xl font-bold">{access.plan.name}{access.state !== "staff" && <span className="text-base font-normal text-dim"> · {money(access.plan.price)} a month</span>}</p>
                <p className="text-dim">
                  {access.state === "staff" ? "Admin access, no plan needed."
                    : access.state === "trial" ? `Free trial until ${date(access.until!)}.`
                    : access.state === "ending" ? `Cancelled. Ends ${date(access.until!)}.`
                    : access.state === "grace" ? "Your last payment didn’t go through. Update your payment to keep watching."
                    : sub ? `Renews ${date(sub.currentPeriodEnd)}.` : ""}
                </p>
              </div>
              <div className="flex gap-3"><Link href="/plans" className="btn btn-soft">Change plan</Link><Link href="/account/billing" className="btn btn-soft">Billing</Link></div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-dim">No active plan.</p>
              <Link href="/plans" className="btn btn-main">Choose a plan</Link>
            </div>
          )}
        </Section>

        <Section title="Email">
          <p className="text-lg">{user.email} {user.emailVerifiedAt
            ? <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">Confirmed</span>
            : <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">Not confirmed</span>}</p>
          {!user.emailVerifiedAt && <p className="text-dim">Check your inbox for the confirmation link. <ResendVerification /></p>}
          <EmailForm current={user.email} />
        </Section>

        <Section title="Password"><PasswordForm /></Section>

        <Section title="Devices" aside={<p className="mt-1 text-sm text-dim">Places where you’re signed in.</p>}>
          <Devices devices={devices} />
        </Section>

        <Section title="Delete account"><DeleteAccount email={user.email} /></Section>
      </div>
    </PlainShell>
  );
}
