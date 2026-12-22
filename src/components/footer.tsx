import Link from "next/link";
import type { NavCategory } from "@/lib/nav";

const STATIC_LINKS: Record<string, { label: string; href: string }[]> = {
  "Company": [
    { label: "About",            href: "/about"     },
    { label: "Contact",          href: "/contact"   },
    { label: "Journal",          href: "/blog"      },
    { label: "Locations",        href: "/locations" },
    { label: "Privacy",          href: "/privacy"   },
  ],
  "Support": [
    { label: "Order History",    href: "/account/orders" },
    { label: "Returns",          href: "/returns"        },
    { label: "FAQs",             href: "/faq"            },
  ],
};

export function Footer({ categories = [] }: { categories?: NavCategory[] }) {
  const shopLinks = categories.slice(0, 6).map(c => ({
    label: c.label,
    href: `/categories/${c.slug}`,
  }));

  const columns: [string, { label: string; href: string }[]][] = [
    ...(shopLinks.length ? [["Shop", shopLinks] as [string, typeof shopLinks]] : []),
    ...Object.entries(STATIC_LINKS),
  ];

  return (
    <footer style={{ background: "var(--color-primary)", color: "#fff" }}>
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="footer-grid grid gap-8 sm:grid-cols-2 lg:grid-cols-4">

          {/* Brand column */}
          <div className="footer-brand space-y-3">
            <div className="text-xl font-bold tracking-tight">
              Lo<span style={{ color: "var(--color-accent)" }}>a</span>m
            </div>
            <p className="text-sm text-white/60 max-w-xs">
              Things that grow, and what they grow in. Grown and packed by people who garden.
            </p>
            <p className="text-xs text-white/40 uppercase tracking-widest">
              Next.js · PostgreSQL · Self-hosted
            </p>
          </div>

          {/* Link columns */}
          {columns.map(([heading, links]) => (
            <div key={heading}>
              <p className="mb-3 text-xs font-bold uppercase tracking-widest text-white/50">{heading}</p>
              <ul className="space-y-2">
                {links.map(link => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-sm text-white/70 hover:text-white transition-colors">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/40">
          <span>© {new Date().getFullYear()} Loam. A demo store.</span>
          <div className="flex gap-4">
            <Link href="/privacy" className="hover:text-white/70">Privacy</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
