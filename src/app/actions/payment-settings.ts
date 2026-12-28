'use server';

import { query } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { encryptSecret } from "@/lib/secrets";
import {
  getPaymentConfigPublic, isLiveKey,
  type PaymentConfigPublic, type CheckoutUi,
} from "@/lib/payments";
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
  checkoutUi: CheckoutUi;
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

  // Demo mode refuses live credentials at the door. getPaymentConfig would
  // discard such a key anyway, so storing it would only leave a live secret
  // sitting encrypted in a demo database for no benefit. Refuse instead, and
  // say which switch to flip.
  const demo = process.env.DEMO_MODE === "true";
  if (demo && isLiveKey(input.secretKey.trim())) {
    return { ok: false, error:
      "This store runs in demo mode, so live keys are refused. Use a test key (sk_test_…), "
      + "or unset DEMO_MODE if this is a real store." };
  }
  if (demo && input.mode === "live") {
    return { ok: false, error:
      "Live mode is not available while DEMO_MODE is on." };
  }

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
    // Whitelist rather than a two-way ternary: the old version collapsed
    // anything that was not "embedded" to "redirect", which would have
    // silently discarded single_page on every save.
    (["redirect", "embedded", "single_page"] as const).includes(input.checkoutUi)
      ? input.checkoutUi : "redirect",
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
