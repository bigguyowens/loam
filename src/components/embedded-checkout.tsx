"use client";

import { useEffect, useRef, useState } from "react";
import { getStripe, type EmbeddedCheckout as Instance } from "@/lib/stripe-js";

/**
 * Stripe's embedded checkout, mounted inline on Loam's own checkout page.
 *
 * The card fields inside are an iframe served by Stripe. Loam's JavaScript
 * cannot read them, which is the entire reason to do it this way rather than
 * building a card form - it keeps card data out of this codebase and out of
 * scope for everything downstream of it.
 */
export function EmbeddedCheckoutForm(
  { clientSecret, publishableKey, onError }: {
    clientSecret: string;
    publishableKey: string;
    onError: (message: string) => void;
  },
) {
  const holder = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // React can run an effect twice in development, and Stripe will happily
    // mount two checkouts into the same node. `cancelled` plus the destroy
    // in cleanup means the second pass tears the first one down.
    let cancelled = false;
    let instance: Instance | null = null;

    (async () => {
      try {
        const stripe = await getStripe(publishableKey);
        const checkout = await stripe.initEmbeddedCheckout({ clientSecret });
        if (cancelled || !holder.current) { checkout.destroy(); return; }
        instance = checkout;
        checkout.mount(holder.current);
        setReady(true);
      } catch (e) {
        if (!cancelled) {
          onError((e as Error)?.message ?? "The card form could not be loaded.");
        }
      }
    })();

    return () => {
      cancelled = true;
      try { instance?.destroy(); } catch { /* already gone */ }
    };
    // onError is excluded deliberately: a parent that re-creates the callback
    // each render would otherwise tear down and remount the card form, and a
    // shopper mid-payment would watch it vanish.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientSecret, publishableKey]);

  return (
    <div>
      {!ready && (
        <p style={{ color: "var(--ink-muted)", fontSize: 14, padding: "24px 0", textAlign: "center" }}>
          Loading secure card form&hellip;
        </p>
      )}
      <div ref={holder} />
    </div>
  );
}
