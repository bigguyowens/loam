/**
 * The receipt for a paid order, in one place.
 *
 * Two things can now be the first to learn a payment succeeded: the
 * webhook, or the server asking Stripe directly at the moment the shopper
 * finishes. Whichever gets there first sends the receipt, and markOrderPaid
 * being idempotent is what stops both doing it.
 *
 * Shared rather than copied, because the version that drifted would be the
 * one nobody reads - and the symptom of a drifted receipt is a customer
 * holding an email with the wrong total.
 */

import { query } from "@/lib/db";
import { sendOrderConfirmation } from "@/lib/email";

type Row = {
  items: { name: string; sku?: string; quantity: number; price: number }[];
  shipping: { email: string; firstName: string; address: string; city: string; state: string; zip: string };
  total: string; discount_amount: string; promo_code: string | null;
};

export async function sendPaidConfirmation(orderId: number): Promise<void> {
  try {
    const rows = await query<Row>(
      `SELECT items, shipping, total, discount_amount, promo_code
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
    // An order is paid whether or not its receipt sent. Never let a mail
    // failure propagate into the payment path.
    console.error("[order] confirmation email failed:", (e as Error)?.message);
  }
}
