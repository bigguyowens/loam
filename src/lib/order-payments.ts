/**
 * Moving an order between payment states, and reclaiming stock from the
 * ones that never got paid.
 *
 * The rule that everything here exists to serve: stock is reserved the
 * moment an order is created, because that is the only way two people
 * cannot buy the last unit. The cost of that rule is that an abandoned
 * checkout holds inventory, so something has to give it back.
 */

import { query, transaction } from "@/lib/db";

type OrderItemRow = { id: string | number; quantity: number; name?: string };

/**
 * Return stock held by orders that were never paid for.
 *
 * Called opportunistically at the start of a checkout rather than from a
 * cron, so a plain `docker compose up` needs no job runner and the "four
 * commands" promise survives. A store with no traffic has nothing to
 * reclaim, and a busy one sweeps constantly. `/api/payments/sweep` exists
 * for anyone who would rather drive it on a schedule.
 *
 * The UPDATE ... RETURNING is what makes this safe to run concurrently:
 * Postgres hands each expired row to exactly one caller, so two overlapping
 * sweeps cannot both restock the same order.
 */
export async function sweepExpiredOrders(limit = 50): Promise<number> {
  try {
    return await transaction(async (q) => {
      const claimed = await q<{ id: number; items: OrderItemRow[] }>(`
        UPDATE orders
           SET payment_status = 'expired',
               status         = 'cancelled',
               updated_at     = NOW(),
               status_history = status_history || jsonb_build_object(
                 'status', 'cancelled',
                 'reason', 'payment not completed',
                 'timestamp', to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
         WHERE id IN (
           SELECT id FROM orders
            WHERE payment_status = 'awaiting_payment'
              AND payment_expires_at IS NOT NULL
              AND payment_expires_at < NOW()
            ORDER BY payment_expires_at
            LIMIT $1
            FOR UPDATE SKIP LOCKED
         )
        RETURNING id, items`, [limit]);

      for (const order of claimed) {
        const items = Array.isArray(order.items) ? order.items : [];
        for (const item of items) {
          const qty = Math.floor(Number(item.quantity));
          const pid = Number(item.id);
          if (!Number.isInteger(qty) || qty < 1 || !Number.isInteger(pid)) continue;
          await q(`UPDATE products SET inventory = inventory + $1 WHERE id = $2`, [qty, pid]);
        }
      }
      return claimed.length;
    });
  } catch (e) {
    // Never let housekeeping break a checkout.
    console.error("[payments] sweep failed:", (e as Error)?.message);
    return 0;
  }
}

/**
 * Mark an order paid. Returns false if it was already paid, which is the
 * normal outcome when Stripe redelivers a webhook.
 *
 * The WHERE clause does the idempotency: only a row still awaiting payment
 * can transition, so a replay updates nothing and the caller knows not to
 * send a second confirmation email.
 */
export async function markOrderPaid(
  orderId: number,
  paymentIntent: string | null,
): Promise<boolean> {
  const rows = await query<{ id: number }>(`
    UPDATE orders
       SET payment_status = 'paid',
           status         = 'processing',
           payment_intent = COALESCE($2, payment_intent),
           paid_at        = NOW(),
           updated_at     = NOW(),
           status_history = status_history || jsonb_build_object(
             'status', 'processing',
             'reason', 'payment confirmed',
             'timestamp', to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
     WHERE id = $1
       AND payment_status <> 'paid'
    RETURNING id`, [orderId, paymentIntent]);
  return rows.length > 0;
}

/**
 * Stock goes back immediately on an explicit failure rather than waiting
 * for the sweeper - the customer is still there and may want to retry.
 */
export async function markOrderPaymentFailed(orderId: number): Promise<boolean> {
  try {
    return await transaction(async (q) => {
      const rows = await q<{ id: number; items: OrderItemRow[] }>(`
        UPDATE orders
           SET payment_status = 'failed',
               status         = 'cancelled',
               updated_at     = NOW()
         WHERE id = $1
           AND payment_status = 'awaiting_payment'
        RETURNING id, items`, [orderId]);
      if (!rows.length) return false;

      for (const item of (Array.isArray(rows[0].items) ? rows[0].items : [])) {
        const qty = Math.floor(Number(item.quantity));
        const pid = Number(item.id);
        if (!Number.isInteger(qty) || qty < 1 || !Number.isInteger(pid)) continue;
        await q(`UPDATE products SET inventory = inventory + $1 WHERE id = $2`, [qty, pid]);
      }
      return true;
    });
  } catch (e) {
    console.error("[payments] failure handling failed:", (e as Error)?.message);
    return false;
  }
}

/** Record a provider event id so a redelivery is ignored. False if seen before. */
export async function recordPaymentEvent(
  eventId: string, type: string, orderId: number | null,
): Promise<boolean> {
  try {
    const rows = await query<{ id: string }>(
      `INSERT INTO payment_events (id, type, order_id) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO NOTHING RETURNING id`, [eventId, type, orderId]);
    return rows.length > 0;
  } catch (e) {
    console.error("[payments] could not record event:", (e as Error)?.message);
    // Fail closed: if we cannot prove this is new, do not act on it twice.
    return false;
  }
}

export async function findOrderByPaymentRef(ref: string): Promise<number | null> {
  const rows = await query<{ id: number }>(
    `SELECT id FROM orders WHERE payment_ref = $1 LIMIT 1`, [ref]);
  return rows[0]?.id ?? null;
}
