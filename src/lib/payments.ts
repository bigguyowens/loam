/**
 * Where payment credentials come from, and in what order.
 *
 * Environment first, database second. A deployment that sets
 * STRIPE_SECRET_KEY never has a live key in Postgres at all, which is the
 * right answer for anyone running this seriously. A self-hoster who would
 * rather not edit a file on the server can paste keys into the admin and
 * they are encrypted at rest instead.
 *
 * With neither configured, `provider` is "none" and Loam behaves exactly as
 * it did before payments existed: the order is captured, stock is reserved,
 * no money is collected. That is a legitimate way to run a store - invoice
 * on account, pay on collection - and it is also what the public demo does.
 */

import { query } from "@/lib/db";
import { decryptSecret, maskSecret } from "@/lib/secrets";

/**
 * How the card step is presented. Three genuinely different shapes, not
 * three skins of one thing:
 *
 *   single_page  Stripe's Payment Element sits in Loam's own checkout form.
 *                One page, one button. Runs on a Payment Intent.
 *   embedded     Stripe's full checkout UI, inline, on a second screen after
 *                the order exists. Runs on a Checkout Session.
 *   redirect     Stripe's own hosted page, off-site. Checkout Session too.
 *
 * In all three the card fields are an iframe served by Stripe; the
 * difference is where the shopper is standing, not who holds the card data.
 */
export type CheckoutUi = "redirect" | "embedded" | "single_page";
export type PaymentMode = "test" | "live";

/** Both inline layouts need a publishable key to run Stripe.js. */
export const uiNeedsPublishableKey = (ui: CheckoutUi): boolean =>
  ui === "embedded" || ui === "single_page";

function coerceUi(value: string | null | undefined): CheckoutUi {
  return value === "embedded" || value === "single_page" ? value : "redirect";
}

/**
 * Demo mode - the same DEMO_MODE flag that renders the demo bar.
 *
 * Read per call rather than captured at module load, so a test can flip it.
 */
const inDemoMode = () => process.env.DEMO_MODE === "true";

/**
 * True for a Stripe key that can move real money.
 *
 * Restricted keys (rk_live_) count. They are scoped, not harmless, and a
 * scoped key with charge permission charges real cards exactly like sk_live_.
 */
export const isLiveKey = (key: string | null | undefined): boolean =>
  !!key && /^(sk|rk)_live_/.test(key);

/**
 * Whether a key must be refused outright rather than merely warned about.
 *
 * Exported as a plain function so it can be tested without a database.
 */
export const liveKeyRefused = (key: string | null | undefined, demo: boolean): boolean =>
  demo && isLiveKey(key);

/** Server-side view. Contains live secrets; never return this to a browser. */
export type PaymentConfig = {
  provider: "none" | "stripe";
  mode: PaymentMode;
  checkoutUi: CheckoutUi;
  publishableKey: string | null;
  secretKey: string | null;
  webhookSecret: string | null;
  /** DEMO_MODE is on: live keys are refused, not merely flagged. */
  demoMode: boolean;
  /** A live key was present and has been discarded because of demo mode. */
  liveKeyRefused: boolean;
  /** Where each value came from, so the admin page can explain itself. */
  source: { secretKey: "env" | "database" | "unset";
            webhookSecret: "env" | "database" | "unset" };
};

/** Safe to render in the admin. No secret values, only fingerprints. */
export type PaymentConfigPublic = {
  provider: "none" | "stripe";
  mode: PaymentMode;
  checkoutUi: CheckoutUi;
  publishableKey: string | null;
  secretKeyMasked: string | null;
  webhookSecretSet: boolean;
  demoMode: boolean;
  liveKeyRefused: boolean;
  source: PaymentConfig["source"];
  /** True when a stored secret exists but will not decrypt - JWT_SECRET changed. */
  storedSecretUnreadable: boolean;
  ready: boolean;
  /** Why it is not ready, in words an operator can act on. */
  blockers: string[];
};

type Row = {
  provider: string; mode: string; checkout_ui: string;
  publishable_key: string | null;
  secret_key_encrypted: string | null;
  webhook_secret_encrypted: string | null;
};

async function readRow(): Promise<Row | null> {
  try {
    const rows = await query<Row>(
      `SELECT provider, mode, checkout_ui, publishable_key,
              secret_key_encrypted, webhook_secret_encrypted
         FROM payment_settings WHERE id = 1 LIMIT 1`);
    return rows[0] ?? null;
  } catch {
    // Table absent on a store that has not re-run setup. Not an error:
    // it simply means no payments are configured.
    return null;
  }
}

