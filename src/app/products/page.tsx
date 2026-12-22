import { getNavCategories } from "@/lib/nav";
import { ProductsClient } from "@/components/products-client";
import { getProducts } from "@/lib/products";
import Link from "next/link";

export default async function ProductsPage() {
  const CATEGORIES = await getNavCategories();
  const products = await getProducts();
  const categories = [...new Set(products.map(p => p.category))].sort();

  return (
    <div style={{ minHeight: "100vh", background: "var(--paper)", color: "var(--ink)" }}>

      {/* Page head */}
      <header className="grain" style={{ borderBottom: "var(--hair) solid var(--rule-firm)" }}>
        <div className="wrap" style={{ paddingBlock: "clamp(2rem, 5vw, 3.5rem)" }}>
          <p className="label" style={{ marginBottom: 14 }}>The catalogue</p>
          <h1 className="display" style={{ fontSize: "var(--step-4)", marginBottom: 14 }}>
            Everything we grow
          </h1>
          <p className="label" style={{ color: "var(--ink-faint)" }}>
            {products.length} items · {CATEGORIES.length} categories
          </p>
        </div>
      </header>

      <main className="wrap" style={{ paddingBlock: "clamp(1.75rem, 4vw, 2.75rem)" }}>

        {/* Departments index */}
        <section style={{ marginBottom: "clamp(1.75rem, 4vw, 2.75rem)" }}>
          <div style={{
            display: "flex", alignItems: "baseline", justifyContent: "space-between",
            gap: 16, paddingBottom: 14, marginBottom: 18,
            borderBottom: "var(--hair) solid var(--ink)", flexWrap: "wrap",
          }}>
            <h2 className="display" style={{ fontSize: "var(--step-2)" }}>By department</h2>
            <Link href="/categories" className="underlink label" style={{ color: "var(--ink)" }}>
              All categories →
            </Link>
          </div>

          <div className="dept-index">
            {CATEGORIES.map((cat, i) => (
              <Link key={cat.slug} href={`/categories/${cat.slug}`} className="dept-chip" style={{
                textDecoration: "none", color: "var(--ink)",
                borderTop: "2px solid var(--ink)", paddingTop: 12, display: "block",
              }}>
                <span className="label" style={{ color: "var(--ink-faint)" }}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span style={{
                  display: "block", fontFamily: "var(--font-heading)",
                  fontSize: "var(--step-1)", lineHeight: 1.15, marginTop: 6,
                }}>
                  {cat.label}
                </span>
              </Link>
            ))}
          </div>
        </section>

        <ProductsClient products={products} categories={categories} />
      </main>
    </div>
  );
}
