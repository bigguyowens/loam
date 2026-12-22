import Link from "next/link";
import type { NavCategory } from "@/lib/nav";

const STATIC_LINKS: Record<string, { label: string; href: string }[]> = {
  "Company": [
    { label: "About",     href: "/about"     },
    { label: "Contact",   href: "/contact"   },
    { label: "Journal",   href: "/blog"      },
    { label: "Locations", href: "/locations" },
    { label: "Privacy",   href: "/privacy"   },
  ],
  "Support": [
    { label: "Order history", href: "/account/orders" },
    { label: "Returns",       href: "/returns"        },
    { label: "FAQs",          href: "/faq"            },
  ],
};

export function Footer({ categories = [] }: { categories?: NavCategory[] }) {
  const shop = categories.slice(0, 6).map(c => ({
    label: c.label, href: `/categories/${c.slug}`,
  }));

  const columns: [string, { label: string; href: string }[]][] = [
    ...(shop.length ? [["Catalogue", shop] as [string, typeof shop]] : []),
    ...Object.entries(STATIC_LINKS),
  ];

  return (
    <footer style={{
      background: "var(--paper)",
      color: "var(--ink)",
      borderTop: "2px solid var(--ink)",
    }}>
      <div className="wrap" style={{ paddingBlock: "clamp(2.5rem, 6vw, 4.5rem)" }}>
        <div className="ftr-grid">

          {/* Colophon */}
          <div>
            <p style={{
              fontFamily: "var(--font-heading)", fontSize: "1.75rem",
              letterSpacing: "var(--tracking-tight)", margin: "0 0 14px", lineHeight: 1,
            }}>
              Lo<span style={{ color: "var(--color-accent)" }}>a</span>m
            </p>
            <p style={{
              fontSize: "var(--step--1)", lineHeight: 1.6,
              color: "var(--ink-body)", maxWidth: "30ch", margin: "0 0 18px",
            }}>
              Things that grow, and what they grow in. Grown and packed by
              people who garden.
            </p>
            <p className="label" style={{ color: "var(--ink-faint)" }}>
              Next.js · PostgreSQL · Self-hosted
            </p>
          </div>

          {/* Link columns */}
          {columns.map(([heading, links]) => (
            <div key={heading}>
              <p className="label" style={{
                paddingBottom: 10, marginBottom: 14,
                borderBottom: "var(--hair) solid var(--rule-firm)",
              }}>
                {heading}
              </p>
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 9 }}>
                {links.map(link => (
                  <li key={link.href}>
                    <Link href={link.href} className="underlink"
                      style={{ fontSize: "var(--step--1)", color: "var(--ink-body)" }}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div style={{
          marginTop: "clamp(2rem, 5vw, 3.5rem)", paddingTop: 18,
          borderTop: "var(--hair) solid var(--rule)",
          display: "flex", flexWrap: "wrap", gap: 12,
          alignItems: "center", justifyContent: "space-between",
        }}>
          <span className="label" style={{ color: "var(--ink-faint)" }}>
            © {new Date().getFullYear()} Loam — a demo store
          </span>
          <Link href="/privacy" className="underlink label" style={{ color: "var(--ink-faint)" }}>
            Privacy
          </Link>
        </div>
      </div>
    </footer>
  );
}
