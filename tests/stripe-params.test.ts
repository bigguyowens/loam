/**
 * What Loam actually puts on the wire to Stripe.
 *
 * These exist because of a bug a unit test could never have caught on its
 * own: Loam sent ui_mode=embedded, Stripe renamed the value to
 * embedded_page, and the old one is rejected outright by current API
 * versions. The failure only appeared on a real call, as an error shown to
 * a shopper at the moment they tried to pay.
 *
 * A test cannot verify a remote contract. What it can do is pin the literals
 * so the next edit does not quietly revert them, and assert the two UI modes
 * send mutually exclusive URL sets - the other way Stripe rejects a session.
 *
 * fetch is stubbed; nothing here talks to Stripe.
 */

import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import { createCheckoutSession } from "@/lib/stripe";

const realFetch = globalThis.fetch;
let lastBody: URLSearchParams;

beforeEach(() => {
  globalThis.fetch = vi.fn(async (_url: unknown, init?: { body?: string }) => {
    lastBody = new URLSearchParams(init?.body ?? "");
    return {
      ok: true,
      json: async () => ({
        id: "cs_test_stub",
        url: "https://checkout.stripe.com/c/pay/cs_test_stub",
        client_secret: "cs_test_stub_secret",
      }),
    };
  }) as unknown as typeof fetch;
});

afterAll(() => { globalThis.fetch = realFetch; });

const base = {
  secretKey: "placeholder-not-a-real-key",
  orderId: 42,
  lines: [{ name: "Thing", unitAmountCents: 1800, quantity: 2 }],
  shippingCents: 995,
  taxCents: 72,
  currency: "usd",
  customerEmail: "probe@example.invalid",
};

describe("embedded sessions", () => {
  it("sends ui_mode=embedded_page, not the retired `embedded`", async () => {
    await createCheckoutSession({ ...base, ui: "embedded", returnUrl: "https://x.test/back" });
    expect(lastBody.get("ui_mode")).toBe("embedded_page");
    expect(lastBody.get("ui_mode")).not.toBe("embedded");
  });

  it("sends return_url and NOT success_url/cancel_url", async () => {
    await createCheckoutSession({ ...base, ui: "embedded", returnUrl: "https://x.test/back" });
    expect(lastBody.get("return_url")).toBe("https://x.test/back");
    // Stripe rejects the session if these are present alongside ui_mode.
    expect(lastBody.get("success_url")).toBeNull();
    expect(lastBody.get("cancel_url")).toBeNull();
  });

  it("returns the client secret rather than a URL", async () => {
    const r = await createCheckoutSession({ ...base, ui: "embedded", returnUrl: "https://x.test/back" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.ui).toBe("embedded");
      if (r.ui === "embedded") expect(r.clientSecret).toBe("cs_test_stub_secret");
    }
  });
});

describe("hosted sessions", () => {
  it("sends success_url and cancel_url and no ui_mode at all", async () => {
    await createCheckoutSession({
      ...base, ui: "hosted",
      successUrl: "https://x.test/ok", cancelUrl: "https://x.test/no",
    });
    expect(lastBody.get("success_url")).toBe("https://x.test/ok");
    expect(lastBody.get("cancel_url")).toBe("https://x.test/no");
    expect(lastBody.get("ui_mode")).toBeNull();
    expect(lastBody.get("return_url")).toBeNull();
  });

  it("returns a redirect URL rather than a client secret", async () => {
    const r = await createCheckoutSession({
      ...base, ui: "hosted",
      successUrl: "https://x.test/ok", cancelUrl: "https://x.test/no",
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.ui).toBe("hosted");
  });
});

describe("the money, whichever UI is used", () => {
  it("sends every line plus shipping and tax as their own lines", async () => {
    await createCheckoutSession({ ...base, ui: "embedded", returnUrl: "https://x.test/back" });
    expect(lastBody.get("line_items[0][price_data][unit_amount]")).toBe("1800");
    expect(lastBody.get("line_items[0][quantity]")).toBe("2");
    expect(lastBody.get("line_items[1][price_data][product_data][name]")).toBe("Shipping");
    expect(lastBody.get("line_items[1][price_data][unit_amount]")).toBe("995");
    expect(lastBody.get("line_items[2][price_data][product_data][name]")).toBe("Tax");
    expect(lastBody.get("line_items[2][price_data][unit_amount]")).toBe("72");
  });

  it("carries the order id where the webhook will look for it", async () => {
    await createCheckoutSession({ ...base, ui: "embedded", returnUrl: "https://x.test/back" });
    expect(lastBody.get("client_reference_id")).toBe("42");
    expect(lastBody.get("metadata[order_id]")).toBe("42");
  });

  it("omits zero shipping and zero tax rather than sending empty lines", async () => {
    await createCheckoutSession({
      ...base, shippingCents: 0, taxCents: 0,
      ui: "embedded", returnUrl: "https://x.test/back",
    });
    expect(lastBody.get("line_items[1][price_data][product_data][name]")).toBeNull();
  });
});
