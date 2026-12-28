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
  customerEmail?: string | null;
} & (
  /**
   * The two checkout UIs take different URLs, and Stripe rejects the session
   * outright if you send the wrong pair. Splitting the argument type means
   * the wrong combination will not compile, so that mistake cannot reach the
   * API and come back as a 400 at the moment a shopper is trying to pay.
   */
  | { ui: "hosted";   successUrl: string; cancelUrl: string }
  | { ui: "embedded"; returnUrl: string }
);

export type CreateSessionResult =
  /** Hosted: send the shopper to `url`. */
  | { ok: true; ui: "hosted";   id: string; url: string; expiresAt: Date }
  /** Embedded: hand `clientSecret` to Stripe.js in the browser. */
  | { ok: true; ui: "embedded"; id: string; clientSecret: string; expiresAt: Date }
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
    expires_at: expires,
    client_reference_id: String(a.orderId),
    "metadata[order_id]": String(a.orderId),
    customer_email: a.customerEmail || undefined,
  };

  if (a.ui === "embedded") {
    // Embedded takes a single return_url and refuses success_url/cancel_url.
    //
    // It is a weaker signal than hosted's success_url. A declined card keeps
    // the shopper in the embedded form to retry rather than redirecting, and
    // abandoning means closing the tab, so in practice reaching return_url
    // means the session completed. But asynchronous methods can land there
    // still `processing`, so nothing downstream should treat arrival as
    // proof of payment - the webhook remains the only source of truth.
    // "embedded_page", not "embedded". Stripe renamed the value and newer
    // API versions reject the old one outright:
    //   "The ui_mode value `embedded` is no longer supported."
    // Nothing in a unit test can catch this - it is a contract with a remote
    // API - so tests/stripe-params.test.ts pins the literal to stop it
    // drifting back, and the real check is a live call.
    params.ui_mode = "embedded_page";
    params.return_url = a.returnUrl;
  } else {
    params.success_url = a.successUrl;
    params.cancel_url = a.cancelUrl;
  }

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
      id?: string; url?: string; client_secret?: string; error?: { message?: string } };

    if (!res.ok || !json.id) {
      return { ok: false, error: json.error?.message ?? `Stripe returned ${res.status}` };
    }

    const expiresAt = new Date(expires * 1000);

    if (a.ui === "embedded") {
      if (!json.client_secret) {
        return { ok: false, error: "Stripe created the session but returned no client secret" };
      }
      return { ok: true, ui: "embedded", id: json.id, clientSecret: json.client_secret, expiresAt };
    }

    if (!json.url) {
      return { ok: false, error: "Stripe created the session but returned no checkout URL" };
    }
    return { ok: true, ui: "hosted", id: json.id, url: json.url, expiresAt };
  } catch (e) {
    return { ok: false, error: (e as Error)?.message ?? "Could not reach Stripe" };
  }
}

/* ── Payment Intents, for the single-page card form ─────────────────────
 *
 * A Checkout Session draws an entire checkout UI, which is why it needs the
 * line items up front and why it lands the shopper on a second screen. The
 * single-page layout instead mounts Stripe's Payment Element - just the card
 * fields - directly in Loam's own form, and that runs on a Payment Intent.
 *
 * Deferred creation: the browser mounts Elements knowing only the amount to
 * display, and the Intent is not created until the form is submitted. That
 * keeps the authoritative amount server-side. The browser never tells Stripe
 * what to charge; it only renders fields and then confirms whatever the
 * server created.
 */

export type CreateIntentArgs = {
  secretKey: string;
  orderId: number;
  amountCents: number;
  currency: string;
  customerEmail?: string | null;
};

export type CreateIntentResult =
  | { ok: true; id: string; clientSecret: string }
  | { ok: false; error: string };

export async function createPaymentIntent(a: CreateIntentArgs): Promise<CreateIntentResult> {
  try {
    const res = await fetch(`${API}/payment_intents`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${a.secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        // Same reasoning as the session: a retried POST must not create a
        // second Intent and bill the shopper twice.
        "Idempotency-Key": `loam-intent-${a.orderId}`,
      },
      body: form({
        amount: a.amountCents,
        currency: a.currency.toLowerCase(),
        // Lets Stripe offer whatever the account has enabled - cards, wallets,
        // Link - without Loam hardcoding a list that goes stale.
        "automatic_payment_methods[enabled]": "true",
        // Where the webhook looks for the order. The Intent carries no
        // client_reference_id field, so metadata is the only channel.
        "metadata[order_id]": String(a.orderId),
        receipt_email: a.customerEmail || undefined,
      }),
    });

    const json = await res.json() as {
      id?: string; client_secret?: string; error?: { message?: string } };

    if (!res.ok || !json.id || !json.client_secret) {
      return { ok: false, error: json.error?.message ?? `Stripe returned ${res.status}` };
    }
    return { ok: true, id: json.id, clientSecret: json.client_secret };
  } catch (e) {
    return { ok: false, error: (e as Error)?.message ?? "Could not reach Stripe" };
  }
}

/**
 * Ask Stripe what actually happened, rather than waiting to be told.
 *
 * The webhook is the backstop: it arrives even if the shopper closes the
 * tab, and it is signed. But it is a push, and a push can be late or - as
 * this project found the hard way - never subscribed to at all. At the one
 * moment that matters, the instant before Loam decides whether a purchase
 * succeeded, it can simply pull the answer from the source.
 *
 * Both paths converge on the same markOrderPaid, which is idempotent, so a
 * webhook arriving afterwards changes nothing.
 */
export type ProviderOutcome =
  | { ok: true; paid: boolean; status: string; intentId: string | null }
  | { ok: false; error: string };

export async function retrievePaymentIntent(
  secretKey: string, intentId: string,
): Promise<ProviderOutcome> {
  try {
    const res = await fetch(`${API}/payment_intents/${intentId}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const j = await res.json() as { id?: string; status?: string; error?: { message?: string } };
    if (!res.ok || !j.status) {
      return { ok: false, error: j.error?.message ?? `Stripe returned ${res.status}` };
    }
    return { ok: true, paid: j.status === "succeeded", status: j.status, intentId: j.id ?? intentId };
  } catch (e) {
    return { ok: false, error: (e as Error)?.message ?? "Could not reach Stripe" };
  }
}

export async function retrieveCheckoutSession(
  secretKey: string, sessionId: string,
): Promise<ProviderOutcome> {
  try {
    const res = await fetch(`${API}/checkout/sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const j = await res.json() as {
      payment_status?: string; status?: string;
      payment_intent?: string | null; error?: { message?: string } };
    if (!res.ok || !j.payment_status) {
      return { ok: false, error: j.error?.message ?? `Stripe returned ${res.status}` };
    }
    return {
      ok: true,
      paid: j.payment_status === "paid",
      status: j.payment_status,
      intentId: typeof j.payment_intent === "string" ? j.payment_intent : null,
    };
  } catch (e) {
    return { ok: false, error: (e as Error)?.message ?? "Could not reach Stripe" };
  }
}

/** Releases an Intent whose order was abandoned, so it cannot be confirmed later. */
export async function cancelPaymentIntent(secretKey: string, intentId: string): Promise<void> {
  try {
    await fetch(`${API}/payment_intents/${intentId}/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secretKey}` },
    });
  } catch {
    // An uncancelled Intent expires on Stripe's side; the order is already
    // released locally, so this is tidy-up rather than correctness.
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
