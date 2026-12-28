"use server";

import { query, transaction } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { recordPromoUse } from "@/app/actions/promotions";
import type { ValidatedPromo } from "@/app/actions/promotions";
import { sendOrderConfirmation } from "@/lib/email";
import { shippingFor } from "@/lib/commerce-config";
import { recordEvent } from "@/lib/events";
import { getPaymentConfig, uiNeedsPublishableKey } from "@/lib/payments";
import { createCheckoutSession, createPaymentIntent, SESSION_TTL_SECONDS } from "@/lib/stripe";
import { sweepExpiredOrders, markOrderPaymentFailed } from "@/lib/order-payments";

export type OrderItem = {
  id: string; name: string; slug: string; image: string;
  price: number; quantity: number; sku: string; brand: string;
};

export type ShippingInfo = {
  firstName: string; lastName: string; email: string; phone: string;
  company: string; address: string; city: string; state: string;
  zip: string; country: string;
};

/** Thrown inside the order transaction so the whole order rolls back. */
class OutOfStock extends Error {
  constructor(public productName: string) {
    super(`Out of stock: ${productName}`);
    this.name = "OutOfStock";
  }
}

/**
 * Three shapes of success, told apart by which field is present. The absent
 * fields are spelled out as `?: undefined` rather than left off, because
 * that is what lets `if (result.clientSecret)` narrow the union - without
 * them TypeScript refuses the property access entirely.
 *
 * The publishable key rides along with the embedded variant. It is public by
 * design: it ships in client-side JavaScript on every Stripe integration
 * there is. The secret key never leaves the server.
 */
export type PlaceOrderResult =
  /** No payment provider: the order is captured and we are done. */
  | { success: true; orderId: number;
      redirectUrl?: undefined; clientSecret?: undefined; publishableKey?: undefined }
  /** Hosted checkout: send the browser to Stripe. */
  | { success: true; orderId: number; redirectUrl: string;
      clientSecret?: undefined; publishableKey?: undefined }
  /**
   * Inline card form. Two layouts arrive here:
   *
   *   embedded    - a Checkout Session secret, rendered on a second screen.
   *   single_page - a Payment Intent secret, confirmed in place. It carries
   *                 `returnUrl` because the browser, not Stripe's own UI,
   *                 is the thing performing the confirmation and has to be
   *                 told where to send the shopper afterwards.
   */
  | { success: true; orderId: number; clientSecret: string; publishableKey: string;
      returnUrl?: string; redirectUrl?: undefined }
  | { success: false; error: string };

