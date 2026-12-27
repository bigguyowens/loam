"use client";

import { useEffect, useRef } from "react";
import { useCart } from "@/context/cart-context";

/**
 * Empties the cart after the shopper returns from a hosted payment page.
 *
 * The direct "place order" path clears the cart itself, but the Stripe path
 * cannot: it hands the shopper off to Stripe, and if they cancel there we
 * want their cart still waiting for them. So the clear happens here instead,
 * and only when the order flow sends them back with ?paid=1 — never when
 * someone opens an old confirmation URL again from their order history,
 * which would otherwise wipe a cart they are in the middle of filling.
 *
 * Gated on `hydrated` on purpose. The cart loads from localStorage after
 * first paint, and a clear dispatched before that lands gets overwritten by
 * the hydration that follows.
 */
export function ClearCartOnPaid() {
  const { clearCart, hydrated } = useCart();
  const cleared = useRef(false);

  useEffect(() => {
    if (!hydrated || cleared.current) return;
    cleared.current = true;
    clearCart();
  }, [hydrated, clearCart]);

  return null;
}
