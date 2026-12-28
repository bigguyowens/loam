/**
 * The webhook route itself, called the way Stripe calls it.
 *
 * Everything else tests the pieces: signature verification, markOrderPaid,
 * the config. Nothing tested the handler that joins them, which is where
 * the single-page layout is most likely to fail silently - Payment Element
 * confirms a Payment Intent and emits payment_intent.*, nothing resembling
 * the checkout.session.* events the handler was originally written for. Get
 * that wrong and the store takes the money and never records the order.
 *
 * These run the real POST export against a real database with a real
 * signature. Only outbound email is stubbed.
 */

import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from "vitest";
import { createHmac } from "node:crypto";
import { query } from "@/lib/db";
import { encryptSecret } from "@/lib/secrets";

vi.mock("@/lib/email", () => ({
  sendOrderConfirmation: vi.fn(async () => undefined),
}));

import { POST } from "@/app/api/webhooks/stripe/route";

const WHSEC = "signing-key-for-tests-only";
const ORIGINAL_DEMO = process.env.DEMO_MODE;

function signedRequest(body: string, secret = WHSEC) {
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return new Request("https://store.test/api/webhooks/stripe", {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": `t=${t},v1=${sig}` },
    body,
  });
}

const event = (type: string, object: Record<string, unknown>) =>
  JSON.stringify({ id: `evt_${type}_${Date.now()}_${Math.random()}`, type, data: { object } });

async function makeOrder(): Promise<number> {
  const rows = await query<{ id: number }>(
    `INSERT INTO orders (status, total, items, shipping, payment_status, payment_provider)
     VALUES ('pending', 25.00, '[]'::jsonb,
             '{"email":"probe@example.invalid","firstName":"P","lastName":"Q"}'::jsonb,
             'unpaid', 'stripe')
     RETURNING id`);
  return rows[0].id;
}

const statusOf = async (id: number) =>
  (await query<{ payment_status: string }>(
    `SELECT payment_status FROM orders WHERE id = $1`, [id]))[0]?.payment_status;

beforeEach(async () => {
  process.env.JWT_SECRET ??= "test-secret-not-a-real-one";
  // Demo mode off: a test key is fine, and this keeps the guard out of the way.
  process.env.DEMO_MODE = "false";
  await query(
    `UPDATE payment_settings
        SET provider = 'stripe', mode = 'test',
            secret_key_encrypted = $1, webhook_secret_encrypted = $2
      WHERE id = 1`,
    [encryptSecret("placeholder-not-a-real-key"), encryptSecret(WHSEC)]);
});

afterEach(async () => {
  await query(`DELETE FROM payment_events`);
  await query(`DELETE FROM orders`);
  await query(
    `UPDATE payment_settings SET provider='none',
            secret_key_encrypted=NULL, webhook_secret_encrypted=NULL WHERE id = 1`);
});

afterAll(() => {
  if (ORIGINAL_DEMO === undefined) delete process.env.DEMO_MODE;
  else process.env.DEMO_MODE = ORIGINAL_DEMO;
});

describe("single-page layout: payment_intent events", () => {
  it("marks the order paid on payment_intent.succeeded", async () => {
    const id = await makeOrder();
    const res = await POST(signedRequest(event("payment_intent.succeeded", {
      id: "pi_test_1", metadata: { order_id: String(id) },
    })) as never);

    expect(res.status).toBe(200);
    expect(await statusOf(id)).toBe("paid");
  });

  it("records the intent id, which is the object's own id for this event", async () => {
    const id = await makeOrder();
    await POST(signedRequest(event("payment_intent.succeeded", {
      id: "pi_test_2", metadata: { order_id: String(id) },
    })) as never);

    const [row] = await query<{ payment_intent: string | null }>(
      `SELECT payment_intent FROM orders WHERE id = $1`, [id]);
    expect(row.payment_intent).toBe("pi_test_2");
  });

  it("marks the order failed on payment_intent.payment_failed", async () => {
    const id = await makeOrder();
    const res = await POST(signedRequest(event("payment_intent.payment_failed", {
      id: "pi_test_3", metadata: { order_id: String(id) },
    })) as never);

    expect(res.status).toBe(200);
    expect(await statusOf(id)).not.toBe("paid");
  });

  it("does not pay twice when Stripe retries", async () => {
    const id = await makeOrder();
    const body = event("payment_intent.succeeded", {
      id: "pi_test_4", metadata: { order_id: String(id) },
    });
    const first = await POST(signedRequest(body) as never);
    const again = await POST(signedRequest(body) as never);

    expect(first.status).toBe(200);
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ duplicate: true });
  });
});

describe("two-step and redirect layouts: checkout.session events", () => {
  it("still marks the order paid on checkout.session.completed", async () => {
    const id = await makeOrder();
    const res = await POST(signedRequest(event("checkout.session.completed", {
      id: "cs_test_1", payment_intent: "pi_from_session",
      client_reference_id: String(id), metadata: { order_id: String(id) },
    })) as never);

    expect(res.status).toBe(200);
    expect(await statusOf(id)).toBe("paid");
  });

  it("takes the intent from the session's payment_intent field", async () => {
    const id = await makeOrder();
    await POST(signedRequest(event("checkout.session.completed", {
      id: "cs_test_2", payment_intent: "pi_from_session",
      metadata: { order_id: String(id) },
    })) as never);

    const [row] = await query<{ payment_intent: string | null }>(
      `SELECT payment_intent FROM orders WHERE id = $1`, [id]);
    expect(row.payment_intent).toBe("pi_from_session");
  });
});

describe("what it refuses", () => {
  it("rejects a forged signature and changes nothing", async () => {
    const id = await makeOrder();
    const body = event("payment_intent.succeeded", {
      id: "pi_forged", metadata: { order_id: String(id) },
    });
    const res = await POST(signedRequest(body, "a-different-signing-key") as never);

    expect(res.status).toBe(400);
    expect(await statusOf(id)).toBe("unpaid");
  });

  it("ignores an event type it has no use for", async () => {
    const id = await makeOrder();
    const res = await POST(signedRequest(event("invoice.paid", {
      id: "in_test", metadata: { order_id: String(id) },
    })) as never);

    expect(res.status).toBe(200);
    expect(await statusOf(id)).toBe("unpaid");
  });
});
