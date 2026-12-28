"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Refreshes the confirmation page while a payment is still unconfirmed.
 *
 * The shopper's browser is redirected back here the instant the payment
 * provider is done, which is usually a beat BEFORE the webhook reaches the
 * server. Without this they land on "confirming payment" and sit there,
 * with no way to resolve it but a manual reload - and reloading a page you
 * just paid on is exactly what nobody wants to do.
 *
 * Bounded on purpose. If it has not arrived in half a minute something is
 * genuinely wrong - a missing event subscription, a provider outage - and
 * spinning forever would misrepresent that as "nearly there". It stops and
 * says so, and the order is safe either way because nothing ships until
 * the webhook confirms.
 */
export function AwaitPaymentRefresh(
  { attempts = 12, intervalMs = 2500 }: { attempts?: number; intervalMs?: number },
) {
  const router = useRouter();
  const [exhausted, setExhausted] = useState(false);
  const count = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => {
      count.current += 1;
      if (count.current > attempts) {
        clearInterval(timer);
        setExhausted(true);
        return;
      }
      // A server-component refresh: re-runs the page's query and swaps in
      // the new payment state without losing scroll position.
      router.refresh();
    }, intervalMs);

    return () => clearInterval(timer);
  }, [router, attempts, intervalMs]);

  if (!exhausted) return null;

  return (
    <p style={{ fontSize: 13, color: "var(--color-muted)", margin: 0 }}>
      Still waiting for confirmation. This is taking longer than usual, so we have
      stopped checking automatically — your order is recorded and nothing has been
      shipped. If you were charged and hear nothing shortly, contact us with your
      order number and we will sort it out.
    </p>
  );
}
