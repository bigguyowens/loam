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
export function CheckoutTracker({ valueCents, ready = true }: { valueCents?: number; ready?: boolean }) {
  const fired = useRef(false);
  useEffect(() => {
    // Wait for the cart to hydrate. It loads from localStorage after the
    // first paint, so firing on mount records a total of zero for every
    // checkout - a column of wrong numbers, which is worse than none.
    // `ready` goes true once, and the ref keeps it to one event.
    if (!ready || fired.current) return;
    fired.current = true;
    trackCheckoutStart(valueCents).catch(() => {});
  }, [valueCents, ready]);
  return null;
}
