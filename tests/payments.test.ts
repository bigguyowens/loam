/**
 * Payments: secret storage, webhook signature verification, and the state
 * machine around held stock.
 *
 * These are the tests worth having. A bug in the funnel shows up as a
 * wrong number on a dashboard; a bug here either charges somebody twice,
 * marks an unpaid order as paid, or locks inventory forever.
 *
 * What is NOT covered, and cannot be without credentials: an actual call
 * to Stripe. Everything up to the HTTP boundary is tested; the boundary
 * itself needs test keys and `stripe listen`.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { createHmac } from "node:crypto";

import { encryptSecret, decryptSecret, maskSecret } from "@/lib/secrets";
import { verifyStripeSignature } from "@/lib/stripe";
import {
  sweepExpiredOrders, markOrderPaid, markOrderPaymentFailed,
  recordPaymentEvent, findOrderByPaymentRef,
} from "@/lib/order-payments";
import { query } from "@/lib/db";

const TAG = "loamtest-pay";
const ORIGINAL_SECRET = process.env.JWT_SECRET;

async function cleanup() {
  await query(`DELETE FROM payment_events WHERE id LIKE $1`, [TAG + "%"]);
  await query(`DELETE FROM orders WHERE shipping->>'company' = $1`, [TAG]);
  await query(`DELETE FROM products WHERE name LIKE $1`, [TAG + "%"]);
}

/** A product with known stock, and an order holding some of it. */
async function makeHeldOrder(opts: {
  stockLeft: number; held: number; expiresMinutes: number; ref?: string;
}): Promise<{ orderId: number; productId: number }> {
  const p = await query<{ id: number }>(
    `INSERT INTO products (name, slug, description, price, category, inventory, image)
     VALUES ($1, $2, 'test', 10.00, 'test', $3, '') RETURNING id`,
    [`${TAG}-product-${Math.random().toString(36).slice(2, 8)}`,
     `${TAG}-${Math.random().toString(36).slice(2, 8)}`, opts.stockLeft]);
  const productId = p[0].id;

  const o = await query<{ id: number }>(
    `INSERT INTO orders (status, total, items, shipping, payment_status,
                         payment_provider, payment_ref, payment_expires_at)
     VALUES ('pending', 10.00, $1, $2, 'awaiting_payment', 'stripe', $3,
             NOW() + ($4 || ' minutes')::interval)
     RETURNING id`,
    [JSON.stringify([{ id: productId, quantity: opts.held, name: "held" }]),
     JSON.stringify({ company: TAG, email: "t@example.test", firstName: "T" }),
     opts.ref ?? null,
     String(opts.expiresMinutes)]);

  return { orderId: o[0].id, productId };
}

const stockOf = async (id: number) =>
  Number((await query<{ inventory: number }>(
    `SELECT inventory FROM products WHERE id = $1`, [id]))[0].inventory);

const statusOf = async (id: number) =>
  (await query<{ payment_status: string }>(
    `SELECT payment_status FROM orders WHERE id = $1`, [id]))[0].payment_status;

beforeAll(() => { process.env.JWT_SECRET ??= "test-secret-not-a-real-one"; });
beforeEach(cleanup);
afterAll(async () => {
  await cleanup();
  if (ORIGINAL_SECRET !== undefined) process.env.JWT_SECRET = ORIGINAL_SECRET;
});

/**
 * Fixtures deliberately do NOT use the `sk_test_…` shape, even though that
 * is what these functions hold in production. GitHub's push protection
 * scans for it and blocks the push - correctly, since it cannot tell a
 * placeholder from a leaked key. The encryption does not care what the
 * plaintext looks like, so there is nothing to gain by arguing with the
 * scanner.
 */
const FAKE_KEY  = "provider-credential-placeholder-0001";
const FAKE_MASK = "tok_demo_AAAAAAAAAAAAAAAA_tail9876";

describe("secret storage", () => {
  it("round-trips a secret", () => {
    expect(decryptSecret(encryptSecret(FAKE_KEY))).toBe(FAKE_KEY);
  });

  it("produces different ciphertext each time (fresh nonce)", () => {
    const a = encryptSecret(FAKE_KEY);
    const b = encryptSecret(FAKE_KEY);
    expect(a).not.toBe(b);
    expect(decryptSecret(a)).toBe(decryptSecret(b));
  });

  it("refuses a tampered ciphertext rather than returning garbage", () => {
    const enc = encryptSecret(FAKE_KEY);
    const [v, iv, tag, data] = enc.split(":");
    const flipped = Buffer.from(data, "base64");
    flipped[0] ^= 0xff;
    expect(decryptSecret([v, iv, tag, flipped.toString("base64")].join(":"))).toBeNull();
  });

  it("returns null when JWT_SECRET has been rotated", () => {
    const enc = encryptSecret(FAKE_KEY);
    process.env.JWT_SECRET = "a-completely-different-secret";
    expect(decryptSecret(enc)).toBeNull();
    process.env.JWT_SECRET = ORIGINAL_SECRET ?? "test-secret-not-a-real-one";
    expect(decryptSecret(enc)).toBe(FAKE_KEY);
  });

  it("handles missing and malformed input without throwing", () => {
    expect(decryptSecret(null)).toBeNull();
    expect(decryptSecret("")).toBeNull();
    expect(decryptSecret("nonsense")).toBeNull();
    expect(decryptSecret("v9:a:b:c")).toBeNull();
  });

  it("masks without leaking the middle of the key", () => {
    const masked = maskSecret(FAKE_MASK);
    expect(masked).toBe("tok_demo…9876");
    expect(masked).not.toContain("AAAAAAAAAAAAAAAA");
  });
});

