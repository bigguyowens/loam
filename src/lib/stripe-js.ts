/**
 * Loads Stripe.js in the browser, without @stripe/stripe-js.
 *
 * Stripe.js has to come from js.stripe.com. Bundling or self-hosting it is
 * against Stripe's terms and breaks PCI SAQ A eligibility, because the point
 * of it is that card fields live in an iframe Stripe serves and Loam's own
 * JavaScript can never read. That part is not negotiable.
 *
 * What IS negotiable is the npm wrapper around the script tag, which is all
 * @stripe/stripe-js is. This file is that wrapper, in about forty lines, so
 * a store with payments switched off ships nothing extra and never contacts
 * Stripe at all. Nothing here runs until an operator enables payments and a
 * shopper reaches checkout.
 */

const SRC = "https://js.stripe.com/v3/";

/** Only the surface Loam actually touches, so no `any` leaks into callers. */
export type EmbeddedCheckout = {
  mount: (target: string | HTMLElement) => void;
  unmount: () => void;
  destroy: () => void;
};

export type StripeElement = {
  mount: (target: string | HTMLElement) => void;
  unmount: () => void;
  destroy: () => void;
  on: (event: string, handler: (e: { complete?: boolean; error?: { message?: string } }) => void) => void;
};

/**
 * An Elements group created in deferred mode: it knows the amount only so it
 * can decide what to render, and carries no Intent until `confirmPayment`.
 */
export type StripeElements = {
  create: (type: "payment", options?: Record<string, unknown>) => StripeElement;
  getElement: (type: "payment") => StripeElement | null;
  /** Validates the fields. Must be called before the Intent is created. */
  submit: () => Promise<{ error?: { message?: string } }>;
  update: (options: Record<string, unknown>) => void;
};

type StripeGlobal = {
  initEmbeddedCheckout: (opts: {
    clientSecret: string;
    onComplete?: () => void;
  }) => Promise<EmbeddedCheckout>;

  elements: (opts: {
    mode?: "payment";
    amount?: number;
    currency?: string;
    clientSecret?: string;
    appearance?: Record<string, unknown>;
  }) => StripeElements;

  /**
   * Resolves only when the payment fails or needs no redirect. On success
   * with a redirect-based method the browser leaves the page instead, so
   * nothing after this call is guaranteed to run.
   */
  confirmPayment: (opts: {
    elements: StripeElements;
    clientSecret: string;
    confirmParams?: { return_url?: string };
    redirect?: "always" | "if_required";
  }) => Promise<{ error?: { message?: string; type?: string } }>;
};

declare global {
  interface Window {
    Stripe?: (publishableKey: string) => StripeGlobal;
  }
}

let loading: Promise<void> | null = null;

/** Resolves once window.Stripe exists. Safe to call repeatedly. */
function loadScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Stripe.js cannot load during server rendering"));
  }
  if (window.Stripe) return Promise.resolve();

  // One in-flight load shared by every caller. Two components mounting at
  // once must not append two script tags.
  loading ??= new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
    const el = existing ?? document.createElement("script");

    const done = () => (window.Stripe ? resolve() : reject(new Error("Stripe.js loaded but did not initialise")));
    el.addEventListener("load", done, { once: true });
    el.addEventListener("error", () => {
      // Let a later attempt retry rather than caching the failure forever:
      // this is usually a blocked request or a dropped connection.
      loading = null;
      reject(new Error("Could not load Stripe.js"));
    }, { once: true });

    if (!existing) {
      el.src = SRC;
      el.async = true;
      document.head.appendChild(el);
    }
  });

  return loading;
}

export async function getStripe(publishableKey: string): Promise<StripeGlobal> {
  await loadScript();
  const factory = window.Stripe;
  if (!factory) throw new Error("Stripe.js is unavailable");
  return factory(publishableKey);
}
