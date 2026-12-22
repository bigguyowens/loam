/**
 * Store rules. Change them here and the whole site follows.
 *
 * These were hardcoded in eight files before, which meant a shop
 * adopting Loam had to hunt down every copy. They now live here.
 */

/** Order subtotal (after promos) at or above which shipping is free. */
export const FREE_SHIPPING_THRESHOLD = 75;

/** Flat shipping charge applied below the threshold. */
export const FLAT_SHIPPING_RATE = 9.95;

/** What a cart of `subtotal` pays for shipping. Empty carts pay nothing. */
export function shippingFor(subtotal: number): number {
  if (subtotal <= 0) return 0;
  return subtotal < FREE_SHIPPING_THRESHOLD ? FLAT_SHIPPING_RATE : 0;
}

/** How much more a cart needs to reach free shipping; 0 once it qualifies. */
export function amountToFreeShipping(subtotal: number): number {
  return Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
}

/**
 * Price bands for catalogue filters. Set these to straddle your own
 * catalogue — bands above your highest price never match anything.
 */
export const PRICE_BUCKETS: [number, number, string][] = [
  [0,   25,    "Under $25"],
  [25,  50,    "$25 - $50"],
  [50,  100,   "$50 - $100"],
  [100, 200,   "$100 - $200"],
  [200, 99999, "$200+"],
];

/** The same bands as select options, for the simpler filter UI. */
export const PRICE_OPTIONS: { label: string; value: string; min?: number; max?: number }[] = [
  { label: "All Prices", value: "" },
  ...PRICE_BUCKETS.map(([min, max, label]) => ({
    label,
    value: `${min}-${max}`,
    min,
    max: max >= 99999 ? undefined : max,
  })),
];
