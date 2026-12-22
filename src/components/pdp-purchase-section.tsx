'use client';

import { useState } from "react";
import { AddToCartButton } from "@/components/add-to-cart-button";
import { QuantitySelector } from "@/components/quantity-selector";
import type { Product } from "@/lib/products";

export function PdpPurchaseSection({ product, maxQuantity }: { product: Product; maxQuantity: number }) {
  const [quantity, setQuantity] = useState(1);

  return (
    <div style={{
      border: "var(--hair) solid var(--rule-firm)",
      background: "var(--paper-raised)",
      padding: 18,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
        <QuantitySelector value={quantity} onChange={setQuantity} max={maxQuantity} />
        <span className="label" style={{ color: "var(--ink-faint)" }}>{product.unit}</span>
      </div>

      <AddToCartButton
        product={product}
        quantity={quantity}
        style={{
          width: "100%", padding: "15px 0", border: 0, cursor: "pointer",
          fontSize: "var(--step--1)", fontWeight: 700,
          textTransform: "uppercase", letterSpacing: "var(--tracking-label)",
        } as React.CSSProperties}
      />

      {maxQuantity <= 10 && maxQuantity > 0 && (
        <p className="label" style={{ color: "var(--warn)", marginTop: 12 }}>
          Only {maxQuantity} left
        </p>
      )}
      {maxQuantity === 0 && (
        <p className="label" style={{ color: "var(--bad)", marginTop: 12 }}>
          Out of stock
        </p>
      )}
    </div>
  );
}
