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

export type CheckoutUi = "redirect" | "embedded";
export type PaymentMode = "test" | "live";

/** Server-side view. Contains live secrets; never return this to a browser. */
export type PaymentConfig = {
  provider: "none" | "stripe";
  mode: PaymentMode;
  checkoutUi: CheckoutUi;
  publishableKey: string | null;
  secretKey: string | null;
  webhookSecret: string | null;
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

  const secretKey    = envSecret ?? dbSecret;
  const webhookSecret = envHook ?? dbHook;
  const publishableKey = envPublic ?? row?.publishable_key ?? null;

  // A provider is only "on" once there is actually a key to use. Someone
  // can flip the dropdown to Stripe and save before pasting a key; that
  // must not take the storefront's checkout down.
  const provider: "none" | "stripe" =
    row?.provider === "stripe" && secretKey ? "stripe" : "none";

  return {
    provider,
    mode: (row?.mode === "live" ? "live" : "test"),
    checkoutUi: (row?.checkout_ui === "embedded" ? "embedded" : "redirect"),
    publishableKey,
    secretKey,
    webhookSecret,
    source: {
      secretKey:     envSecret ? "env" : dbSecret ? "database" : "unset",
      webhookSecret: envHook   ? "env" : dbHook   ? "database" : "unset",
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
  if (row?.provider === "stripe") {
    if (!cfg.secretKey) blockers.push("No secret key. Paste one below or set STRIPE_SECRET_KEY.");
    if (!cfg.webhookSecret) blockers.push(
      "No webhook signing secret. Without it Loam cannot confirm a payment, and orders will sit unpaid.");
    if (!cfg.publishableKey && cfg.checkoutUi === "embedded") blockers.push(
      "The embedded card form needs a publishable key.");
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
    source: cfg.source,
    storedSecretUnreadable,
    ready: cfg.provider === "stripe" && blockers.length === 0,
    blockers,
  };
}
