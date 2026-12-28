/**
 * Server wrapper for the checkout form.
 *
 * It exists so the page can tell the shopper the truth about payment before
 * they commit to anything. The form itself is a client component and has no
 * way to read payment settings, so for a long time it rendered a hardcoded
 * "wire in Stripe or your preferred PSP" placeholder and a "Place Order"
 * button - on a store where Stripe was fully configured. It looked broken
 * when it was not.
 *
 * These values are presentational only. What actually happens is decided in
 * placeOrderAction from the same config, so a stale value here can change
 * the wording and nothing else.
 */

import { getPaymentConfig, uiNeedsPublishableKey } from "@/lib/payments";
import { CheckoutClient } from "./checkout-client";

export default async function CheckoutPage() {
  const cfg = await getPaymentConfig();

  // Mirrors the decision placeOrderAction makes, so the page matches what
  // the shopper will actually get: both inline layouts need a publishable
  // key to run Stripe.js, and fall back to redirect without one.
  const paymentsEnabled = cfg.provider === "stripe";
  const canRunStripeJs =
    paymentsEnabled && uiNeedsPublishableKey(cfg.checkoutUi) && !!cfg.publishableKey;
  const checkoutUi = canRunStripeJs ? cfg.checkoutUi : "redirect" as const;

  return (
    <CheckoutClient
      paymentsEnabled={paymentsEnabled}
      checkoutUi={checkoutUi}
      // Public by design - it ships in client-side JavaScript on every
      // Stripe integration. Only sent when a layout actually mounts
      // Stripe.js, so a redirect store puts nothing extra in its HTML.
      publishableKey={checkoutUi === "single_page" ? cfg.publishableKey : null}
    />
  );
}
