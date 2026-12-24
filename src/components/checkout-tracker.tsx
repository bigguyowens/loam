'use client';

import { useEffect, useRef } from "react";
import { trackCheckoutStart } from "@/app/actions/funnel";

/**
 * Records that a shopper reached checkout, for the conversion funnel.
 *
 * The checkout page is a client component, so there is no server render to
 * hook. The ref guard matters more than it looks: React Strict Mode runs
 * effects twice in development, and without it every local checkout would
 * be counted as two.
 *
 * Renders nothing and never blocks.
 */
export function CheckoutTracker({ valueCents }: { valueCents?: number }) {
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    trackCheckoutStart(valueCents).catch(() => {});
  }, [valueCents]);
  return null;
}
