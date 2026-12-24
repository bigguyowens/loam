'use server';

import { recordEvent } from "@/lib/events";
import { getSession } from "@/lib/auth";

/**
 * Client-callable funnel hooks.
 *
 * The cart lives in the browser (localStorage for guests, synced to the
 * carts table only once signed in), so an anonymous add-to-cart never
 * reaches the server on its own. Most shoppers are anonymous, so without
 * this call the middle of the funnel would be missing exactly the people
 * the funnel exists to count.
 *
 * Both are fire-and-forget from the caller's point of view: they return
 * void, never throw, and nothing in the cart waits on them.
 */

export async function trackAddToCart(
  productId: string,
  valueCents?: number,
): Promise<void> {
  const session = await getSession();
  await recordEvent("add_to_cart", {
    productId,
    valueCents: valueCents ?? null,
    userId: session?.id ?? null,
  });
}

export async function trackCheckoutStart(valueCents?: number): Promise<void> {
  const session = await getSession();
  await recordEvent("checkout_start", {
    valueCents: valueCents ?? null,
    userId: session?.id ?? null,
  });
}
