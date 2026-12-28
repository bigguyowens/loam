'use client';

import { useMemo, useState, useRef, useCallback } from "react";
import Image from "next/image";
import { ProductImage } from "@/components/product-image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/cart-context";
import { placeOrderAction } from "@/app/actions/orders";
import { settleOrderPayment } from "@/app/actions/settle-payment";
import { GeoPrefill } from "@/components/geo-prefill";
import { CheckoutTracker } from "@/components/checkout-tracker";
import { EmbeddedCheckoutForm } from "@/components/embedded-checkout";
import { PaymentElementForm, type PaymentElementHandle } from "@/components/payment-element";
import { shippingFor, amountToFreeShipping } from "@/lib/commerce-config";

const DEFAULT_TAX_RATE = 0.07;

const fmt = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

function Field({ label, name, placeholder, type = "text", required = true, colSpan2 = false, value, onChange }: {
  label: string; name: string; placeholder?: string; type?: string; required?: boolean; colSpan2?: boolean;
  value?: string; onChange?: (v: string) => void;
}) {
  return (
    <div className={colSpan2 ? "checkout-span2" : ""} style={{ gridColumn: colSpan2 ? "span 2" : undefined }}>
      <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 5, color: "var(--color-foreground)" }}>
        {label}{required && <span style={{ color: "var(--color-accent)" }}> *</span>}
      </label>
      <input
        name={name} type={type} placeholder={placeholder} required={required}
        value={value}
        onChange={onChange ? e => onChange(e.target.value) : undefined}
        style={{
          width: "100%", padding: "9px 12px", borderRadius: "var(--radius)", fontSize: 14,
          border: "1px solid var(--color-border)", outline: "none", boxSizing: "border-box",
        }}
      />
    </div>
  );
}

/**
 * `paymentsEnabled` and `checkoutUi` come from the server wrapper in
 * page.tsx, which reads them from the same config placeOrderAction uses.
 * They only change what the page SAYS - what actually happens is decided
 * server-side at order time, so a stale prop cannot cause a wrong charge.
 */
