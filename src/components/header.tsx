'use client';

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import type { SessionUser } from "@/lib/auth";
import type { NavCategory } from "@/lib/nav";
import type { HeaderCMS } from "@/app/actions/header-cms";
import { useCart } from "@/context/cart-context";
import { HeaderSearch } from "@/components/header-search";
import { WishlistNavIcon } from "@/components/wishlist-nav-icon";
import { logoutAction } from "@/app/actions/auth";

export function Header({ session, categories = [], chrome }: {
  session: SessionUser | null;
  categories?: NavCategory[];
  chrome?: HeaderCMS;
}) {
  const { itemCount, openDrawer } = useCart();
  const [navOpen, setNavOpen]       = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  // close the index dropdown on an outside click or Escape
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setNavOpen(false);
    }
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") { setNavOpen(false); setMobileOpen(false); } }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const utilLink: React.CSSProperties = {
    color: "var(--ink-muted)", textDecoration: "none",
    fontSize: "var(--step--2)", fontWeight: 700,
    textTransform: "uppercase", letterSpacing: "var(--tracking-label)",
  };

  return (
    <header
      ref={headerRef}
      style={{
        position: "sticky", top: 0, zIndex: 40,
        background: "var(--paper)",
        borderBottom: "var(--hair) solid var(--rule-firm)",
      }}
    >
      {/* Utility rule */}
      <div style={{ borderBottom: "var(--hair) solid var(--rule)" }}>
        <div className="wrap" style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          gap: 16, paddingBlock: 8,
        }}>
          <span className="label">{chrome?.promo_bar?.text ?? ""}</span>
          {/* alignItems matters now that one of these is a button rather
              than a link: without it the baseline drifts. */}
          <nav style={{ display: "flex", alignItems: "center", gap: 20 }} className="hdr-util">
            {session ? (
              <>
                {/* A bare first name here reads as one more nav item -
                    "MICHAEL  ORDERS  CONTACT" tells a shopper nothing about
                    whether they are signed in. Say it, and give them the way
                    back out: signing out previously meant finding the
                    account dashboard first. */}
                <Link href="/account" style={{ ...utilLink, color: "var(--ink-body)" }}>
                  <span style={{ fontWeight: 400, color: "var(--ink-faint)" }}>Signed in · </span>
                  {session.firstName}
                </Link>
                <Link href="/account/orders" style={utilLink}>Orders</Link>
                <form action={logoutAction.bind(null, "/")} style={{ display: "contents" }}>
                  {/* No `font: inherit` here. It is a shorthand, so it resets
                      size, weight, family and line-height in one go - which
                      undid everything utilLink had just set and rendered this
                      at body size next to its neighbours. Set the two
                      properties a button does not inherit, and nothing else. */}
                  <button type="submit" style={{
                    ...utilLink,
                    fontFamily: "inherit", lineHeight: "inherit",
                    background: "none", border: "none", padding: 0, margin: 0,
                    cursor: "pointer",
                  }}>
                    Sign out
                  </button>
                </form>
              </>
            ) : (
              <>
                <Link href="/login" style={utilLink}>Sign in</Link>
                <Link href="/register" style={utilLink}>Register</Link>
              </>
            )}
            <Link href="/contact" style={utilLink}>Contact</Link>
          </nav>
        </div>
      </div>

      {/* Masthead row */}
      <div className="wrap hdr-main" style={{ paddingBlock: 18 }}>
        <Link href="/" style={{
          fontFamily: "var(--font-heading)", fontSize: "1.75rem",
          letterSpacing: "var(--tracking-tight)", color: "var(--ink)",
          textDecoration: "none", lineHeight: 1,
        }}>
          Lo<span style={{ color: "var(--color-accent)" }}>a</span>m
        </Link>

        <div className="hdr-search"><HeaderSearch /></div>

        <div style={{ display: "flex", alignItems: "center", gap: 18, justifySelf: "end" }}>
          <button
            onClick={() => setNavOpen(o => !o)}
            aria-expanded={navOpen}
            className="hdr-index-btn"
            style={{
              background: "none", border: 0, cursor: "pointer", padding: 0,
              color: navOpen ? "var(--color-accent)" : "var(--ink)",
              fontSize: "var(--step--2)", fontWeight: 700,
              textTransform: "uppercase", letterSpacing: "var(--tracking-label)",
            }}
          >
            Index {navOpen ? "−" : "+"}
          </button>

          {session && <WishlistNavIcon />}

          <button onClick={openDrawer} style={{
            background: "none", border: 0, cursor: "pointer", padding: 0,
            color: "var(--ink)", fontSize: "var(--step--2)", fontWeight: 700,
            textTransform: "uppercase", letterSpacing: "var(--tracking-label)",
          }}>
            Cart{itemCount > 0 && ` (${itemCount})`}
          </button>

          <button
            onClick={() => setMobileOpen(o => !o)}
            aria-label="Menu"
            className="hdr-burger"
            style={{ background: "none", border: 0, cursor: "pointer", padding: 0, color: "var(--ink)" }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d={mobileOpen ? "M6 18L18 6M6 6l12 12" : "M4 7h16M4 12h16M4 17h16"} />
            </svg>
          </button>
        </div>
      </div>

      {/* Index dropdown - the whole catalogue, laid out as a contents page */}
      {navOpen && categories.length > 0 && (
        <div style={{
          borderTop: "var(--hair) solid var(--rule-firm)",
          background: "var(--paper-raised)",
        }}>
          <div className="wrap hdr-index" style={{ paddingBlock: 32 }}>
            {categories.map((cat, i) => (
              <div key={cat.slug}>
                <Link
                  href={`/categories/${cat.slug}`}
                  onClick={() => setNavOpen(false)}
                  style={{
                    display: "block", textDecoration: "none", color: "var(--ink)",
                    borderTop: "2px solid var(--ink)", paddingTop: 12, marginBottom: 12,
                  }}
                >
                  <span className="label" style={{ color: "var(--ink-faint)" }}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span style={{
                    display: "block", fontFamily: "var(--font-heading)",
                    fontSize: "var(--step-1)", marginTop: 6, lineHeight: 1.1,
                  }}>
                    {cat.label}
                  </span>
                </Link>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 7 }}>
                  {cat.subs.map(sub => (
                    <li key={sub.slug}>
                      <Link
                        href={`/categories/${cat.slug}?sub=${sub.slug}`}
                        onClick={() => setNavOpen(false)}
                        className="underlink"
                        style={{ fontSize: "var(--step--1)", color: "var(--ink-body)" }}
                      >
                        {sub.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="hdr-mobile" style={{
          borderTop: "var(--hair) solid var(--rule-firm)",
          background: "var(--paper-raised)",
        }}>
          <div className="wrap" style={{ paddingBlock: 20 }}>
            <div style={{ marginBottom: 18 }}><HeaderSearch /></div>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {categories.map(cat => (
                <li key={cat.slug} style={{ borderBottom: "var(--hair) solid var(--rule)" }}>
                  <Link
                    href={`/categories/${cat.slug}`}
                    onClick={() => setMobileOpen(false)}
                    style={{
                      display: "block", padding: "14px 0", textDecoration: "none",
                      color: "var(--ink)", fontFamily: "var(--font-heading)",
                      fontSize: "var(--step-1)",
                    }}
                  >
                    {cat.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </header>
  );
}
