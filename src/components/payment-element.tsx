"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { getStripe, type StripeElements } from "@/lib/stripe-js";

/**
 * Stripe's Payment Element, mounted inside Loam's own checkout form.
 *
 * Deferred intent creation. The element is created knowing only the amount,
 * so it can decide which payment methods to offer; no Payment Intent exists
 * while the shopper types. On submit the parent calls `validate()`, then
 * creates the order and Intent server-side, then calls `confirm()` with the
 * secret that comes back. The browser never decides what to charge.
 *
 * The card fields are an iframe served by Stripe. Loam's JavaScript cannot
 * read them, which is the whole reason to mount Stripe's element rather
 * than build a card form.
 */

export type PaymentElementHandle = {
  /** Validates the fields. Call before creating the Intent. */
  validate: () => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Confirms the Intent. On success the browser usually navigates away. */
  confirm: (clientSecret: string, returnUrl: string) =>
    Promise<{ ok: true } | { ok: false; error: string }>;
};

export function PaymentElementForm(
  { publishableKey, amountCents, currency = "usd", onReady, ref }: {
    publishableKey: string;
    amountCents: number;
    currency?: string;
    onReady?: (ready: boolean) => void;
    ref?: Ref<PaymentElementHandle>;
  },
) {
  const holder = useRef<HTMLDivElement>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const stripeRef = useRef<Awaited<ReturnType<typeof getStripe>> | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);

  // Stripe requires a positive amount. Guard rather than mount and fail.
  const amount = Math.max(50, Math.round(amountCents));

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const stripe = await getStripe(publishableKey);
        if (cancelled) return;
        stripeRef.current = stripe;

        const elements = stripe.elements({ mode: "payment", amount, currency });
        const element = elements.create("payment");
        if (cancelled || !holder.current) { element.destroy(); return; }

        element.mount(holder.current);
        elementsRef.current = elements;
        setStatus("ready");
        onReady?.(true);
      } catch (e) {
        if (cancelled) return;
        setStatus("failed");
        setLoadError((e as Error)?.message ?? "The card form could not be loaded.");
        onReady?.(false);
      }
    })();

    return () => {
      cancelled = true;
      try { elementsRef.current?.getElement("payment")?.destroy(); } catch { /* already gone */ }
      elementsRef.current = null;
    };
    // onReady is excluded on purpose: a parent that rebuilds the callback
    // each render would otherwise remount the card form mid-typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publishableKey, amount, currency]);

  // Keep the element in step with the total. A promo code applied after the
  // form mounted changes which methods Stripe should offer.
  useEffect(() => {
    if (status !== "ready") return;
    try { elementsRef.current?.update({ amount }); } catch { /* not fatal */ }
  }, [amount, status]);

  useImperativeHandle(ref, (): PaymentElementHandle => ({
    async validate() {
      const elements = elementsRef.current;
      if (!elements) return { ok: false, error: "The card form is not ready yet." };
      const { error } = await elements.submit();
      return error ? { ok: false, error: error.message ?? "Check your card details." } : { ok: true };
    },

    async confirm(clientSecret, returnUrl) {
      const stripe = stripeRef.current;
      const elements = elementsRef.current;
      if (!stripe || !elements) return { ok: false, error: "The card form is not ready yet." };

      // Resolves only on failure, or on success with a method that needs no
      // redirect. A successful card payment usually navigates away instead,
      // so treat "no error" as success rather than waiting for a return.
      const { error } = await stripe.confirmPayment({
        elements, clientSecret,
        confirmParams: { return_url: returnUrl },
      });

      return error ? { ok: false, error: error.message ?? "The payment was declined." } : { ok: true };
    },
  }), []);

  return (
    <div>
      {status === "loading" && (
        <p style={{ color: "var(--color-muted)", fontSize: 13, padding: "12px 0" }}>
          Loading secure card form&hellip;
        </p>
      )}
      {status === "failed" && (
        <p style={{ color: "var(--bad)", fontSize: 13, padding: "12px 0" }}>
          {loadError} You can still place the order and we&apos;ll follow up about payment.
        </p>
      )}
      <div ref={holder} />
    </div>
  );
}
