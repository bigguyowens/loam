'use client';

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/actions/auth";
import { AdminThemeToggle } from "./admin-theme-toggle";
import { useAdminTheme } from "./admin-theme-wrapper";
import type { SessionUser } from "@/lib/auth";

type NavItem =
  | { type: "link";      label: string; href: string; icon: string }
  | { type: "separator"; label?: string };

const NAV: NavItem[] = [
  { type: "link",      label: "Dashboard",     href: "/admin",              icon: "▦"  },
  { type: "separator" },
  { type: "link",      label: "Orders",        href: "/admin/orders",       icon: "📦" },
  { type: "link",      label: "Quotes",        href: "/admin/quotes",       icon: "📋" },
  { type: "link",      label: "Customers",     href: "/admin/customers",    icon: "👥" },
  { type: "separator" },
  { type: "link",      label: "Products",      href: "/admin/products",     icon: "🔧" },
  { type: "link",      label: "Categories",    href: "/admin/categories",   icon: "🗂️" },
  { type: "link",      label: "Reviews",       href: "/admin/reviews",      icon: "⭐" },
  { type: "separator" },
  { type: "link",      label: "Wishlists",     href: "/admin/wishlists",    icon: "♡"  },
  { type: "link",      label: "Promotions",    href: "/admin/promotions",   icon: "🎟️" },
  { type: "link",      label: "Contact Forms", href: "/admin/contact",      icon: "✉️"  },
  { type: "link",      label: "Returns",       href: "/admin/returns",     icon: "↩️"  },
  { type: "link",      label: "Payments",      href: "/admin/payments",     icon: "💳" },
  { type: "separator", label: "Content" },
  { type: "link",      label: "Theme",         href: "/admin/theme",        icon: "🎨" },
  { type: "link",      label: "Homepage",      href: "/admin/homepage",     icon: "🏠" },
  { type: "link",      label: "About Us",      href: "/admin/about",        icon: "🏢" },
  { type: "link",      label: "Contact Page",  href: "/admin/contact-cms",  icon: "📍" },
  { type: "link",      label: "Blog",          href: "/admin/blog",         icon: "📝" },
  { type: "link",      label: "FAQ",           href: "/admin/faq",          icon: "❓" },
  { type: "link",      label: "Locations",     href: "/admin/locations",    icon: "📍" },
  { type: "separator" },
  { type: "link",      label: "Error Logs",    href: "/admin/error-logs",   icon: "🔴" },
];

export function AdminSidebar({ session }: { session: SessionUser }) {
  const pathname = usePathname();
  const { sidebarOpen, closeSidebar } = useAdminTheme();

  return (
    <aside
      className={`on-dark admin-sidebar-wrap sidebar-drawer${sidebarOpen ? " open" : ""}`}
      style={{
        // NOT var(--ink). This element carries `on-dark`, which rebinds --ink
        // to --on-dark (#f7f4ed) for its subtree - including itself. Painting
        // the background with it produced a cream panel wearing light-on-dark
        // text tokens, so every inactive nav label rendered cream-on-cream and
        // the logo lost two of its three letters. --color-primary is dark in
        // every skin and is what the storefront's dark bands already use.
        width: 220, flexShrink: 0, background: "var(--color-primary)", minHeight: "100vh",
        display: "flex", flexDirection: "column", position: "sticky", top: 0, height: "100vh",
      }}
    >
      {/* Logo */}
      <div style={{ padding: "20px 16px", borderBottom: "1px solid var(--rule)" }}>
        <Link href="/admin" style={{ textDecoration: "none" }}>
          <p style={{ color: "var(--paper)", fontWeight: 800, fontSize: 16, margin: 0 }}>
            Lo<span style={{ color: "var(--color-accent)" }}>a</span>m
          </p>
          <p style={{ color: "var(--ad-muted)", fontSize: 11, margin: "2px 0 0", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Admin Panel
          </p>
        </Link>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: "12px 8px", overflowY: "auto" }}>
        {NAV.map((item, i) => {
          if (item.type === "separator") {
            return item.label
              ? (
                <div key={`sep-${i}`} style={{ padding: "14px 10px 4px" }}>
                  <span style={{ fontSize: 10, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--ink-body)" }}>{item.label}</span>
                </div>
              ) : (
                <div key={`sep-${i}`} style={{ height: 1, background: "var(--rule)", margin: "8px 10px" }} />
              );
          }
          const active = item.href === "/admin"
            ? pathname === "/admin"
            : pathname.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} onClick={closeSidebar} style={{
              display: "flex", alignItems: "center", gap: 10,
              padding: "9px 10px", borderRadius: "var(--radius)", marginBottom: 1,
              textDecoration: "none", fontSize: 13, fontWeight: 600,
              background: active ? "rgba(245,199,0,0.15)" : "transparent",
              color: active ? "var(--color-accent)" : "var(--ink-faint)",
              transition: "all 0.15s",
            }}>
              <span style={{ fontSize: 14 }}>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div style={{ padding: "12px 8px", borderTop: "1px solid var(--rule)" }}>
        <Link href="/" style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: "var(--radius)", textDecoration: "none", color: "var(--ad-muted)", fontSize: 12, marginBottom: 4 }}>
          ← Back to Site
        </Link>
        <AdminThemeToggle />
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px" }}>
          <div style={{ width: 28, height: 28, borderRadius: "var(--radius)", background: "var(--color-accent)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink)", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
            {session.firstName[0]}{session.lastName[0]}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* --rule is a hairline border colour: inside on-dark it is cream
                at 18% opacity, which is invisible as text. --ink-body is the
                token meant for this and rebinds to a legible light value. */}
            <p style={{ color: "var(--ink-body)", fontSize: 12, fontWeight: 600, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {session.firstName} {session.lastName}
            </p>
          </div>
          {/* An admin leaving the dashboard expects the login page. */}
          <form action={logoutAction.bind(null, "/login")}>
            <button type="submit" title="Sign out" style={{ background: "none", border: "none", color: "var(--ad-muted)", cursor: "pointer", fontSize: 14, padding: 0 }}>⏻</button>
          </form>
        </div>
      </div>
    </aside>
  );
}
