/**
 * The gate that decides whether a purchase succeeded.
 *
 * Checkout will not navigate to a confirmation unless this returns paid,
 * so every wrong answer here is visible to a customer: a false positive
 * confirms an order nobody paid for, a false negative rejects a payment
 * that actually went through and may already have taken their money.
 *
 * Stripe is stubbed at fetch. The database is real.
 */

import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from "vitest";
import { query } from "@/lib/db";
import { encryptSecret } from "@/lib/secrets";

vi.mock("@/lib/order-email", () => ({
  sendPaidConfirmation: vi.fn(async () => undefined),
}));

import { settleOrderPayment } from "@/app/actions/settle-payment";

const realFetch = globalThis.fetch;
const ORIGINAL_DEMO = process.env.DEMO_MODE;

/** Make Stripe answer with a given intent status, or fail outright. */
function stripeSays(body: Record<string, unknown> | null, ok = true) {
  globalThis.fetch = vi.fn(async () => {
    if (!body) throw new Error("network down");
    return { ok, json: async () => body };
  }) as unknown as typeof fetch;
}

async function makeOrder(
  paymentStatus: string, ref: string | null, provider: string | null = "stripe",
): Promise<number> {
  const rows = await query<{ id: number }>(
    `INSERT INTO orders (status, total, items, shipping,
                         payment_status, payment_provider, payment_intent, payment_ref)
     VALUES ('pending', 25.00, '[]'::jsonb,
             '{"email":"probe@example.invalid","firstName":"P"}'::jsonb,
             $1, $2, $3, $3)
     RETURNING id`, [paymentStatus, provider, ref]);
  return rows[0].id;
}

const statusOf = async (id: number) =>
  (await query<{ payment_status: string }>(
    `SELECT payment_status FROM orders WHERE id = $1`, [id]))[0]?.payment_status;

beforeEach(async () => {
  process.env.JWT_SECRET ??= "test-secret-not-a-real-one";
  process.env.DEMO_MODE = "false";
  await query(
    `UPDATE payment_settings SET provider='stripe', mode='test', secret_key_encrypted=$1
      WHERE id = 1`, [encryptSecret("placeholder-not-a-real-key")]);
});

afterEach(async () => {
  globalThis.fetch = realFetch;
  await query(`DELETE FROM orders`);
  await query(
    `UPDATE payment_settings SET provider='none', secret_key_encrypted=NULL WHERE id = 1`);
});

afterAll(() => {
  globalThis.fetch = realFetch;
  if (ORIGINAL_DEMO === undefined) delete process.env.DEMO_MODE;
  else process.env.DEMO_MODE = ORIGINAL_DEMO;
});

describe("a payment Stripe confirms", () => {
  it("is paid, and the order is marked so", async () => {
    const id = await makeOrder("awaiting_payment", "pi_ok");
    stripeSays({ id: "pi_ok", status: "succeeded" });

    const r = await settleOrderPayment(id);
    expect(r.paid).toBe(true);
    expect(await statusOf(id)).toBe("paid");
  });

  it("does not need Stripe again once already paid", async () => {
    const id = await makeOrder("paid", "pi_done");
    stripeSays(null);           // any call would throw

    const r = await settleOrderPayment(id);
    expect(r.paid).toBe(true);  // answered from the database
  });
});

describe("a payment Stripe rejects", () => {
  it("is not paid, and the order is failed so stock goes back", async () => {
    const id = await makeOrder("awaiting_payment", "pi_dead");
    stripeSays({ id: "pi_dead", status: "canceled" });

    const r = await settleOrderPayment(id);
    expect(r.paid).toBe(false);
    if (!r.paid) expect(r.failed).toBe(true);
    expect(await statusOf(id)).not.toBe("paid");
  });

  it("treats a card that needs re-entering as a failure", async () => {
    const id = await makeOrder("awaiting_payment", "pi_declined");
    stripeSays({ id: "pi_declined", status: "requires_payment_method" });

    const r = await settleOrderPayment(id);
    expect(r.paid).toBe(false);
    if (!r.paid) expect(r.failed).toBe(true);
  });

  it("tells the shopper they were not charged", async () => {
    const id = await makeOrder("awaiting_payment", "pi_dead2");
    stripeSays({ id: "pi_dead2", status: "canceled" });

    const r = await settleOrderPayment(id);
    if (!r.paid) expect(r.error).toMatch(/not been charged/i);
  });
});

describe("a payment still in flight", () => {
  it("is not paid, but the order is NOT failed", async () => {
    // Failing it here would release stock that is about to be needed.
    const id = await makeOrder("awaiting_payment", "pi_slow");
    stripeSays({ id: "pi_slow", status: "processing" });

    const r = await settleOrderPayment(id);
    expect(r.paid).toBe(false);
    if (!r.paid) expect(r.failed).toBe(false);
    expect(await statusOf(id)).toBe("awaiting_payment");
  });
});

describe("when Stripe cannot be reached", () => {
  it("refuses to guess in either direction", async () => {
    const id = await makeOrder("awaiting_payment", "pi_unknown");
    stripeSays(null);

    const r = await settleOrderPayment(id);
    // Not paid: we will not confirm an order we cannot verify.
    expect(r.paid).toBe(false);
    // Not failed either: the money may well have been taken.
    if (!r.paid) expect(r.failed).toBe(false);
    expect(await statusOf(id)).toBe("awaiting_payment");
  });
});

describe("a store that takes no card payments", () => {
  it("treats a captured order as complete", async () => {
    const id = await makeOrder("unpaid", null, "none");
    stripeSays(null);

    const r = await settleOrderPayment(id);
    expect(r.paid).toBe(true);
  });
});

describe("checkout sessions as well as intents", () => {
  it("reads payment_status from a cs_ reference", async () => {
    const id = await makeOrder("awaiting_payment", "cs_test_session");
    stripeSays({ payment_status: "paid", payment_intent: "pi_behind_session" });

    const r = await settleOrderPayment(id);
    expect(r.paid).toBe(true);

    const [row] = await query<{ payment_intent: string | null }>(
      `SELECT payment_intent FROM orders WHERE id = $1`, [id]);
    expect(row.payment_intent).toBe("pi_behind_session");
  });

  it("does not confirm an unpaid session", async () => {
    const id = await makeOrder("awaiting_payment", "cs_test_unpaid");
    stripeSays({ payment_status: "unpaid", payment_intent: null });

    const r = await settleOrderPayment(id);
    expect(r.paid).toBe(false);
  });
});
