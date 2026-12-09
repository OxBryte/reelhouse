import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PlainShell } from "@/components/plain-shell";
import { syncCheckout } from "@/lib/billing/stripe";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Finishing up" };
type Props = { searchParams: Promise<{ session_id?: string }> };

/** Where Stripe sends people after paying. Reads the result directly so it doesn't wait on the webhook. */
export default async function BillingReturn({ searchParams }: Props) {
  const user = await requireUser();
  const { session_id } = await searchParams;
  const done = session_id && /^cs_[\w]+$/.test(session_id) ? await syncCheckout(session_id, user.id).catch(() => false) : false;
  if (done) redirect("/profiles?welcome=1");
  return (
    <PlainShell narrow>
      <h1 className="text-3xl font-extrabold">Still confirming your payment</h1>
      <p className="mt-3 text-dim">Stripe hasn’t confirmed it yet. This usually takes a few seconds.</p>
      <div className="mt-6 flex gap-3"><Link className="btn btn-main" href={`/billing/return?session_id=${session_id ?? ""}`}>Check again</Link><Link className="btn btn-soft" href="/plans">Back to plans</Link></div>
    </PlainShell>
  );
}
