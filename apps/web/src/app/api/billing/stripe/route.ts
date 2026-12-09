import type Stripe from "stripe";
import { eq } from "drizzle-orm";
import { billingEvents } from "@reelhouse/db/schema";
import { db } from "@/db";
import { applyStripeEvent, stripe } from "@/lib/billing/stripe";

/**
 * Stripe's webhook. Locally: `stripe listen --forward-to localhost:5195/api/billing/stripe`
 * and put the signing secret it prints in STRIPE_WEBHOOK_SECRET.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !process.env.STRIPE_SECRET_KEY) return new Response("Stripe isn't set up", { status: 404 });
  const signature = req.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), signature, secret);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }

  // Stripe can send the same event more than once; handle each only once.
  const [seen] = await db.select().from(billingEvents).where(eq(billingEvents.id, event.id));
  if (seen && !seen.error) return Response.json({ received: true, duplicate: true });

  try {
    await applyStripeEvent(event);
    await db.insert(billingEvents).values({ id: event.id, provider: "stripe", type: event.type })
      .onConflictDoUpdate({ target: billingEvents.id, set: { error: null } });
    return Response.json({ received: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db.insert(billingEvents).values({ id: event.id, provider: "stripe", type: event.type, error: message })
      .onConflictDoUpdate({ target: billingEvents.id, set: { error: message } });
    // A 500 makes Stripe retry later.
    return new Response("Couldn't apply the event", { status: 500 });
  }
}
