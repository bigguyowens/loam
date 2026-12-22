import Link from "next/link";
import { ProductImage } from "@/components/product-image";
import { getHomepageContent } from "@/app/actions/homepage";
import { query } from "@/lib/db";
import { getNavCategories } from "@/lib/nav";
import type { Product } from "@/lib/products";

const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

/* Catalogue numbers, seed-catalog style: No. 001, No. 002 ... */
const catNo = (i: number) => "No. " + String(i + 1).padStart(3, "0");

export default async function HomePage() {
  const CATEGORIES = await getNavCategories();
  const [cms, featuredProducts, countRows] = await Promise.all([
    getHomepageContent(),
    query<Product>(
      `SELECT id, name, slug, price, currency, image, brand, sku, unit, rating,
              rating_count AS "ratingCount", inventory, featured,
              category, subcategory, description, tags, gallery
       FROM products WHERE featured = true ORDER BY rating_count DESC LIMIT 6`
    ),
    query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM products`),
  ]);
  const productCount = countRows[0]?.c ?? 0;

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const hero       = cms.hero?.content           as any;
  const featDeals  = cms.featured_deals?.content as any;
  const valueProps = cms.value_props?.content    as any;
  /* eslint-enable @typescript-eslint/no-explicit-any */

  const heroEnabled  = cms.hero?.enabled           ?? true;
  const dealsEnabled = cms.featured_deals?.enabled ?? true;
  const valueEnabled = cms.value_props?.enabled    ?? true;

  return (
    <div style={{ background: "var(--paper)", color: "var(--ink)" }}>

      {/* ── Masthead ───────────────────────────────────────────────────── */}
      {heroEnabled && hero && (
        <header className="grain" style={{ borderBottom: "var(--hair) solid var(--rule-firm)" }}>
          <div className="wrap" style={{ paddingBlock: "var(--band)" }}>

            <div className="home-masthead">
              {/* Left: the statement */}
              <div>
                {hero.tag && (
                  <p className="label" style={{ marginBottom: 28 }}>
                    <span style={{ color: "var(--color-accent)" }}>❋</span>{" "}
                    {hero.tag}
                  </p>
                )}
                <h1 className="display" style={{ fontSize: "var(--step-5)" }}>
                  {hero.headline}
                </h1>
                <p style={{
                  fontSize: "var(--step-1)", lineHeight: 1.55, color: "var(--ink-body)",
                  maxWidth: "36ch", margin: "28px 0 0",
                }}>
                  {hero.subtext}
                </p>

                <div style={{ display: "flex", gap: 28, alignItems: "center", marginTop: 40, flexWrap: "wrap" }}>
                  <Link className="on-dark" href={hero.cta_link} style={{
                    background: "var(--color-primary)", color: "var(--paper)",
                    padding: "16px 34px", textDecoration: "none",
                    fontSize: "var(--step--1)", fontWeight: 700,
                    textTransform: "uppercase", letterSpacing: "var(--tracking-label)",
                  }}>
                    {hero.cta_text}
                  </Link>
                  <Link href="/categories" className="underlink label" style={{ color: "var(--ink)" }}>
                    Browse all {CATEGORIES.length} categories →
                  </Link>
                </div>
              </div>

              {/* Right: the index */}
              <aside>
                <p className="label" style={{ paddingBottom: 12, borderBottom: "var(--hair) solid var(--rule-firm)" }}>
                  Index
                </p>
                <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {CATEGORIES.map((cat, i) => (
                    <li key={cat.slug} style={{ borderBottom: "var(--hair) solid var(--rule)" }}>
                      <Link href={`/categories/${cat.slug}`} style={{
                        display: "grid", gridTemplateColumns: "3.5rem 1fr auto",
                        alignItems: "baseline", gap: 12,
                        padding: "15px 0", textDecoration: "none", color: "var(--ink)",
                      }}>
                        <span className="label" style={{ color: "var(--ink-faint)" }}>{catNo(i)}</span>
                        <span style={{ fontFamily: "var(--font-heading)", fontSize: "var(--step-1)" }}>
                          {cat.label}
                        </span>
                        <span className="label" style={{ color: "var(--ink-faint)" }}>
                          {cat.subs.length}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
                <p className="label" style={{ marginTop: 16, color: "var(--ink-faint)" }}>
                  {productCount} items in catalogue
                </p>
              </aside>
            </div>
          </div>
        </header>
      )}

      {/* ── Plates: featured products ──────────────────────────────────── */}
      {featuredProducts.length > 0 && (
        <section className="wrap" style={{ paddingBlock: "var(--band)" }}>
          <div style={{
            display: "flex", alignItems: "baseline", justifyContent: "space-between",
            gap: 16, paddingBottom: 18, borderBottom: "var(--hair) solid var(--rule-ink, var(--ink))",
            borderBottomColor: "var(--ink)", flexWrap: "wrap",
          }}>
            <h2 className="display" style={{ fontSize: "var(--step-3)" }}>Selected plates</h2>
            <Link href="/products" className="underlink label" style={{ color: "var(--ink)" }}>
              The whole catalogue →
            </Link>
          </div>

          <div className="home-plates">
            {featuredProducts.map((p, i) => (
              <article key={p.id} className="plate home-plate">
                <Link href={`/products/${p.slug}`} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
                  <div style={{
                    position: "relative", aspectRatio: "1 / 1",
                    borderBottom: "var(--hair) solid var(--rule)",
                    background: "var(--paper-sunk)",
                  }}>
                    <ProductImage src={p.image} alt={p.name} fill sizes="(max-width: 700px) 100vw, 33vw" />
                    <span className="label" style={{
                      position: "absolute", top: 12, left: 12,
                      color: "var(--ink-muted)",
                    }}>
                      {catNo(i)}
                    </span>
                  </div>

                  <div style={{ padding: "18px 20px 20px" }}>
                    <p className="label" style={{ marginBottom: 8 }}>{p.category}</p>
                    <h3 style={{
                      fontFamily: "var(--font-heading)", fontSize: "var(--step-2)",
                      lineHeight: 1.1, margin: "0 0 10px", letterSpacing: "var(--tracking-tight)",
                    }}>
                      {p.name}
                    </h3>
                    <p style={{
                      fontSize: "var(--step--1)", lineHeight: 1.5, color: "var(--ink-body)",
                      margin: "0 0 16px",
                      display: "-webkit-box", WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical" as const, overflow: "hidden",
                    }}>
                      {p.description}
                    </p>
                    <div style={{
                      display: "flex", alignItems: "baseline", justifyContent: "space-between",
                      paddingTop: 14, borderTop: "var(--hair) solid var(--rule)",
                    }}>
                      <span style={{ fontFamily: "var(--font-heading)", fontSize: "var(--step-1)" }}>
                        {money(Number(p.price))}
                      </span>
                      <span className="label" style={{ color: "var(--ink-faint)" }}>{p.unit}</span>
                    </div>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* ── Departments ────────────────────────────────────────────────── */}
      {dealsEnabled && featDeals?.deals?.length > 0 && (
        <section style={{ borderTop: "var(--hair) solid var(--rule-firm)", background: "var(--paper-sunk)" }}>
          <div className="wrap" style={{ paddingBlock: "var(--band)" }}>
            <h2 className="display" style={{ fontSize: "var(--step-3)", marginBottom: 32 }}>
              {featDeals.title}
            </h2>
            <div className="home-depts">
              {featDeals.deals.map((d: { label: string; badge: string; link: string }, i: number) => (
                <Link key={d.link} href={d.link} className="home-dept" style={{
                  textDecoration: "none", color: "var(--ink)",
                  borderTop: "2px solid var(--ink)",
                  paddingTop: 18, display: "block",
                }}>
                  <p className="label" style={{ color: "var(--ink-faint)", marginBottom: 14 }}>
                    {String(i + 1).padStart(2, "0")}
                  </p>
                  <h3 style={{
                    fontFamily: "var(--font-heading)", fontSize: "var(--step-2)",
                    lineHeight: 1.1, margin: "0 0 10px",
                  }}>
                    {d.label}
                  </h3>
                  <p className="label" style={{ color: "var(--color-accent)" }}>{d.badge}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Colophon ───────────────────────────────────────────────────── */}
      {valueEnabled && valueProps?.props?.length > 0 && (
        <section style={{ borderTop: "var(--hair) solid var(--rule-firm)" }}>
          <div className="wrap" style={{ paddingBlock: "var(--band)" }}>
            <div className="home-colophon">
              {valueProps.props.map((v: { icon: string; title: string; text: string }) => (
                <div key={v.title}>
                  <p style={{ fontSize: 22, margin: "0 0 14px", lineHeight: 1 }}>{v.icon}</p>
                  <h3 style={{
                    fontFamily: "var(--font-heading)", fontSize: "var(--step-1)",
                    margin: "0 0 8px", lineHeight: 1.2,
                  }}>
                    {v.title}
                  </h3>
                  <p style={{ fontSize: "var(--step--1)", lineHeight: 1.6, color: "var(--ink-body)", margin: 0 }}>
                    {v.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