export async function getPaymentConfig(): Promise<PaymentConfig> {
  const row = await readRow();

  const envSecret  = process.env.STRIPE_SECRET_KEY || null;
  const envHook    = process.env.STRIPE_WEBHOOK_SECRET || null;
  const envPublic  = process.env.STRIPE_PUBLISHABLE_KEY || null;

  const dbSecret = decryptSecret(row?.secret_key_encrypted);
  const dbHook   = decryptSecret(row?.webhook_secret_encrypted);

  const candidateSecret = envSecret ?? dbSecret;
  const webhookSecret = envHook ?? dbHook;
  const publishableKey = envPublic ?? row?.publishable_key ?? null;

  // ── Demo mode: refuse a live key rather than warn about it ──────────
  //
  // The admin form will not save one, but that is not the only way a key
  // arrives. It can come from the container's environment, a database
  // restore, or a copy of production's settings table. A public demo must
  // never be one environment variable away from charging a real card, so
  // the check lives here, where every caller already reads its keys from.
  //
  // Discarded, not rewritten. Silently swapping a live key for test mode
  // would be worse: the operator would believe payments were configured.
  // This way `provider` is "none", nothing can be charged, and the admin
  // says exactly why.
  const demoMode = inDemoMode();
  const refused = liveKeyRefused(candidateSecret, demoMode);
  const secretKey = refused ? null : candidateSecret;

  // A provider is only "on" once there is actually a key to use. Someone
  // can flip the dropdown to Stripe and save before pasting a key; that
  // must not take the storefront's checkout down.
  const provider: "none" | "stripe" =
    row?.provider === "stripe" && secretKey ? "stripe" : "none";

  return {
    provider,
    // Demo mode is test mode by definition: a live key never survives above,
    // so reporting "live" here could only ever mislead.
    mode: (!demoMode && row?.mode === "live" ? "live" : "test"),
    checkoutUi: coerceUi(row?.checkout_ui),
    publishableKey,
    secretKey,
    webhookSecret,
    demoMode,
    liveKeyRefused: refused,
    source: {
      secretKey:     refused ? "unset" : envSecret ? "env" : dbSecret ? "database" : "unset",
      webhookSecret: envHook ? "env" : dbHook ? "database" : "unset",
    },
  };
}

export async function getPaymentConfigPublic(): Promise<PaymentConfigPublic> {
  const row = await readRow();
  const cfg = await getPaymentConfig();

  // A stored value that will not decrypt almost always means JWT_SECRET was
  // rotated. Worth saying out loud, because the symptom otherwise is
  // "payments silently stopped".
  const storedSecretUnreadable =
    !!row?.secret_key_encrypted && decryptSecret(row.secret_key_encrypted) === null;

  const blockers: string[] = [];

  // Ahead of everything else: a refused live key is the reason nothing else
  // matters, and the operator needs to read that first.
  if (cfg.liveKeyRefused) blockers.push(
    "A LIVE key was found and has been ignored because this store is running in demo mode "
    + "(DEMO_MODE=true). Nothing can be charged. Use a test key, or unset DEMO_MODE on a real store.");

  if (row?.provider === "stripe") {
    if (!cfg.secretKey && !cfg.liveKeyRefused) blockers.push("No secret key. Paste one below or set STRIPE_SECRET_KEY.");
    if (!cfg.webhookSecret) blockers.push(
      "No webhook signing secret. Without it Loam cannot confirm a payment, and orders will sit unpaid.");
    if (!cfg.publishableKey && uiNeedsPublishableKey(cfg.checkoutUi)) blockers.push(
      "This checkout layout runs Stripe.js in the browser, which needs a publishable key. "
      + "Without one Loam falls back to redirecting to Stripe.");
    if (storedSecretUnreadable) blockers.push(
      "A stored key exists but cannot be decrypted. JWT_SECRET has changed since it was saved; paste the key again.");
    if (cfg.mode === "live" && cfg.secretKey?.startsWith("sk_test_")) blockers.push(
      "Mode is set to live but the key is a test key.");
    if (cfg.mode === "test" && cfg.secretKey?.startsWith("sk_live_")) blockers.push(
      "Mode is set to test but the key is a LIVE key. Real cards will be charged.");
  }

  return {
    provider: (row?.provider === "stripe" ? "stripe" : "none"),
    mode: cfg.mode,
    checkoutUi: cfg.checkoutUi,
    publishableKey: cfg.publishableKey,
    secretKeyMasked: maskSecret(cfg.secretKey),
    webhookSecretSet: !!cfg.webhookSecret,
    demoMode: cfg.demoMode,
    liveKeyRefused: cfg.liveKeyRefused,
    source: cfg.source,
    storedSecretUnreadable,
    ready: cfg.provider === "stripe" && blockers.length === 0,
    blockers,
  };
}