export async function placeOrderAction(
  items: OrderItem[],
  shipping: ShippingInfo,
  total: number,
  promo?: ValidatedPromo | null,
): Promise<PlaceOrderResult> {
  if (!items.length) return { success: false, error: "Cart is empty." };

  try {
    const session = await getSession();
    const userId = session?.id ?? null;

    // Give back stock held by checkouts nobody finished. Done here rather
    // than on a timer so a bare `docker compose up` needs no job runner;
    // see sweepExpiredOrders for why that is safe to run concurrently.
    // It must happen BEFORE the stock check below, or a shopper can be
    // told something is sold out while an abandoned cart is still holding
    // the last one.
    const payments = await getPaymentConfig();
    if (payments.provider !== "none") await sweepExpiredOrders();

    // Re-price the whole order from the database. Item prices arrive from the
    // browser (they are persisted in localStorage), so they are untrusted input:
    // anything the client sends is treated as a request, never as a price.
    const ids = items.map(i => Number(i.id)).filter(Number.isInteger);
    if (ids.length !== items.length) return { success: false, error: "Cart contains an invalid item." };

    const priced = await query<{ id: number; name: string; price: string; inventory: number }>(
      `SELECT id, name, price, inventory FROM products WHERE id = ANY($1::int[])`,
      [ids]
    );
    const byId = new Map(priced.map(p => [p.id, p]));

    const verifiedItems: OrderItem[] = [];
    for (const item of items) {
      const row = byId.get(Number(item.id));
      if (!row) return { success: false, error: `"${item.name}" is no longer available.` };

      const qty = Math.floor(Number(item.quantity));
      if (!Number.isInteger(qty) || qty < 1) return { success: false, error: `Invalid quantity for "${row.name}".` };
      if (row.inventory < qty) return { success: false, error: `Only ${row.inventory} left of "${row.name}".` };

      // Authoritative price, not the one the browser sent.
      verifiedItems.push({ ...item, name: row.name, price: Number(row.price), quantity: qty });
    }

    const subtotal       = verifiedItems.reduce((s, i) => s + i.price * i.quantity, 0);
    const discountAmount = promo ? parseFloat((subtotal * (promo.discount_percent / 100)).toFixed(2)) : 0;
    const discountedSub  = subtotal - discountAmount;
    const TAX            = 0.07;
    const verifiedTotal  = parseFloat(
      (discountedSub + shippingFor(discountedSub) + discountedSub * TAX).toFixed(2)
    );

    // `total` is what the browser displayed. It is never stored; it is only
    // compared, so a mismatch surfaces a pricing drift instead of being billed.
    if (Math.abs(verifiedTotal - total) > 0.01) {
      console.warn(`[orders] client total ${total} != server total ${verifiedTotal}; using server total`);
    }

    items = verifiedItems;

    // Reserve stock and write the order together. The checks above read
    // inventory a moment ago; the decrement below is what actually enforces
    // it, so two shoppers racing for the last unit cannot both succeed.
    const orderId = await transaction(async (q) => {
      for (const item of items) {
        const taken = await q<{ id: number }>(
          `UPDATE products SET inventory = inventory - $1
           WHERE id = $2 AND inventory >= $1
           RETURNING id`,
          [item.quantity, Number(item.id)]
        );
        if (!taken.length) throw new OutOfStock(item.name);
      }

      const takingCard = payments.provider === "stripe";
      const rows = await q<{ id: number }>(
        `INSERT INTO orders (user_id, status, total, items, shipping, promo_id, promo_code,
                             discount_amount, status_history, updated_at,
                             payment_status, payment_provider, payment_expires_at)
         VALUES ($1, 'pending', $2, $3, $4, $5, $6, $7, $8, NOW(), $9, $10, $11)
         RETURNING id`,
        [
          userId,
          verifiedTotal,
          JSON.stringify(items),
          JSON.stringify(shipping),
          promo?.id ?? null,
          promo?.code ?? null,
          discountAmount,
          JSON.stringify([{ status: "pending", timestamp: new Date().toISOString() }]),
          takingCard ? "awaiting_payment" : "unpaid",
          takingCard ? "stripe" : null,
          takingCard ? new Date(Date.now() + SESSION_TTL_SECONDS * 1000) : null,
        ]
      );
      return rows[0].id;
    });

    // Record promo use and increment used_count
    if (promo) {
      await recordPromoUse(promo.id, userId, orderId);
    }

    // Bottom of the conversion funnel. Uses the server's own verified total,
    // not the figure the browser sent, so the funnel's revenue agrees with
    // the orders table. recordEvent never throws.
    await recordEvent("order_placed", {
      orderId,
      userId,
      valueCents: Math.round(verifiedTotal * 100),
    });

    const TAX_RATE = 0.07;
    const SHIP_FEE = shippingFor(subtotal);
    const tax = parseFloat((subtotal * TAX_RATE).toFixed(2));

    // ── Card payment, if a provider is configured ─────────────────────
    //
    // Stock is already reserved and the order already exists. What follows
    // only decides where the customer goes next. If Stripe is unreachable
    // the order stays, unpaid and holding stock, and the sweeper releases
    // it in thirty minutes - the shopper sees an error rather than a
    // half-finished checkout.
    if (payments.provider === "stripe" && payments.secretKey) {
      const base = (process.env.SITE_URL || "").replace(/\/$/, "");

      // ?paid=1 tells the confirmation page the shopper is arriving from a
      // payment attempt, so it empties the cart. Without the marker,
      // reopening this URL later from order history would clear a cart in
      // progress. Both UIs come back to the same place.
      const back = `${base}/order-confirmation/${orderId}?paid=1`;

      const common = {
        secretKey: payments.secretKey,
        orderId,
        // Prices here are the server's verified ones, never the browser's.
        lines: items.map(i => ({
          name: i.name,
          unitAmountCents: Math.round(i.price * 100),
          quantity: i.quantity,
        })),
        shippingCents: Math.round(SHIP_FEE * 100),
        taxCents: Math.round((tax - discountAmount * TAX_RATE) * 100),
        currency: "usd",
        customerEmail: shipping.email,
      };

      // The operator picks the layout. Both inline layouts need a
      // publishable key to run Stripe.js; without one, fall back to the
      // hosted page rather than rendering a card form that cannot mount.
      const canRunStripeJs =
        uiNeedsPublishableKey(payments.checkoutUi) && !!payments.publishableKey;

      // ── Single page: a Payment Intent, confirmed by the browser ──────
      //
      // The card fields were already on screen while the shopper filled in
      // their address. All that is left is to create the Intent for the
      // amount the server just verified and hand back its client secret.
      // The browser confirms it; the webhook decides whether it worked.
      if (canRunStripeJs && payments.checkoutUi === "single_page") {
        const intent = await createPaymentIntent({
          secretKey: payments.secretKey,
          orderId,
          amountCents: Math.round(verifiedTotal * 100),
          currency: "usd",
          customerEmail: shipping.email,
        });

        if (!intent.ok) {
          await markOrderPaymentFailed(orderId);
          return { success: false, error: `Payment could not be started: ${intent.error}` };
        }

        await query(
          `UPDATE orders SET payment_ref = $2, payment_intent = $3, payment_expires_at = $4
             WHERE id = $1`,
          [orderId, intent.id, intent.id,
           new Date(Date.now() + SESSION_TTL_SECONDS * 1000)]);

        return { success: true, orderId,
                 clientSecret: intent.clientSecret,
                 publishableKey: payments.publishableKey!,
                 returnUrl: back };
      }

      const session = await createCheckoutSession(
        canRunStripeJs
          ? { ...common, ui: "embedded", returnUrl: back }
          : { ...common, ui: "hosted", successUrl: back,
              cancelUrl: `${base}/checkout?cancelled=${orderId}` },
      );

      if (!session.ok) {
        await markOrderPaymentFailed(orderId);
        return { success: false, error: `Payment could not be started: ${session.error}` };
      }

      await query(
        `UPDATE orders SET payment_ref = $2, payment_expires_at = $3 WHERE id = $1`,
        [orderId, session.id, session.expiresAt]);

      // No confirmation email yet. The order is not paid, and the webhook
      // sends it once the money actually lands.
      return session.ui === "embedded"
        ? { success: true, orderId,
            clientSecret: session.clientSecret,
            publishableKey: payments.publishableKey! }
        : { success: true, orderId, redirectUrl: session.url };
    }

    // Send order confirmation email (fire-and-forget)
    sendOrderConfirmation({
      to: shipping.email,
      firstName: shipping.firstName,
      orderId,
      items: items.map(i => ({ name: i.name, sku: i.sku, quantity: i.quantity, price: i.price })),
      subtotal,
      discount: discountAmount,
      shipping: SHIP_FEE,
      tax,
      total: verifiedTotal,
      shippingAddress: { address: shipping.address, city: shipping.city, state: shipping.state, zip: shipping.zip },
      promoCode: promo?.code,
    }).catch(err => console.error("Order confirmation email failed:", err));

    return { success: true, orderId };
  } catch (err) {
    if (err instanceof OutOfStock) {
      // Someone took the last one between our check and our reservation.
      return { success: false, error: `"${err.productName}" just sold out. Please adjust your cart.` };
    }
    console.error("placeOrder error:", err);
    return { success: false, error: "Failed to place order. Please try again." };
  }
}
