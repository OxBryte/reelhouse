import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { accessFor, getPlan, PLANS } from "@reelhouse/core/plans";
import { invoices, profiles, subscriptions, users } from "@reelhouse/db/schema";
import { db } from "@/db";

/** Everyone with an account, their plan, and what the paying ones bring in each month. */
export async function getMembers() {
  const rows = await db.select({
    id: users.id, email: users.email, role: users.role, createdAt: users.createdAt, verified: users.emailVerifiedAt,
    sub: subscriptions,
    profiles: sql<number>`(select count(*)::int from ${profiles} where ${profiles.userId} = ${users.id})`,
    paid: sql<number>`(select coalesce(sum(${invoices.amount}), 0)::int from ${invoices} where ${invoices.userId} = ${users.id} and ${invoices.status} = 'paid')`,
  }).from(users).leftJoin(subscriptions, eq(subscriptions.userId, users.id)).orderBy(desc(users.createdAt)).limit(500);

  const members = rows.map((r) => {
    const access = accessFor(r.sub);
    return { ...r, access, plan: getPlan(r.sub?.plan) };
  });
  const paying = members.filter((m) => m.access.ok && (m.access.state === "active" || m.access.state === "grace"));
  const mrr = paying.reduce((n, m) => n + (m.plan?.price ?? 0), 0);
  const byPlan = PLANS.map((p) => ({ plan: p, count: members.filter((m) => m.access.ok && m.plan?.id === p.id).length }));
  return {
    members, mrr, byPlan,
    totals: {
      paying: paying.length,
      trial: members.filter((m) => m.access.ok && m.access.state === "trial").length,
      pastDue: members.filter((m) => m.sub?.status === "past_due").length,
      cancelling: members.filter((m) => m.access.ok && m.access.state === "ending").length,
    },
  };
}