describe("webhook signatures", () => {
  // Same reasoning as the fixtures above: not shaped like a whsec_ secret.
  const SECRET = "signing-key-for-tests-only";
  const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed",
                                data: { object: { id: "cs_1" } } });

  const sign = (payload: string, t: number, secret = SECRET) =>
    `t=${t},v1=` + createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");

  it("accepts a correctly signed payload", () => {
    const now = new Date();
    const t = Math.floor(now.getTime() / 1000);
    const r = verifyStripeSignature(body, sign(body, t), SECRET, 300, now);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.event.id).toBe("evt_1");
  });

  it("rejects a signature made with the wrong secret", () => {
    const now = new Date();
    const t = Math.floor(now.getTime() / 1000);
    const r = verifyStripeSignature(body, sign(body, t, "a-different-signing-key"), SECRET, 300, now);
    expect(r.ok).toBe(false);
  });

  it("rejects a body that changed after signing", () => {
    const now = new Date();
    const t = Math.floor(now.getTime() / 1000);
    const header = sign(body, t);
    const tampered = body.replace("cs_1", "cs_2");
    expect(verifyStripeSignature(tampered, header, SECRET, 300, now).ok).toBe(false);
  });

  it("rejects a replayed signature once it is stale", () => {
    const signedAt = new Date("2026-01-01T00:00:00Z");
    const t = Math.floor(signedAt.getTime() / 1000);
    const header = sign(body, t);
    // valid at the time
    expect(verifyStripeSignature(body, header, SECRET, 300, signedAt).ok).toBe(true);
    // replayed an hour later
    const later = new Date(signedAt.getTime() + 60 * 60 * 1000);
    const r = verifyStripeSignature(body, header, SECRET, 300, later);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/tolerance/i);
  });

  it("rejects missing or malformed headers, and a missing secret", () => {
    const now = new Date();
    expect(verifyStripeSignature(body, null, SECRET, 300, now).ok).toBe(false);
    expect(verifyStripeSignature(body, "garbage", SECRET, 300, now).ok).toBe(false);
    expect(verifyStripeSignature(body, "t=1,v1=", SECRET, 300, now).ok).toBe(false);
    const t = Math.floor(now.getTime() / 1000);
    expect(verifyStripeSignature(body, sign(body, t), "", 300, now).ok).toBe(false);
  });
});

describe("held stock", () => {
  it("returns inventory when an order expires, and only once", async () => {
    const { orderId, productId } = await makeHeldOrder(
      { stockLeft: 5, held: 3, expiresMinutes: -1 });

    expect(await sweepExpiredOrders()).toBeGreaterThanOrEqual(1);
    expect(await stockOf(productId)).toBe(8);      // 5 + 3 returned
    expect(await statusOf(orderId)).toBe("expired");

    // A second sweep must not credit the stock again.
    await sweepExpiredOrders();
    expect(await stockOf(productId)).toBe(8);
  });

  it("leaves orders that have not expired alone", async () => {
    const { orderId, productId } = await makeHeldOrder(
      { stockLeft: 5, held: 2, expiresMinutes: 30 });
    await sweepExpiredOrders();
    expect(await stockOf(productId)).toBe(5);
    expect(await statusOf(orderId)).toBe("awaiting_payment");
  });

  it("never touches an order that was already paid", async () => {
    const { orderId, productId } = await makeHeldOrder(
      { stockLeft: 1, held: 4, expiresMinutes: -5 });
    expect(await markOrderPaid(orderId, "pi_test")).toBe(true);

    await sweepExpiredOrders();
    expect(await stockOf(productId)).toBe(1);      // not restocked
    expect(await statusOf(orderId)).toBe("paid");
  });

  it("restocks immediately on an explicit failure", async () => {
    const { orderId, productId } = await makeHeldOrder(
      { stockLeft: 2, held: 2, expiresMinutes: 30 });
    expect(await markOrderPaymentFailed(orderId)).toBe(true);
    expect(await stockOf(productId)).toBe(4);
    expect(await statusOf(orderId)).toBe("failed");
  });
});

describe("paying an order", () => {
  it("is idempotent, so a redelivered webhook changes nothing", async () => {
    const { orderId } = await makeHeldOrder({ stockLeft: 3, held: 1, expiresMinutes: 30 });
    expect(await markOrderPaid(orderId, "pi_1")).toBe(true);
    expect(await markOrderPaid(orderId, "pi_1")).toBe(false);
    const rows = await query<{ status: string; payment_status: string }>(
      `SELECT status, payment_status FROM orders WHERE id = $1`, [orderId]);
    expect(rows[0].payment_status).toBe("paid");
    expect(rows[0].status).toBe("processing");
  });

  it("finds the order a Stripe session belongs to", async () => {
    const ref = `cs_${TAG}_${Math.random().toString(36).slice(2, 8)}`;
    const { orderId } = await makeHeldOrder(
      { stockLeft: 3, held: 1, expiresMinutes: 30, ref });
    expect(await findOrderByPaymentRef(ref)).toBe(orderId);
    expect(await findOrderByPaymentRef("cs_does_not_exist")).toBeNull();
  });
});

describe("webhook replay protection", () => {
  it("accepts an event id once and refuses it thereafter", async () => {
    const id = `${TAG}-evt-${Math.random().toString(36).slice(2, 8)}`;
    expect(await recordPaymentEvent(id, "checkout.session.completed", null)).toBe(true);
    expect(await recordPaymentEvent(id, "checkout.session.completed", null)).toBe(false);
  });
});
