/**
 * Stripe, over plain HTTPS. No SDK.
 *
 * Loam needs three things from Stripe: create a Checkout Session, verify a
 * webhook signature, and expire a session. The first is one form-encoded
 * POST, the second is an HMAC, the third is another POST. The official
 * library brings a large dependency tree for that, and this project's whole
 * argument is that you can read what it does - raw SQL, no ORM, and now raw
 * HTTP, no SDK.
 *
 * If you would rather use the official library, nothing here stops you:
 * swap this file out, the rest of the integration talks to these four
 * functions.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.stripe.com/v1";

/** Stripe's own minimum for a Checkout Session is 30 minutes. */
export const SESSION_TTL_SECONDS = 30 * 60;

export type StripeLine = { name: string; unitAmountCents: number; quantity: number };

export type CreateSessionArgs = {
  secretKey: string;
  orderId: number;
  lines: StripeLine[];
  /** Added as their own line items so Stripe's total matches Loam's exactly. */
  shippingCents: number;
  taxCents: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string | null;
};

export type CreateSessionResult =
  | { ok: true; id: string; url: string; expiresAt: Date }
  | { ok: false; error: string };

/**
 * Flatten to the bracket notation Stripe's form API expects:
 *   line_items[0][price_data][unit_amount]=1800
 */
function form(params: Record<string, string | number | undefined | null>): string {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    body.append(k, String(v));
  }
  return body.toString();
}

export async function createCheckoutSession(a: CreateSessionArgs): Promise<CreateSessionResult> {
  const expires = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;

  const params: Record<string, string | number | undefined | null> = {
    mode: "payment",
    success_url: a.successUrl,
    cancel_url: a.cancelUrl,
    expires_at: expires,
    client_reference_id: String(a.orderId),
    "metadata[order_id]": String(a.orderId),
    customer_email: a.customerEmail || undefined,
  };

  // Products, then shipping and tax as their own lines. Sending tax as a
  // line item rather than using Stripe Tax is deliberate: Loam has already
  // computed an authoritative total server-side, and the one property that
  // must hold is that Stripe charges exactly that. Letting Stripe calculate
  // separately invites the two to disagree by a cent.
  let i = 0;
  const push = (name: string, cents: number, qty: number) => {
    params[`line_items[${i}][price_data][currency]`] = a.currency.toLowerCase();
    params[`line_items[${i}][price_data][product_data][name]`] = name;
    params[`line_items[${i}][price_data][unit_amount]`] = cents;
    params[`line_items[${i}][quantity]`] = qty;
    i += 1;
  };

  for (const line of a.lines) push(line.name, line.unitAmountCents, line.quantity);
  if (a.shippingCents > 0) push("Shipping", a.shippingCents, 1);
  if (a.taxCents > 0) push("Tax", a.taxCents, 1);

  try {
    const res = await fetch(`${API}/checkout/sessions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${a.secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        // Stripe replays a retried POST instead of creating a second
        // session, so a network hiccup cannot bill anyone twice.
        "Idempotency-Key": `loam-order-${a.orderId}`,
      },
      body: form(params),
    });

    const json = await res.json() as {
      id?: string; url?: string; error?: { message?: string } };

    if (!res.ok || !json.id || !json.url) {
      return { ok: false, error: json.error?.message ?? `Stripe returned ${res.status}` };
    }
    return { ok: true, id: json.id, url: json.url, expiresAt: new Date(expires * 1000) };
  } catch (e) {
    return { ok: false, error: (e as Error)?.message ?? "Could not reach Stripe" };
  }
}

/** Best-effort tidy-up when the sweeper reclaims an abandoned order. */
export async function expireCheckoutSession(secretKey: string, sessionId: string): Promise<void> {
  try {
    await fetch(`${API}/checkout/sessions/${sessionId}/expire`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secretKey}` },
    });
  } catch {
    // Stripe expires it on its own at expires_at anyway.
  }
}

export type VerifyResult =
  | { ok: true; event: StripeEvent }
  | { ok: false; error: string };

export type StripeEvent = {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
};

/**
 * Verify the Stripe-Signature header against the RAW request body.
 *
 * Two things are load-bearing and easy to get wrong:
 *
 *  - The body must be the exact bytes Stripe sent. Parsing JSON and
 *    re-serialising changes whitespace and key order, and the signature
 *    will never match.
 *  - The timestamp must be checked. A valid signature is valid forever
 *    without it, so anyone who captures one webhook could replay it later.
 *
 * Comparison is timing-safe. The margin is small but free.
 */
export function verifyStripeSignature(
  rawBody: string,
  header: string | null,
  webhookSecret: string,
  toleranceSeconds = 300,
  now: Date = new Date(),
): VerifyResult {
  if (!header) return { ok: false, error: "Missing Stripe-Signature header" };
  if (!webhookSecret) return { ok: false, error: "No webhook signing secret configured" };

  let timestamp = "";
  const candidates: string[] = [];
  for (const part of header.split(",")) {
    const [k, v] = part.split("=", 2);
    if (k?.trim() === "t") timestamp = (v ?? "").trim();
    if (k?.trim() === "v1") candidates.push((v ?? "").trim());
  }
  if (!timestamp || !candidates.length) {
    return { ok: false, error: "Malformed Stripe-Signature header" };
  }

  const age = Math.abs(Math.floor(now.getTime() / 1000) - Number(timestamp));
  if (!Number.isFinite(age) || age > toleranceSeconds) {
    return { ok: false, error: `Signature timestamp outside tolerance (${age}s)` };
  }

  const expected = createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");

  const matched = candidates.some(c => {
    const given = Buffer.from(c, "utf8");
    return given.length === expectedBuf.length && timingSafeEqual(given, expectedBuf);
  });
  if (!matched) return { ok: false, error: "Signature mismatch" };

  try {
    const event = JSON.parse(rawBody) as StripeEvent;
    if (!event?.id || !event?.type) return { ok: false, error: "Event missing id or type" };
    return { ok: true, event };
  } catch {
    return { ok: false, error: "Body is not valid JSON" };
  }
}
