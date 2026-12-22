'use client';

import { useState, useMemo } from "react";
import { ProductCard } from "@/components/product-card";
import { ProductListItem } from "@/components/product-list-item";
import type { Product } from "@/lib/products";
import { PRICE_BUCKETS } from "@/lib/commerce-config";

type Props = {
  products: Product[];
  categories: string[];
};

type SortKey = "featured" | "price-asc" | "price-desc" | "rating" | "name";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "featured",   label: "Best Match" },
  { value: "rating",     label: "Top Rated" },
  { value: "price-asc",  label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "name",       label: "Name A–Z" },
];


function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div style={{ borderBottom: "var(--hair) solid var(--rule)" }}>
      <button onClick={() => setOpen(o => !o)} className="label" style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "15px 0", background: "none", border: "none", cursor: "pointer", color: "var(--ink)" }}>
        {title}
        <svg width="12" height="12" fill="none" viewBox="0 0 10 6" stroke="currentColor" strokeWidth={2}
          style={{ transition: "transform 0.2s", transform: open ? "rotate(180deg)" : "rotate(0deg)", flexShrink: 0, color: "var(--ink-faint)" }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M1 1l4 4 4-4" />
        </svg>
      </button>
      {open && <div style={{ paddingBottom: 16 }}>{children}</div>}
    </div>
  );
}

