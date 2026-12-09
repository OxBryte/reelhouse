import type { Plan } from "@reelhouse/core/plans";
import type { BillingProvider, SubStatus } from "@reelhouse/db/schema";

export type Customer = { id: string; email: string };

/** A subscription as the provider sees it, in the shape our table stores. */
export type SubSnapshot = {
  userId: string;
  provider: BillingProvider;
  providerId: string;
  plan: string;
  status: SubStatus;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
  trialEnd: Date | null;
  canceledAt: Date | null;
};

export type InvoiceSnapshot = {
  userId: string;
  provider: BillingProvider;
  providerId: string;
  amount: number;
  currency: string;
  status: "paid" | "open" | "failed" | "void";
  description: string;
  url: string | null;
  createdAt?: Date;
};

export type StoredSub = SubSnapshot & { id: string; createdAt: Date; updatedAt: Date };

/** What every payment provider must do. The rest of the site only talks to this. */
export interface Provider {
  id: BillingProvider;
  /** Shown on the billing page, e.g. "Stripe (test mode)". */
  label: string;
  /** A page to send the viewer to for paying. */
  checkout(customer: Customer, plan: Plan, trial: boolean, site: string): Promise<string>;
  changePlan(sub: StoredSub, plan: Plan): Promise<string>;
  setCancelAtPeriodEnd(sub: StoredSub, cancel: boolean): Promise<void>;
  /** Ends the plan right away, for account deletion. */
  cancelNow(sub: StoredSub): Promise<void>;
  /** The provider's own page for cards and invoices, if it has one. */
  portal(customer: Customer, site: string): Promise<string | null>;
}
