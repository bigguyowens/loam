'use client';

import { ProductImage } from "./product-image";
import type { Product } from "@/lib/products";

type Props = {
  items: Product[];
  onRemove: (id: string) => void;
  onClear: () => void;
  onCompare: () => void;
};

const MAX = 4;

export function CompareBar({ items, onRemove, onClear, onCompare }: Props) {
  if (items.length === 0) return null;

  const canCompare = items.length >= 2;

  // Fill empty slots so layout stays stable
  const slots = [...items, ...Array(MAX - items.length).fill(null)] as (Product | null)[];

  return (
    <>
      <style>{`
        @keyframes compareSlideUp {
          from { transform: translateY(100%); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
      `}</style>
      <div className="on-dark" style={{
        position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 300,
        background: "var(--ink)", borderTop: "3px solid var(--color-accent)",
        animation: "compareSlideUp 0.25s cubic-bezier(0.4,0,0.2,1)",
        padding: "14px 24px",
        display: "flex", alignItems: "center", gap: 16,
      }}>
        {/* Label */}
        <div style={{ flexShrink: 0 }}>
          <p style={{ color: "var(--paper)", fontSize: 13, fontWeight: 800, margin: 0 }}>Compare</p>
          <p style={{ color: "var(--ink-faint)", fontSize: 11, margin: "2px 0 0" }}>
            {items.length} of {MAX} selected
          </p>
        </div>

        <div style={{ width: 1, height: 48, background: "var(--rule)", flexShrink: 0 }} />

        {/* Product slots */}
        <div style={{ display: "flex", gap: 10, flex: 1, alignItems: "center" }}>
          {slots.map((item, i) => (
            item ? (
              <div key={item.id} style={{
                display: "flex", alignItems: "center", gap: 8,
                background: "var(--rule)", borderRadius: "var(--radius)",
                padding: "6px 10px", border: "1px solid color-mix(in srgb, var(--color-accent) 30%, transparent)",
                minWidth: 0, flex: "0 0 auto", maxWidth: 200,
              }}>
                <div className="on-dark" style={{ position: "relative", width: 40, height: 40, flexShrink: 0, borderRadius: "var(--radius)", overflow: "hidden", background: "var(--ink)" }}>
                  <ProductImage src={item.image} alt={item.name} fill style={{ objectFit: "contain" }} />
                </div>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--paper)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 0 }}>
                  {item.name}
                </span>
                <button
                  onClick={() => onRemove(item.id)}
                  title="Remove"
                  style={{ background: "none", border: "none", color: "var(--ink-muted)", cursor: "pointer", fontSize: 16, lineHeight: 1, flexShrink: 0, padding: "0 2px" }}
                >
                  ✕
                </button>
              </div>
            ) : (
              <div key={`empty-${i}`} style={{
                display: "flex", alignItems: "center", justifyContent: "center",
                background: "var(--rule)", borderRadius: "var(--radius)",
                padding: "6px 16px", border: "1px dashed var(--rule)",
                flex: "0 0 auto", height: 52, minWidth: 120,
              }}>
                <span style={{ fontSize: 12, color: "var(--ink-body)" }}>+ Add product</span>
              </div>
            )
          ))}
        </div>

        {/* Actions */}
        <div style={{ display: "flex", gap: 10, flexShrink: 0 }}>
          <button
            onClick={onClear}
            style={{ background: "none", border: "1px solid var(--rule-firm)", borderRadius: "var(--radius)", padding: "9px 16px", fontSize: 13, fontWeight: 600, color: "var(--ink-faint)", cursor: "pointer" }}
          >
            Clear
          </button>
          <button
            onClick={onCompare}
            disabled={!canCompare}
            title={!canCompare ? "Select at least 2 products to compare" : ""}
            style={{
              background: canCompare ? "var(--color-accent)" : "var(--ink-body)",
              border: "none", borderRadius: "var(--radius)", padding: "9px 22px",
              fontSize: 13, fontWeight: 800, color: canCompare ? "white" : "var(--ink-muted)",
              cursor: canCompare ? "pointer" : "not-allowed",
              transition: "all 0.15s",
            }}
          >
            Compare ({items.length})
          </button>
        </div>
      </div>
    </>
  );
}
