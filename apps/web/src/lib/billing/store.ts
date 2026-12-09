import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { billingCustomers, invoices, subscriptions, type BillingProvider } from "@reelhouse/db/schema";
import { db } from "@/db";
import type { InvoiceSnapshot, StoredSub, SubSnapshot } from "./types";

/**
 * Saves the provider's view of a subscription. Events can arrive late or out of order,
 * so an event about an old subscription never overwrites a newer, live one.
 */
export async function saveSubscription(s: SubSnapshot) {
  await db.insert(subscriptions).values({ ...s, updatedAt: new Date() }).onConflictDoUpdate({
    target: subscriptions.userId,
    set: {
      provider: s.provider, providerId: s.providerId, plan: s.plan, status: s.status,
      currentPeriodStart: s.currentPeriodStart, currentPeriodEnd: s.currentPeriodEnd,
      cancelAtPeriodEnd: s.cancelAtPeriodEnd, trialEnd: s.trialEnd, canceledAt: s.canceledAt, updatedAt: new Date(),
    },
    setWhere: sql`${subscriptions.providerId} = ${s.providerId}
      or ${subscriptions.status} in ('canceled', 'incomplete', 'unpaid')
      or ${subscriptions.currentPeriodEnd} < now()`,
  });
}

export async function saveInvoice(i: InvoiceSnapshot) {
  await db.insert(invoices).values(i).onConflictDoUpdate({
    target: invoices.providerId,
    set: { amount: i.amount, status: i.status, description: i.description, url: i.url },
  });
}

export async function getSubscriptionRow(userId: string): Promise<StoredSub | null> {
  const [row] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId));
  return row ?? null;
}

export async function getInvoices(userId: string, limit = 24) {
  return db.select().from(invoices).where(eq(invoices.userId, userId)).orderBy(desc(invoices.createdAt)).limit(limit);
}

export async function getCustomerId(userId: string, provider: BillingProvider) {
  const [row] = await db.select().from(billingCustomers).where(eq(billingCustomers.userId, userId));
  return row?.provider === provider ? row.customerId : null;
}

export async function saveCustomer(userId: string, provider: BillingProvider, customerId: string) {
  await db.insert(billingCustomers).values({ userId, provider, customerId })
    .onConflictDoUpdate({ target: billingCustomers.userId, set: { provider, customerId } });
}

export async function userForCustomer(customerId: string) {
  const [row] = await db.select({ userId: billingCustomers.userId }).from(billingCustomers).where(eq(billingCustomers.customerId, customerId));
  return row?.userId ?? null;
}
