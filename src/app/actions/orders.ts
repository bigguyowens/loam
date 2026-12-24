"use server";

import { query, transaction } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { recordPromoUse } from "@/app/actions/promotions";
import type { ValidatedPromo } from "@/app/actions/promotions";
import { sendOrderConfirmation } from "@/lib/email";
import { shippingFor } from "@/lib/commerce-config";
import { recordEvent } from "@/lib/events";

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

export type PlaceOrderResult =
  | { success: true; orderId: number }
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

      const rows = await q<{ id: number }>(
        `INSERT INTO orders (user_id, status, total, items, shipping, promo_id, promo_code, discount_amount, status_history, updated_at)
         VALUES ($1, 'pending', $2, $3, $4, $5, $6, $7, $8, NOW())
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

    // Send order confirmation email (fire-and-forget)
    const TAX_RATE = 0.07;
    const SHIP_FEE = shippingFor(subtotal);
    const tax = parseFloat((subtotal * TAX_RATE).toFixed(2));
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
