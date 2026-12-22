'use client';

import { useState } from "react";
import Link from "next/link";
import { AddToCartButton } from "@/components/add-to-cart-button";
import { QuantitySelector } from "@/components/quantity-selector";
import { WishlistButton } from "@/components/wishlist-button";
import { ProductImage } from "@/components/product-image";
import type { Product } from "@/lib/products";

type ProductCardProps = {
  product: Product;
  compareItems?: Set<string>;
  onToggleCompare?: (id: string) => void;
};

/** Rating as a specimen mark: filled squares, not stars. */
function RatingMarks({ rating, count }: { rating: number; count: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span style={{ display: "inline-flex", gap: 2 }} aria-label={`${rating} out of 5`}>
        {[1, 2, 3, 4, 5].map(n => (
          <span key={n} style={{
            width: 6, height: 6,
            background: rating >= n ? "var(--color-accent)" : "transparent",
            border: `1px solid ${rating >= n ? "var(--color-accent)" : "var(--rule-firm)"}`,
          }} />
        ))}
      </span>
      <span className="label" style={{ color: "var(--ink-faint)" }}>{count.toLocaleString()}</span>
    </span>
  );
}

export function ProductCard({ product, compareItems, onToggleCompare }: ProductCardProps) {
  const priceLabel = new Intl.NumberFormat("en-US", { style: "currency", currency: product.currency }).format(product.price);
  const [quantity, setQuantity] = useState(1);
  const isComparing = compareItems?.has(product.id) ?? false;
  const lowStock = product.inventory < 20 && product.inventory > 0;

  return (
    <article className="plate" style={{
      display: "flex", flexDirection: "column",
      borderColor: isComparing ? "var(--color-accent)" : undefined,
      outline: isComparing ? "1px solid var(--color-accent)" : undefined,
      transition: "border-color 0.2s ease",
    }}>
      {/* Plate */}
      <Link href={`/products/${product.slug}`} style={{
        position: "relative", display: "block", aspectRatio: "4 / 3",
        overflow: "hidden", background: "var(--paper-sunk)",
        borderBottom: "var(--hair) solid var(--rule)",
      }}>
        <ProductImage
          src={product.image}
          alt={product.name}
          fill
          style={{ objectFit: "cover" }}
          sizes="(min-width: 1024px) 25vw, 50vw"
          priority={product.featured}
        />
        {product.featured && (
          <span className="label" style={{
            position: "absolute", top: 10, left: 10, color: "var(--color-accent)",
          }}>
            ❋ Featured
          </span>
        )}
        {lowStock && (
          <span className="label" style={{
            position: "absolute", top: 10, right: 10, color: "var(--ink-muted)",
          }}>
            {product.inventory} left
          </span>
        )}
        <span style={{ position: "absolute", bottom: 8, right: 8 }} onClick={e => e.preventDefault()}>
          <WishlistButton productId={product.id} size="sm" />
        </span>
      </Link>

      {/* Body */}
      <div style={{ display: "flex", flex: 1, flexDirection: "column", padding: "16px 18px 18px" }}>
        <p className="label" style={{ marginBottom: 8 }}>
          {product.subcategory || product.category}
        </p>

        <Link href={`/products/${product.slug}`} style={{ textDecoration: "none", color: "var(--ink)" }}>
          <h3 style={{
            fontFamily: "var(--font-heading)", fontSize: "var(--step-1)",
            lineHeight: 1.15, letterSpacing: "var(--tracking-tight)",
            margin: "0 0 8px",
            display: "-webkit-box", WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical" as const, overflow: "hidden",
          }}>
            {product.name}
          </h3>
        </Link>

        <p className="label" style={{ color: "var(--ink-faint)", marginBottom: 10 }}>
          {product.brand} · {product.sku}
        </p>

        <div style={{ marginBottom: 14 }}>
          <RatingMarks rating={product.rating} count={product.ratingCount} />
        </div>

        <div style={{ marginTop: "auto" }}>
          <div style={{
            display: "flex", alignItems: "baseline", justifyContent: "space-between",
            paddingTop: 12, marginBottom: 14,
            borderTop: "var(--hair) solid var(--rule)",
          }}>
            <span style={{ fontFamily: "var(--font-heading)", fontSize: "var(--step-2)", lineHeight: 1 }}>
              {priceLabel}
            </span>
            <span className="label" style={{ color: "var(--ink-faint)" }}>{product.unit}</span>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <QuantitySelector value={quantity} onChange={setQuantity} size="sm" max={product.inventory} />
            <AddToCartButton
              product={product}
              quantity={quantity}
              style={{
                flex: 1, background: "var(--color-primary)", color: "var(--paper)",
                padding: "10px 12px", border: 0, cursor: "pointer",
                fontSize: "var(--step--2)", fontWeight: 700,
                textTransform: "uppercase", letterSpacing: "var(--tracking-label)",
              } as React.CSSProperties}
            />
          </div>

          {onToggleCompare && (
            <label className="label" style={{
              display: "flex", alignItems: "center", gap: 8, marginTop: 10,
              cursor: "pointer", userSelect: "none",
              color: isComparing ? "var(--color-accent)" : "var(--ink-faint)",
            }}>
              <input
                type="checkbox"
                checked={isComparing}
                onChange={() => onToggleCompare(product.id)}
                style={{ accentColor: "var(--color-accent)", width: 13, height: 13, cursor: "pointer" }}
              />
              Compare
            </label>
          )}
        </div>
      </div>
    </article>
  );
}