export function ProductsClient({ products, categories }: Props) {
  const [view, setView]             = useState<"grid" | "list">("grid");
  const [sort, setSort]             = useState<SortKey>("featured");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(new Set());
  const [selectedBrands, setSelectedBrands]         = useState<Set<string>>(new Set());
  const [minRating, setMinRating]   = useState(0);
  const [priceRange, setPriceRange] = useState<[number, number]>([0, 99999]);

  const brands = useMemo(() =>
    Array.from(new Set(products.map(p => p.brand).filter(Boolean))).sort(),
  [products]);

  const filtered = useMemo(() => {
    let list = [...products];
    if (selectedCategories.size > 0) list = list.filter(p => selectedCategories.has(p.category));
    if (selectedBrands.size > 0)     list = list.filter(p => selectedBrands.has(p.brand));
    if (minRating > 0)               list = list.filter(p => p.rating >= minRating);
    list = list.filter(p => p.price >= priceRange[0] && p.price <= priceRange[1]);
    switch (sort) {
      case "price-asc":  list.sort((a, b) => a.price - b.price); break;
      case "price-desc": list.sort((a, b) => b.price - a.price); break;
      case "rating":     list.sort((a, b) => b.rating - a.rating); break;
      case "name":       list.sort((a, b) => a.name.localeCompare(b.name)); break;
      default:           list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0)); break;
    }
    return list;
  }, [products, selectedCategories, selectedBrands, minRating, priceRange, sort]);

  const hasFilters   = selectedCategories.size > 0 || selectedBrands.size > 0 || minRating > 0 || priceRange[0] > 0 || priceRange[1] < 99999;
  const filterCount  = selectedCategories.size + selectedBrands.size + (minRating > 0 ? 1 : 0) + (priceRange[0] > 0 || priceRange[1] < 99999 ? 1 : 0);

  function toggleSet(set: Set<string>, setFn: (s: Set<string>) => void, val: string) {
    const next = new Set(set);
    next.has(val) ? next.delete(val) : next.add(val);
    setFn(next);
  }

  function clearFilters() {
    setSelectedCategories(new Set());
    setSelectedBrands(new Set());
    setMinRating(0);
    setPriceRange([0, 99999]);
  }

  return (
    <div>
      {/* ── Sort / Filter / Toggle Bar ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 22, background: "var(--paper-raised)", border: "var(--hair) solid var(--rule-firm)", padding: "10px 16px", flexWrap: "wrap" }}>

        {/* Filter button */}
        <button
          onClick={() => setDrawerOpen(true)}
          className="label"
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", border: "var(--hair) solid var(--rule-firm)", background: hasFilters ? "var(--paper-sunk)" : "transparent", color: hasFilters ? "var(--color-accent)" : "var(--ink)", cursor: "pointer", transition: "all 0.15s" }}
        >
          <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L13 13.414V19a1 1 0 01-.553.894l-4 2A1 1 0 017 21v-7.586L3.293 6.707A1 1 0 013 6V4z" />
          </svg>
          Filter
          {filterCount > 0 && (
            <span className="label" style={{ color: "var(--color-accent)" }}>
              {filterCount}
            </span>
          )}
        </button>

        <div style={{ width: "var(--hair)", height: 20, background: "var(--rule-firm)" }} />

        {/* Result count */}
        <span className="label" style={{ color: "var(--ink-muted)" }}>
          <strong style={{ color: "var(--ink)" }}>{filtered.length}</strong> of {products.length} items
          {hasFilters && (
            <button onClick={clearFilters} className="label" style={{ marginLeft: 12, color: "var(--color-accent)", background: "none", border: 0, cursor: "pointer", padding: 0, textDecoration: "underline" }}>
              Clear filters
            </button>
          )}
        </span>

        {/* Sort */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto" }}>
          <label className="label" style={{ color: "var(--ink-faint)", whiteSpace: "nowrap" }}>Sort</label>
          <select value={sort} onChange={e => setSort(e.target.value as SortKey)}
            style={{ fontSize: "var(--step--1)", border: "var(--hair) solid var(--rule-firm)", borderRadius: "var(--radius)", padding: "7px 10px", background: "var(--paper)", color: "var(--ink)", cursor: "pointer", fontFamily: "inherit" }}>
            {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        {/* Grid/List toggle */}
        <div style={{ display: "flex", border: "var(--hair) solid var(--rule-firm)" }}>
          {(["grid", "list"] as const).map(v => (
            <button key={v} onClick={() => setView(v)} title={v} style={{ padding: "7px 10px", background: view === v ? "var(--paper-sunk)" : "transparent", border: 0, cursor: "pointer", display: "flex", alignItems: "center", color: view === v ? "var(--ink)" : "var(--ink-faint)" }}>
              {v === "list" ? (
                <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
              ) : (
                <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
                  <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
                </svg>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Products ── */}
      {filtered.length === 0 ? (
        <div style={{ border: "var(--hair) solid var(--rule-firm)", padding: "80px 24px", textAlign: "center", background: "var(--paper-raised)" }}>
          <p style={{ fontFamily: "var(--font-heading)", fontSize: "var(--step-2)", margin: "0 0 10px" }}>Nothing matches</p>
          <p style={{ fontSize: "var(--step--1)", color: "var(--ink-muted)", margin: "0 0 20px" }}>Try loosening a filter.</p>
          <button onClick={clearFilters} className="label on-dark" style={{ background: "var(--color-primary)", color: "var(--paper)", border: 0, padding: "12px 26px", cursor: "pointer" }}>
            Clear filters
          </button>
        </div>
      ) : view === "list" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {filtered.map(p => <ProductListItem key={p.id} product={p} />)}
        </div>
      ) : (
        <div className="product-grid">
          {filtered.map(p => <ProductCard key={p.id} product={p} />)}
        </div>
      )}

      {/* ── Filter Drawer ── */}
      {drawerOpen && (
        <div onClick={() => setDrawerOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(31,29,24,0.45)", zIndex: 200 }} />
      )}

      <div style={{
        position: "fixed", top: 0, left: 0, bottom: 0, width: 320, maxWidth: "90vw",
        background: "var(--paper)", zIndex: 201, borderRight: "2px solid var(--ink)",
        transform: drawerOpen ? "translateX(0)" : "translateX(-100%)",
        transition: "transform 0.28s cubic-bezier(0.4,0,0.2,1)",
        display: "flex", flexDirection: "column",
      }}>
        {/* Drawer header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "18px 20px", borderBottom: "var(--hair) solid var(--rule-firm)", flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontFamily: "var(--font-heading)", fontSize: "var(--step-2)", color: "var(--ink)", lineHeight: 1 }}>Filter</span>
            {filterCount > 0 && (
              <span className="label" style={{ color: "var(--color-accent)" }}>
                {filterCount} active
              </span>
            )}
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            {hasFilters && (
              <button onClick={clearFilters} className="label" style={{ color: "var(--color-accent)", background: "none", border: 0, cursor: "pointer" }}>
                Clear all
              </button>
            )}
            <button onClick={() => setDrawerOpen(false)} style={{ background: "none", border: 0, cursor: "pointer", color: "var(--ink-muted)", display: "flex", padding: 4 }}>
              <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Drawer content */}
        <div style={{ flex: 1, padding: "0 20px", overflowY: "auto" }}>

          {/* Category */}
          <FilterSection title="Category">
            {categories.map(cat => (
              <label key={cat} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", cursor: "pointer", fontSize: "var(--step--1)", color: selectedCategories.has(cat) ? "var(--color-accent)" : "var(--ink-body)", fontWeight: selectedCategories.has(cat) ? 700 : 400 }}>
                <input type="checkbox" checked={selectedCategories.has(cat)} onChange={() => toggleSet(selectedCategories, setSelectedCategories, cat)} style={{ accentColor: "var(--color-accent)", width: 14, height: 14 }} />
                {cat}
              </label>
            ))}
          </FilterSection>

          {/* Brand */}
          {brands.length > 1 && (
            <FilterSection title="Brand">
              {brands.map(brand => (
                <label key={brand} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", cursor: "pointer", fontSize: "var(--step--1)", color: selectedBrands.has(brand) ? "var(--color-accent)" : "var(--ink-body)", fontWeight: selectedBrands.has(brand) ? 700 : 400 }}>
                  <input type="checkbox" checked={selectedBrands.has(brand)} onChange={() => toggleSet(selectedBrands, setSelectedBrands, brand)} style={{ accentColor: "var(--color-accent)", width: 14, height: 14 }} />
                  {brand}
                </label>
              ))}
            </FilterSection>
          )}

          {/* Rating */}
          <FilterSection title="Customer Rating">
            {[4, 3, 2, 1].map(r => (
              <label key={r} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", cursor: "pointer", fontSize: "var(--step--1)", color: minRating === r ? "var(--color-accent)" : "var(--ink-body)", fontWeight: minRating === r ? 700 : 400 }}>
                <input type="radio" name="rating" checked={minRating === r} onChange={() => setMinRating(minRating === r ? 0 : r)} style={{ accentColor: "var(--color-accent)" }} />
                {"★".repeat(r)}{"☆".repeat(5 - r)} & Up
              </label>
            ))}
          </FilterSection>

          {/* Price */}
          <FilterSection title="Price">
            {PRICE_BUCKETS.map(([min, max, label]) => {
              const active = priceRange[0] === min && priceRange[1] === max;
              return (
                <label key={label} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", cursor: "pointer", fontSize: "var(--step--1)", color: active ? "var(--color-accent)" : "var(--ink-body)", fontWeight: active ? 700 : 400 }}>
                  <input type="radio" name="price" checked={active} onChange={() => setPriceRange(active ? [0, 99999] : [min, max])} style={{ accentColor: "var(--color-accent)" }} />
                  {label}
                </label>
              );
            })}
          </FilterSection>

        </div>

        {/* Drawer footer */}
        <div style={{ padding: "16px 20px", borderTop: "2px solid var(--ink)", flexShrink: 0, background: "var(--paper-raised)" }}>
          <button onClick={() => setDrawerOpen(false)} className="label on-dark" style={{ width: "100%", background: "var(--color-primary)", color: "var(--paper)", border: 0, padding: "14px", cursor: "pointer" }}>
            Show {filtered.length} {filtered.length === 1 ? "item" : "items"}
          </button>
        </div>
      </div>
    </div>
  );
}
