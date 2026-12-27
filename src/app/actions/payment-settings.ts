'use server';

import { query } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { encryptSecret } from "@/lib/secrets";
import { getPaymentConfigPublic, type PaymentConfigPublic } from "@/lib/payments";
import { revalidatePath } from "next/cache";

export type { PaymentConfigPublic };

export async function loadPaymentSettings(): Promise<PaymentConfigPublic | null> {
  const session = await getSession();
  if (!session || session.role !== "admin") return null;
  return getPaymentConfigPublic();
}

export type SavePaymentInput = {
  provider: "none" | "stripe";
  mode: "test" | "live";
  checkoutUi: "redirect" | "embedded";
  publishableKey: string;
  /** Blank means "leave the stored one alone", not "clear it". */
  secretKey: string;
  webhookSecret: string;
  /** Explicit opt-in to wiping a stored secret. */
  clearSecretKey?: boolean;
  clearWebhookSecret?: boolean;
};

export async function savePaymentSettings(
  input: SavePaymentInput,
): Promise<{ ok: boolean; error?: string }> {
  const session = await getSession();
  if (!session || session.role !== "admin") return { ok: false, error: "Unauthorized" };

  // Blank fields must not silently delete working credentials - the admin
  // form never renders the stored secret back, so "empty" is the normal
  // state of those inputs on every page load.
  const sets: string[] = [
    "provider = $1", "mode = $2", "checkout_ui = $3", "publishable_key = $4",
    "updated_at = NOW()",
  ];
  const params: unknown[] = [
    input.provider === "stripe" ? "stripe" : "none",
    input.mode === "live" ? "live" : "test",
    input.checkoutUi === "embedded" ? "embedded" : "redirect",
    input.publishableKey.trim() || null,
  ];

  const secret = input.secretKey.trim();
  if (input.clearSecretKey) {
    sets.push(`secret_key_encrypted = NULL`);
  } else if (secret) {
    if (!/^(sk|rk)_(test|live)_/.test(secret)) {
      return { ok: false, error: "That does not look like a Stripe secret key (expected sk_test_…, sk_live_… or a restricted rk_ key)." };
    }
    params.push(encryptSecret(secret));
    sets.push(`secret_key_encrypted = $${params.length}`);
  }

  const hook = input.webhookSecret.trim();
  if (input.clearWebhookSecret) {
    sets.push(`webhook_secret_encrypted = NULL`);
  } else if (hook) {
    if (!hook.startsWith("whsec_")) {
      return { ok: false, error: "A Stripe webhook signing secret starts with whsec_." };
    }
    params.push(encryptSecret(hook));
    sets.push(`webhook_secret_encrypted = $${params.length}`);
  }

  try {
    await query(`UPDATE payment_settings SET ${sets.join(", ")} WHERE id = 1`, params);
    revalidatePath("/admin/payments");
    return { ok: true };
  } catch (e) {
    const msg = (e as { message?: string })?.message ?? "Could not save payment settings.";
    if (/payment_settings/.test(msg) && /does not exist/.test(msg)) {
      return { ok: false, error: "The payment_settings table is missing. Run `npm run setup` once to apply db/ensure.sql." };
    }
    return { ok: false, error: msg };
  }
}
