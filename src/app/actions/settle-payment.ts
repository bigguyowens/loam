"use server";

/**
 * The gate between "the shopper submitted a card" and "this order
 * succeeded". Nothing reaches an order confirmation without passing it.
 *
 * Why this exists rather than trusting the webhook alone:
 *
 * The webhook is signed and arrives even if the shopper closes the tab, so
 * it stays the backstop and the only thing that marks an order paid in the
 * background. But it is a push, and a push is not something you can wait
 * on at the exact moment you must decide what to show someone. It can be
 * seconds late. It can be missing entirely if an event type was never
 * subscribed - which happened on this project's own demo, where a card
 * succeeded, no webhook came, and the shopper was shown a green tick for
 * an order the system believed was unpaid.
 *
 * So at the decision point Loam pulls the answer from Stripe instead of
 * waiting for it. Same conclusion, same markOrderPaid, reached in one
 * round trip under Loam's control.
 *
 * The browser's own word is never used. It reports only that it finished;
 * what it finished with comes from Stripe over a server-to-server call.
 */

import { query } from "@/lib/db";
import { getPaymentConfig } from "@/lib/payments";
import { retrievePaymentIntent, retrieveCheckoutSession } from "@/lib/stripe";
import { markOrderPaid, markOrderPaymentFailed } from "@/lib/order-payments";
import { sendPaidConfirmation } from "@/lib/order-email";

export type SettleResult =
  /** Confirmed by the provider. Safe to show a confirmation. */
  | { paid: true }
  /** Not paid, and we know why. The order has been failed and stock released. */
  | { paid: false; failed: true; error: string }
  /**
   * Genuinely undecided - an async method still processing, or Stripe
   * unreachable. The order is left alone for the webhook and the sweeper.
   * The shopper must NOT be told it succeeded.
   */
  | { paid: false; failed: false; error: string };

type Row = {
  payment_status: string | null;
  payment_provider: string | null;
  payment_ref: string | null;
  payment_intent: string | null;
};

export async function settleOrderPayment(orderId: number): Promise<SettleResult> {
  const rows = await query<Row>(
    `SELECT payment_status, payment_provider, payment_ref, payment_intent
       FROM orders WHERE id = $1`, [orderId]);

  const order = rows[0];
  if (!order) return { paid: false, failed: true, error: "Order not found." };

  // Already settled by the webhook, which may well have beaten us here.
  if (order.payment_status === "paid") return { paid: true };

  // A store with no provider collects no money; capturing the order is the
  // whole transaction and it is complete by definition.
  if (!order.payment_provider || order.payment_provider === "none") return { paid: true };

  if (order.payment_status === "failed" || order.payment_status === "expired") {
    return { paid: false, failed: true,
             error: "This payment did not go through. You have not been charged." };
  }

  const cfg = await getPaymentConfig();
  if (!cfg.secretKey) {
    return { paid: false, failed: false,
             error: "Payment could not be verified: the store has no payment credentials configured." };
  }

  const ref = order.payment_intent ?? order.payment_ref;
  if (!ref) {
    return { paid: false, failed: true,
             error: "No payment was started for this order." };
  }

  // Intents start pi_, Checkout Sessions start cs_. Ask the right endpoint.
  const outcome = ref.startsWith("pi_")
    ? await retrievePaymentIntent(cfg.secretKey, ref)
    : await retrieveCheckoutSession(cfg.secretKey, ref);

  if (!outcome.ok) {
    // Could not reach Stripe. This is the one case where we genuinely do
    // not know, and guessing in either direction is wrong: calling it paid
    // could ship goods for free, calling it failed could reject a real
    // payment. Leave it for the webhook and say so plainly.
    return { paid: false, failed: false,
             error: `We could not confirm your payment with the provider (${outcome.error}). `
                  + `Your order is recorded and we will email you as soon as it clears.` };
  }

  if (outcome.paid) {
    // markOrderPaid returns false if the webhook already did this, which
    // is what keeps the receipt from being sent twice.
    const changed = await markOrderPaid(orderId, outcome.intentId);
    if (changed) await sendPaidConfirmation(orderId);
    return { paid: true };
  }

  // Stripe knows about it and it is not paid. Some of these are terminal,
  // some are still in flight - only fail the order for the terminal ones,
  // because failing a processing payment would release stock that is about
  // to be needed.
  const terminal = ["canceled", "requires_payment_method", "payment_failed"];
  if (terminal.includes(outcome.status)) {
    await markOrderPaymentFailed(orderId);
    return { paid: false, failed: true,
             error: "Your payment was not completed, so the order was not placed. "
                  + "You have not been charged." };
  }

  return { paid: false, failed: false,
           error: "Your payment is still being processed. We will email you as soon "
                + "as it clears, and nothing ships until it does." };
}


