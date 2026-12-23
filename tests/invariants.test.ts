/**
 * The three rules the money paths depend on.
 *
 * Each of these was broken at some point during the build, each failure was
 * silent, and a typecheck and a successful production build would all have
 * passed while the store charged a customer one cent for a $68 plant. They
 * are the regression tests for those three bugs.
 *
 * These need a real Postgres: the invariants are enforced by the database,
 * not by application code, so mocking it would test nothing.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";

// Hoisted so the vi.mock factories below can reach it.
const ctx = vi.hoisted(() => ({
  session: null as { id: number; email: string; role: string } | null,
}));

// getSession() reads cookies via next/headers, which does not exist outside a
// request. The tests set ctx.session directly instead.
vi.mock("@/lib/auth", () => ({
  getSession: async () => ctx.session,
}));

// Nothing here should send mail.
vi.mock("@/lib/email", () => ({
  sendOrderConfirmation: async () => {},
  sendQuoteReady: async () => {},
  sendReturnConfirmation: async () => {},
  sendReturnStatusUpdate: async () => {},
  sendContactReplyEmail: async () => {},
  sendPasswordResetEmail: async () => {},
}));

vi.mock("next/cache", () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
}));

import { query, transaction } from "@/lib/db";
import { placeOrderAction } from "@/app/actions/orders";
import { placeQuoteOrderAction } from "@/app/actions/quotes";
import {
  mkProduct, mkUser, mkAcceptedQuote, cartLine, shipping, cleanup,
} from "./helpers";

beforeAll(async () => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL must point at a scratch database to run these tests");
  }
  await cleanup();
});

afterAll(async () => {
  await cleanup();
});

describe("the server decides the price", () => {
  it("ignores the price the browser sends and charges the catalogue price", async () => {
    const product = await mkProduct({ price: 68.0, inventory: 50 });
    ctx.session = null; // guest checkout

    const res = await placeOrderAction(
      [cartLine(product.id, { claimedPrice: 0.01, quantity: 2 })],
      shipping,
      0.02, // what the "browser" displayed
    );

    expect(res.success).toBe(true);
    if (!res.success) return;

    // 2 x 68.00 = 136.00 subtotal, free shipping over 75, 7% tax = 145.52
    const [order] = await query<{ total: string; items: unknown }>(
      `SELECT total, items FROM orders WHERE id = $1`,
      [res.orderId],
    );
    expect(Number(order.total)).toBeCloseTo(145.52, 2);

    // and the stored line item carries the real price, not the claimed one
    const items = order.items as Array<{ price: number; name: string }>;
    expect(items[0].price).toBe(68);
    expect(items[0].price).not.toBe(0.01);
  });

  it("refuses an order for a product that does not exist", async () => {
    ctx.session = null;
    const res = await placeOrderAction(
      [cartLine(999999999, { claimedPrice: 5, quantity: 1 })],
      shipping,
      5,
    );
    expect(res.success).toBe(false);
  });
});

describe("stock is reserved, not checked", () => {
  it("lets exactly one of several concurrent buyers take the last unit", async () => {
    const product = await mkProduct({ price: 10.0, inventory: 1 });
    ctx.session = null;

    const buy = () =>
      placeOrderAction(
        [cartLine(product.id, { claimedPrice: 10, quantity: 1 })],
        shipping,
        21.4,
      );

    // Promise.all alone does NOT produce a race: the first order can finish
    // before the second reads inventory, so the pre-check catches it and the
    // reservation is never exercised. Verified by mutation - removing the
    // `AND inventory >= $1` guard still passed a plain Promise.all test.
    //
    // So hold the row with FOR UPDATE until every buyer has read stock and
    // queued on the decrement, then release them all at once.
    let release!: () => void;
    const gate = new Promise<void>(r => { release = r; });

    const barrier = transaction(async (q) => {
      await q(`SELECT inventory FROM products WHERE id = $1 FOR UPDATE`, [product.id]);
      await gate;
      return null;
    });

    const buys = Promise.all([buy(), buy(), buy(), buy()]);
    // Plain SELECTs are not blocked by FOR UPDATE, so by now all four have
    // passed their pre-check and are waiting on the UPDATE.
    await new Promise(r => setTimeout(r, 400));
    release();
    await barrier;
    const results = await buys;

    expect(results.filter(r => r.success).length).toBe(1);

    const [row] = await query<{ inventory: number }>(
      `SELECT inventory FROM products WHERE id = $1`,
      [product.id],
    );
    // Never negative: overselling shows up here even if the count above
    // happens to come out right.
    expect(row.inventory).toBe(0);
    expect(row.inventory).toBeGreaterThanOrEqual(0);
  });

  it("does not oversell when the requested quantity exceeds stock", async () => {
    const product = await mkProduct({ price: 10.0, inventory: 3 });
    ctx.session = null;

    const res = await placeOrderAction(
      [cartLine(product.id, { claimedPrice: 10, quantity: 5 })],
      shipping,
      53.5,
    );

    expect(res.success).toBe(false);

    const [row] = await query<{ inventory: number }>(
      `SELECT inventory FROM products WHERE id = $1`,
      [product.id],
    );
    expect(row.inventory).toBe(3); // untouched
  });
});

describe("a quote converts exactly once", () => {
  it("refuses a second conversion of the same quote", async () => {
    const user = await mkUser();
    const product = await mkProduct({ price: 40.0, inventory: 10 });
    const quote = await mkAcceptedQuote({
      customerId: user.id,
      productId: product.id,
      quantity: 1,
      quotedPrice: 30.0,
    });
    ctx.session = { id: user.id, email: user.email, role: "customer" };

    const first = await placeQuoteOrderAction(quote.id, shipping);
    const second = await placeQuoteOrderAction(quote.id, shipping);

    expect(first.success).toBe(true);
    expect(second.success).toBe(false);

    const [row] = await query<{ order_id: number | null }>(
      `SELECT order_id FROM quotes WHERE id = $1`,
      [quote.id],
    );
    if (first.success) expect(row.order_id).toBe(first.orderId);
  });

  it("lets only one of two concurrent conversions through", async () => {
    const user = await mkUser();
    const product = await mkProduct({ price: 40.0, inventory: 10 });
    const quote = await mkAcceptedQuote({
      customerId: user.id,
      productId: product.id,
      quantity: 1,
      quotedPrice: 30.0,
    });
    ctx.session = { id: user.id, email: user.email, role: "customer" };

    const results = await Promise.all([
      placeQuoteOrderAction(quote.id, shipping),
      placeQuoteOrderAction(quote.id, shipping),
    ]);

    // The pre-check cannot catch this one; the atomic claim is what does.
    expect(results.filter(r => r.success).length).toBe(1);

    const [count] = await query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM orders WHERE user_id = $1`,
      [user.id],
    );
    expect(Number(count.n)).toBe(1);
  });
});
