/**
 * Stripe webhook. This, and only this, decides that an order is paid.
 *
 * The browser redirect after checkout is a convenience for the customer
 * and nothing more. It can be closed, lost to a dropped connection, or
 * simply typed into the address bar by anyone who fancies a free order.
 * Payment state changes here, behind a verified signature, or not at all.
 *
 * Point Stripe at:  https://your-store/api/webhooks/stripe
 * Events needed:    checkout.session.completed
 *                   checkout.session.expired
 *                   checkout.session.async_payment_succeeded
 *                   checkout.session.async_payment_failed
 *
 * And for the single-page layout, which runs on a Payment Intent rather
 * than a Checkout Session and therefore emits nothing above:
 *                   payment_intent.succeeded
 *                   payment_intent.payment_failed
 *                   payment_intent.canceled
 *
 * Subscribing to all seven is correct regardless of layout: an operator can
 * switch between them at any time, and a store that receives an event it
 * has no use for simply ignores it. A store MISSING one takes money and
 * never records it.
 */

import { NextRequest, NextResponse } from "next/server";
import { getPaymentConfig } from "@/lib/payments";
import { verifyStripeSignature } from "@/lib/stripe";
import {
  markOrderPaid, markOrderPaymentFailed,
  recordPaymentEvent, findOrderByPaymentRef,
} from "@/lib/order-payments";
import { sendOrderConfirmation } from "@/lib/email";
import { query } from "@/lib/db";

// Signature verification needs the exact bytes Stripe sent, so this route
// must never be statically optimised or have its body parsed for us.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type SessionObject = {
  id?: string;
  payment_intent?: string | null;
  client_reference_id?: string | null;
  metadata?: { order_id?: string } | null;
};

async function orderIdFor(session: SessionObject): Promise<number | null> {
  const fromMeta = Number(session.metadata?.order_id ?? session.client_reference_id);
  if (Number.isInteger(fromMeta) && fromMeta > 0) return fromMeta;
  if (session.id) return findOrderByPaymentRef(session.id);
  return null;
}

export async function POST(req: NextRequest) {
  const cfg = await getPaymentConfig();
  if (!cfg.webhookSecret) {
    // Nothing to verify against. Refuse rather than trust the payload.
    return NextResponse.json({ error: "Webhooks are not configured" }, { status: 503 });
  }

  const raw = await req.text();
  const verified = verifyStripeSignature(
    raw, req.headers.get("stripe-signature"), cfg.webhookSecret);

  if (!verified.ok) {
    console.warn("[stripe] rejected webhook:", verified.error);
    return NextResponse.json({ error: verified.error }, { status: 400 });
  }

  const { event } = verified;
  const session = (event.data?.object ?? {}) as SessionObject;
  const orderId = await orderIdFor(session);

  // Claim the event id. A redelivery loses the race and returns early, so
  // nothing is applied twice. Stripe wants a 2xx either way or it keeps
  // retrying a message we have already handled.
  const isNew = await recordPaymentEvent(event.id, event.type, orderId);
  if (!isNew) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  if (!orderId) {
    // Verified, but not about an order of ours. Acknowledge so Stripe stops.
    return NextResponse.json({ received: true, ignored: "no matching order" });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const changed = await markOrderPaid(
          orderId, (session.payment_intent as string) ?? null);
        if (changed) await sendPaidConfirmation(orderId);
        break;
      }
      case "checkout.session.expired":
      case "checkout.session.async_payment_failed": {
        await markOrderPaymentFailed(orderId);
        break;
      }

      // ── Single-page layout ────────────────────────────────────────
      //
      // Payment Element confirms a Payment Intent, not a Checkout Session,
      // so it emits an entirely different pair of events. Without these a
      // single-page store takes the money and never marks the order paid.
      //
      // The object IS the intent here, so its own id is the payment_intent.
      case "payment_intent.succeeded": {
        const changed = await markOrderPaid(orderId, session.id ?? null);
        if (changed) await sendPaidConfirmation(orderId);
        break;
      }
      case "payment_intent.payment_failed":
      case "payment_intent.canceled": {
        await markOrderPaymentFailed(orderId);
        break;
      }

      default:
        break;   // verified but uninteresting
    }
  } catch (e) {
    // A 500 makes Stripe retry, which is what we want if our own side
    // failed halfway. Drop the event id first so the retry is not treated
    // as a duplicate and skipped.
    console.error("[stripe] handler failed:", (e as Error)?.message);
    await query(`DELETE FROM payment_events WHERE id = $1`, [event.id]).catch(() => {});
    return NextResponse.json({ error: "handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

/**
 * The confirmation email moves here for card orders: before Stripe, an
 * order was final the moment it was placed, but a card order is not worth
 * confirming until the money actually arrives.
 */
async function sendPaidConfirmation(orderId: number) {
  try {
    const rows = await query<{
      items: { name: string; sku?: string; quantity: number; price: number }[];
      shipping: { email: string; firstName: string; address: string; city: string; state: string; zip: string };
      total: string; discount_amount: string; promo_code: string | null;
    }>(`SELECT items, shipping, total, discount_amount, promo_code
          FROM orders WHERE id = $1 LIMIT 1`, [orderId]);
    const o = rows[0];
    if (!o?.shipping?.email) return;

    const items = Array.isArray(o.items) ? o.items : [];
    const subtotal = items.reduce((s, i) => s + Number(i.price) * Number(i.quantity), 0);

    await sendOrderConfirmation({
      to: o.shipping.email,
      firstName: o.shipping.firstName,
      orderId,
      items: items.map(i => ({ name: i.name, sku: i.sku ?? "", quantity: i.quantity, price: i.price })),
      subtotal,
      discount: Number(o.discount_amount ?? 0),
      shipping: 0,
      tax: 0,
      total: Number(o.total),
      shippingAddress: {
        address: o.shipping.address, city: o.shipping.city,
        state: o.shipping.state, zip: o.shipping.zip,
      },
      promoCode: o.promo_code ?? undefined,
    });
  } catch (e) {
    console.error("[stripe] confirmation email failed:", (e as Error)?.message);
  }
}