export function CheckoutClient(
  { paymentsEnabled, checkoutUi, publishableKey }: {
    paymentsEnabled: boolean;
    checkoutUi: "redirect" | "embedded" | "single_page";
    /** Only sent for single_page, where the browser mounts Stripe.js itself. */
    publishableKey: string | null;
  },
) {
  const { items, clearCart, promo, hydrated } = useCart();
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [taxRate, setTaxRate]       = useState(DEFAULT_TAX_RATE);
  const [geoCity, setGeoCity]       = useState("");
  const [geoState, setGeoState]     = useState("");
  const [geoZip, setGeoZip]         = useState("");
  const [geoCountry, setGeoCountry] = useState("");
  const [geoDetected, setGeoDetected] = useState(false);

  // Set only when the operator has chosen the embedded card form. Once this
  // holds a secret the page stops being a form and becomes the card form:
  // the order already exists and is holding stock, so sending the shopper
  // back to edit their address would orphan it.
  const [embedded, setEmbedded] =
    useState<{ clientSecret: string; publishableKey: string; orderId: number } | null>(null);

  // Single-page layout: the card fields live on this page from the start.
  const singlePage = paymentsEnabled && checkoutUi === "single_page" && !!publishableKey;
  const cardRef = useRef<PaymentElementHandle>(null);

  const handleGeoReady = useCallback((data: { city: string; region: string; zip: string; country: string; taxRate: number }) => {
    setGeoCity(data.city);
    setGeoState(data.region);
    setGeoZip(data.zip);
    setGeoCountry(data.country);
    setTaxRate(data.taxRate);
    setGeoDetected(true);
  }, []);

  const { subtotal, discount, shipping, tax, total } = useMemo(() => {
    const sub     = items.reduce((s, i) => s + i.price * i.quantity, 0);
    const disc    = promo ? sub * (promo.discount_percent / 100) : 0;
    const discSub = sub - disc;
    const shp     = shippingFor(discSub);
    return { subtotal: sub, discount: disc, shipping: shp, tax: discSub * taxRate, total: discSub + shp + discSub * taxRate };
  }, [items, promo, taxRate]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!items.length) return;
    setSubmitting(true);
    setError(null);

    const fd = new FormData(e.currentTarget);
    const shipping = {
      firstName: fd.get("firstName") as string,
      lastName:  fd.get("lastName")  as string,
      email:     fd.get("email")     as string,
      phone:     fd.get("phone")     as string,
      company:   fd.get("company")   as string,
      address:   fd.get("address")   as string,
      city:      fd.get("city")      as string,
      state:     fd.get("state")     as string,
      zip:       fd.get("zip")       as string,
      country:   fd.get("country")   as string,
    };
    const orderItems = items.map(i => ({
      id: i.id, name: i.name, slug: i.slug, image: i.image,
      price: i.price, quantity: i.quantity, sku: i.sku, brand: i.brand,
    }));

    // Single page: validate the card fields BEFORE creating anything.
    // Stripe requires elements.submit() ahead of the Intent, and doing it
    // first means a mistyped card number does not leave an order sitting
    // in the database holding stock for thirty minutes.
    if (singlePage) {
      const valid = await cardRef.current?.validate();
      if (valid && !valid.ok) {
        setError(valid.error);
        setSubmitting(false);
        return;
      }
    }

    const result = await placeOrderAction(orderItems, shipping, total, promo);

    // Single page: the order and Intent now exist. Confirm in place.
    if (result.success && result.clientSecret && result.returnUrl) {
      const confirmed = await cardRef.current?.confirm(result.clientSecret, result.returnUrl);
      if (confirmed && !confirmed.ok) {
        // Declined, or the shopper cancelled an authentication step. Stay
        // here with the error so they can correct the card; the order waits,
        // unpaid, until the sweeper releases its stock.
        setError(confirmed.error);
        setSubmitting(false);
        return;
      }

      // The browser says it finished. That is not the same as paid, and its
      // word is not good enough to confirm an order on - so ask the server,
      // which asks Stripe. Only a confirmed payment reaches the
      // confirmation page.
      const settled = await settleOrderPayment(result.orderId);
      if (!settled.paid) {
        setError(settled.error);
        setSubmitting(false);
        return;
      }

      clearCart();
      router.push(`/order-confirmation/${result.orderId}?paid=1`);
      return;
    }

    if (result.success && result.clientSecret) {
      // Stay on this page and let Stripe render its card form here. The cart
      // is left alone for the same reason as the redirect path below: the
      // shopper has not paid yet. Stripe returns them to
      // /order-confirmation/<id>?paid=1 and the clear happens there.
      setEmbedded({
        clientSecret: result.clientSecret,
        publishableKey: result.publishableKey,
        orderId: result.orderId,
      });
      setSubmitting(false);
      return;
    }

    if (result.success && result.redirectUrl) {
      // Off to the payment provider. Deliberately NOT clearing the cart:
      // nothing has been paid yet, and if they come back having cancelled,
      // an empty cart would be a worse outcome than a stale one. On a
      // successful payment the provider returns them to
      // /order-confirmation/<id>?paid=1, and ClearCartOnPaid empties it there.
      window.location.href = result.redirectUrl;
      return;
    }

    if (result.success) {
      clearCart();
      router.push(`/order-confirmation/${result.orderId}`);
    } else {
      setError(result.error);
      setSubmitting(false);
    }
  }

  // ── Pay step, embedded card form ──────────────────────────────────
  //
  // A separate screen rather than a panel inside the form, because by this
  // point the order exists and holds stock. Re-submitting the shipping form
  // would create a second order, so the form has to be gone, not disabled.
  if (embedded) {
    return (
      <div style={{ minHeight: "100vh", background: "var(--color-background)" }}>
        <div className="on-dark" style={{ background: "var(--color-primary)", borderBottom: "3px solid var(--color-accent)" }}>
          <div style={{ maxWidth: 1280, margin: "0 auto", padding: "20px 16px" }}>
            <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-faint)", margin: "0 0 4px" }}>Secure Checkout</p>
            <h1 style={{ color: "var(--paper)", fontSize: 22, fontWeight: 700, margin: 0 }}>
              Payment &mdash; Order #{embedded.orderId}
            </h1>
          </div>
        </div>

        <main style={{ maxWidth: 680, margin: "0 auto", padding: "28px 16px", display: "flex", flexDirection: "column", gap: 16 }}>
          {error && (
            <div style={{ background: "var(--bad-bg)", border: "1px solid var(--bad)", borderRadius: "var(--radius)", padding: "12px 16px", color: "var(--bad)", fontSize: 14 }}>
              {error}
            </div>
          )}

          <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", padding: "20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 16, paddingBottom: 12, borderBottom: "1px solid var(--color-border)" }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-text-muted)" }}>Amount due</span>
              <strong style={{ fontSize: 20 }}>{fmt(total)}</strong>
            </div>

            <EmbeddedCheckoutForm
              clientSecret={embedded.clientSecret}
              publishableKey={embedded.publishableKey}
              onError={setError}
            />
          </div>

          <p style={{ fontSize: 12, color: "var(--ink-muted)", textAlign: "center", margin: 0 }}>
            Card details go straight to Stripe and never touch this server.
            Your order is held for 30 minutes.
          </p>
        </main>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <GeoPrefill onGeoReady={handleGeoReady} />
      <CheckoutTracker valueCents={Math.round(total * 100)} ready={hydrated} />
      {/* Header */}
      <div className="on-dark" style={{ background: "var(--color-primary)", borderBottom: "3px solid var(--color-accent)" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", padding: "20px 16px" }}>
          <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-faint)", margin: "0 0 4px" }}>Secure Checkout</p>
          <h1 style={{ color: "var(--paper)", fontSize: 22, fontWeight: 700, margin: 0 }}>Complete Your Order</h1>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <main className="checkout-layout" style={{ maxWidth: 1280, margin: "0 auto", padding: "28px 16px", display: "grid", gridTemplateColumns: "1fr 360px", gap: 24, alignItems: "start" }}>

          {/* Left — forms */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

            {error && (
              <div style={{ background: "var(--bad-bg)", border: "1px solid var(--bad)", borderRadius: "var(--radius)", padding: "12px 16px", color: "var(--bad)", fontSize: 14 }}>
                {error}
              </div>
            )}

            {/* Contact */}
            <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", padding: 24 }}>
              <h2 style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 16 }}>Contact Information</h2>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} className="checkout-form-grid">
                <Field label="First Name" name="firstName" placeholder="Jane" />
                <Field label="Last Name"  name="lastName"  placeholder="Smith" />
                <Field label="Email"      name="email"     placeholder="jane@company.com" type="email" />
                <Field label="Phone"      name="phone"     placeholder="(555) 000-0000"   type="tel" required={false} />
                <Field label="Company / Organization" name="company" placeholder="Optional" required={false} colSpan2 />
              </div>
            </div>

            {/* Shipping */}
            <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", padding: 24 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                <h2 style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 }}>Shipping Address</h2>
                {geoDetected && (
                  <span style={{ fontSize: 11, color: "var(--ok)", fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
                    📍 Auto-detected
                  </span>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} className="checkout-form-grid">
                <Field label="Street Address" name="address" placeholder="123 Main St" colSpan2 />
                <Field label="City"    name="city"    placeholder="Atlanta" value={geoCity}    onChange={setGeoCity} />
                <Field label="State"   name="state"   placeholder="GA"      value={geoState}   onChange={setGeoState} />
                <Field label="ZIP Code" name="zip"    placeholder="30301"   value={geoZip}     onChange={setGeoZip} />
                <Field label="Country" name="country" placeholder="United States" value={geoCountry} onChange={setGeoCountry} />
              </div>
            </div>

            {/* Payment */}
            <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", padding: 24 }}>
              <h2 style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 12 }}>Payment</h2>
              {singlePage ? (
                <>
                  <PaymentElementForm
                    ref={cardRef}
                    publishableKey={publishableKey!}
                    amountCents={Math.round(total * 100)}
                  />
                  <p style={{ fontSize: 11, color: "var(--color-muted)", margin: "10px 0 0" }}>
                    Card details go straight to Stripe and never reach this server.
                  </p>
                </>
              ) : (
                <div style={{ background: "var(--paper-raised)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)", padding: "14px 16px", color: "var(--color-muted)", fontSize: 13 }}>
                  {!paymentsEnabled ? (
                    <>🧾 No card payment on this store. Your order is recorded and we&apos;ll be
                       in touch about payment.</>
                  ) : checkoutUi === "embedded" ? (
                    <>💳 Card details are entered on the next step, in a form served by Stripe.
                       They never reach this server.</>
                  ) : (
                    <>💳 You&apos;ll be taken to Stripe to pay. Card details never reach this
                       server.</>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right — order summary */}
          <aside style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", position: "sticky", top: 24 }} className="checkout-aside">
            <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--color-border)" }}>
              <h3 style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--color-muted)", margin: 0 }}>
                Order Summary ({items.length} item{items.length !== 1 ? "s" : ""})
              </h3>
            </div>
            <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 16 }}>

              {/* Line items */}
              {items.length === 0 ? (
                <p style={{ fontSize: 14, color: "var(--color-muted)" }}>Your cart is empty.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {items.map(item => (
                    <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ position: "relative", width: 44, height: 44, borderRadius: "var(--radius)", overflow: "hidden", flexShrink: 0, border: "1px solid var(--color-border)" }}>
                        <ProductImage src={item.image} alt={item.name} fill sizes="44px" style={{ objectFit: "cover" }} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 12, fontWeight: 600, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</p>
                        <p style={{ fontSize: 11, color: "var(--color-muted)", margin: "2px 0 0" }}>Qty {item.quantity} × {fmt(item.price)}</p>
                      </div>
                      <p style={{ fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{fmt(item.price * item.quantity)}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Totals */}
              <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 8, fontSize: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--color-muted)" }}>
                  <span>Subtotal</span><span>{fmt(subtotal)}</span>
                </div>
                {promo && discount > 0 && (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", color: "var(--ok)", fontWeight: 700 }}>
                      <span>Discount ({promo.code} · {promo.discount_percent}% off)</span>
                      <span>−{fmt(discount)}</span>
                    </div>
                  </>
                )}
                {[
                  { label: "Shipping", value: shipping === 0 ? "Free" : fmt(shipping) },
                  { label: `Tax (${(taxRate * 100).toFixed(2).replace(/\.?0+$/, "")}%)`, value: fmt(tax) },
                ].map(row => (
                  <div key={row.label} style={{ display: "flex", justifyContent: "space-between", color: "var(--color-muted)" }}>
                    <span>{row.label}</span><span>{row.value}</span>
                  </div>
                ))}
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 16, borderTop: "1px solid var(--color-border)", paddingTop: 10, marginTop: 2 }}>
                  <span>Total</span><span>{fmt(total)}</span>
                </div>
                {shipping > 0 && (
                  <p style={{ fontSize: 11, color: "var(--color-muted)", margin: 0 }}>Add {fmt(amountToFreeShipping(subtotal))} more for free shipping</p>
                )}
              </div>

              <button
                type="submit"
                disabled={items.length === 0 || submitting}
                style={{
                  width: "100%", padding: "12px 0", borderRadius: "var(--radius)", border: "none",
                  background: items.length === 0 || submitting ? "var(--ink-faint)" : "var(--color-accent)",
                  color: "var(--paper)", fontWeight: 700, fontSize: 15,
                  cursor: items.length === 0 || submitting ? "not-allowed" : "pointer",
                }}
              >
                {/* When a card is coming, say so. "Place Order" reads as the
                    final step, so a shopper who is about to be asked for a
                    card thinks the integration is missing. */}
                {submitting
                  ? (paymentsEnabled ? "Processing payment…" : "Placing Order…")
                  : singlePage      ? `Pay ${fmt(total)}`
                  : paymentsEnabled ? "Continue to Payment →"
                  :                   "Place Order →"}
              </button>

              <Link href="/cart" style={{ display: "block", textAlign: "center", fontSize: 12, color: "var(--color-muted)", textDecoration: "none" }}>
                ← Back to Cart
              </Link>
            </div>
          </aside>

        </main>
      </form>
    </div>
  );
}
