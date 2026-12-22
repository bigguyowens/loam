"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useCart } from "@/context/cart-context";
import { ProductImage } from "@/components/product-image";
import { shippingFor, amountToFreeShipping } from "@/lib/commerce-config";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

export function CartDrawer() {
  const { items, drawerOpen, closeDrawer, lastAdded, removeItem, promo, openDrawer } = useCart();

  const subtotal  = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discount  = promo ? subtotal * (promo.discount_percent / 100) : 0;
  const discSub   = subtotal - discount;
  const shipping  = shippingFor(discSub);
  const toFree    = amountToFreeShipping(discSub);
  const itemCount = items.reduce((t, i) => t + i.quantity, 0);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") closeDrawer(); }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [closeDrawer]);

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [drawerOpen]);

  const thumb: React.CSSProperties = {
    position: "relative", flexShrink: 0, overflow: "hidden",
    border: "var(--hair) solid var(--rule)", background: "var(--paper-sunk)",
  };

  return (
    <>
      {/* Backdrop */}
      <div onClick={closeDrawer} style={{
        position: "fixed", inset: 0, background: "rgba(31,29,24,0.45)",
        zIndex: 1100, opacity: drawerOpen ? 1 : 0,
        pointerEvents: drawerOpen ? "auto" : "none",
        transition: "opacity 0.3s ease",
      }} />

      {/* Drawer */}
      <div ref={drawerRef} onMouseEnter={openDrawer} style={{
        position: "fixed", top: 0, right: 0, bottom: 0,
        width: 420, maxWidth: "100vw",
        background: "var(--paper)",
        borderLeft: "2px solid var(--ink)",
        zIndex: 1101,
        display: "flex", flexDirection: "column",
        transform: drawerOpen ? "translateX(0)" : "translateX(100%)",
        transition: "transform 0.35s cubic-bezier(0.32, 0.72, 0, 1)",
      }}>

        {/* Header */}
        <div style={{
          display: "flex", alignItems: "baseline", justifyContent: "space-between",
          gap: 12, padding: "20px var(--gutter) 14px", flexShrink: 0,
          borderBottom: "var(--hair) solid var(--rule-firm)",
        }}>
          <h2 style={{
            fontFamily: "var(--font-heading)", fontSize: "var(--step-2)",
            margin: 0, lineHeight: 1, letterSpacing: "var(--tracking-tight)",
          }}>
            Your order
          </h2>
          <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
            {itemCount > 0 && (
              <span className="label" style={{ color: "var(--ink-faint)" }}>
                {itemCount} {itemCount === 1 ? "item" : "items"}
              </span>
            )}
            <button onClick={closeDrawer} aria-label="Close cart" style={{
              background: "none", border: 0, cursor: "pointer", padding: 0,
              color: "var(--ink-muted)", fontSize: 18, lineHeight: 1,
            }}>✕</button>
          </div>
        </div>

        {/* Items */}
        <div style={{ flex: 1, overflowY: "auto", padding: "0 var(--gutter)" }}>

          {/* Just added — redundant when it's the cart's only line */}
          {lastAdded && items.length > 1 && (
            <div style={{
              borderBottom: "var(--hair) solid var(--rule-firm)",
              padding: "16px 0", background: "var(--paper-sunk)",
              marginInline: "calc(-1 * var(--gutter))",
              paddingInline: "var(--gutter)",
            }}>
              <p className="label" style={{ color: "var(--color-accent)", marginBottom: 12 }}>
                ✓ Just added
              </p>
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <div style={{ ...thumb, width: 56, height: 56 }}>
                  <ProductImage src={lastAdded.image ?? ""} alt={lastAdded.name} fill sizes="56px" style={{ objectFit: "cover" }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{
                    fontFamily: "var(--font-heading)", fontSize: "var(--step-0)",
                    margin: "0 0 3px", lineHeight: 1.2,
                  }}>
                    {lastAdded.name}
                  </p>
                  <p className="label" style={{ color: "var(--ink-faint)" }}>
                    Qty {lastAdded.quantity} · {fmt(lastAdded.price)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {items.length === 0 ? (
            <div style={{ textAlign: "center", padding: "72px 0" }}>
              <p style={{
                fontFamily: "var(--font-heading)", fontSize: "var(--step-2)",
                margin: "0 0 8px", color: "var(--ink)",
              }}>
                Nothing here yet
              </p>
              <p style={{ fontSize: "var(--step--1)", color: "var(--ink-muted)", margin: "0 0 24px" }}>
                The catalogue is waiting.
              </p>
              <Link href="/products" onClick={closeDrawer} className="underlink label" style={{ color: "var(--ink)" }}>
                Browse the catalogue →
              </Link>
            </div>
          ) : (
            <>
              <p className="label" style={{ padding: "18px 0 10px", color: "var(--ink-faint)" }}>
                In your order
              </p>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {items.map(item => (
                  <li key={item.id} style={{
                    display: "flex", gap: 14, alignItems: "center",
                    padding: "14px 0", borderTop: "var(--hair) solid var(--rule)",
                  }}>
                    <div style={{ ...thumb, width: 52, height: 52 }}>
                      <ProductImage src={item.image ?? ""} alt={item.name} fill sizes="52px" style={{ objectFit: "cover" }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{
                        fontFamily: "var(--font-heading)", fontSize: "var(--step-0)",
                        margin: "0 0 3px", lineHeight: 1.2,
                      }}>
                        {item.name}
                      </p>
                      <p className="label" style={{ color: "var(--ink-faint)" }}>
                        Qty {item.quantity} · {fmt(item.price * item.quantity)}
                      </p>
                    </div>
                    <button onClick={() => removeItem(item.id)} aria-label={`Remove ${item.name}`}
                      style={{
                        background: "none", border: 0, cursor: "pointer", padding: 4,
                        color: "var(--ink-faint)", fontSize: 15, lineHeight: 1, flexShrink: 0,
                      }}
                      onMouseEnter={e => (e.currentTarget.style.color = "var(--ink)")}
                      onMouseLeave={e => (e.currentTarget.style.color = "var(--ink-faint)")}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div style={{
            flexShrink: 0, borderTop: "2px solid var(--ink)",
            padding: "16px var(--gutter) 20px", background: "var(--paper-raised)",
          }}>
            {promo && discount > 0 && (
              <div style={{
                display: "flex", justifyContent: "space-between",
                paddingBottom: 10, marginBottom: 10,
                borderBottom: "var(--hair) solid var(--rule)",
              }}>
                <span className="label" style={{ color: "var(--color-accent)" }}>Promo · {promo.code}</span>
                <span style={{ fontFamily: "var(--font-heading)", color: "var(--color-accent)" }}>−{fmt(discount)}</span>
              </div>
            )}

            {/* Shipping progress */}
            {shipping > 0 ? (
              <div style={{ marginBottom: 14 }}>
                <p className="label" style={{ color: "var(--ink-muted)", marginBottom: 6 }}>
                  {fmt(toFree)} more for free shipping
                </p>
                <div style={{ height: 3, background: "var(--rule)" }}>
                  <div style={{
                    height: "100%", width: `${Math.min(100, (discSub / (discSub + toFree)) * 100)}%`,
                    background: "var(--color-accent)", transition: "width 0.3s ease",
                  }} />
                </div>
              </div>
            ) : (
              <p className="label" style={{ color: "var(--color-accent)", marginBottom: 14 }}>
                ✓ Ships free
              </p>
            )}

            {/* Subtotal */}
            <div style={{
              display: "flex", justifyContent: "space-between", alignItems: "baseline",
              paddingTop: 12, marginBottom: 16,
              borderTop: "var(--hair) solid var(--rule-firm)",
            }}>
              <div>
                <p className="label" style={{ margin: 0 }}>Subtotal</p>
                <p style={{ margin: "4px 0 0", fontSize: "var(--step--2)", color: "var(--ink-faint)" }}>
                  Tax calculated at checkout
                </p>
              </div>
              <span style={{ fontFamily: "var(--font-heading)", fontSize: "var(--step-3)", lineHeight: 1 }}>
                {fmt(discSub)}
              </span>
            </div>

            <Link className="on-dark" href="/checkout" onClick={closeDrawer} style={{
              display: "block", textAlign: "center", padding: "15px 0",
              background: "var(--color-primary)", color: "var(--paper)",
              textDecoration: "none", marginBottom: 10,
              fontSize: "var(--step--1)", fontWeight: 700,
              textTransform: "uppercase", letterSpacing: "var(--tracking-label)",
              boxSizing: "border-box" as const,
            }}>
              Checkout
            </Link>

            <Link href="/cart" onClick={closeDrawer} className="label" style={{
              display: "block", textAlign: "center", padding: "12px 0",
              color: "var(--ink-muted)", textDecoration: "none",
              border: "var(--hair) solid var(--rule-firm)",
              boxSizing: "border-box" as const,
            }}>
              View full cart
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
