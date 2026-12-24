import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { Footer } from "@/components/footer";
import { ConsentBanner } from "@/components/consent-banner";
import { Header } from "@/components/header";
import { SiteChrome, SiteFooter } from "@/components/site-chrome";
import { CartProvider } from "@/context/cart-context";
import { CartDrawer } from "@/components/cart-drawer";
import { ErrorBoundary } from "@/components/error-boundary";
import { getSession } from "@/lib/auth";
import type { SessionUser } from "@/lib/auth";
import { getSiteTheme } from "@/app/actions/theme";
import { getNavCategories } from "@/lib/nav";
import { getHeaderCMS } from "@/app/actions/header-cms";
import { HEADING_FONTS, BODY_FONTS } from "@/lib/theme-config";
import { DemoBar } from "@/components/demo-bar";
import { SKIN_FONTS } from "@/lib/skins";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Loam",
  description: "A self-hosted ecommerce starter built on Next.js and Postgres.",
};

function buildGoogleFontsUrl(
  headingFont: string,
  bodyFont: string,
  extra: string[] = [],
): string | null {
  const families: string[] = [];
  const push = (name: string) => {
    const def = HEADING_FONTS.find(f => f.value === name) ?? BODY_FONTS.find(f => f.value === name);
    if (def?.google && !families.includes(def.google)) families.push(def.google);
  };
  push(headingFont);
  push(bodyFont);
  // In demo mode every skin's typefaces must be present up front, or
  // switching skins falls back to a system font until a reload.
  extra.forEach(push);
  if (!families.length) return null;
  return `https://fonts.googleapis.com/css2?${families.map(f => `family=${f}`).join("&")}&display=swap`;
}

function darken(hex: string, amount = 15): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = Math.max(0, (n >> 16) - amount);
  const g = Math.max(0, ((n >> 8) & 0xff) - amount);
  const b = Math.max(0, (n & 0xff) - amount);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

// Read at request time, not build time, so one image can serve both the
// public demo and a real install. NEXT_PUBLIC_ would bake it in.
const demoMode = process.env.DEMO_MODE === "true";
const REPO_URL = process.env.REPO_URL ?? "https://github.com/bigguyowens/loam";
const PROJECT_URL = process.env.PROJECT_URL ?? "https://loam.treemud.dev";

// Optional, opt-in analytics. Both are unset by default, so a fresh install
// of Loam sends nothing to anyone - you have to name your own endpoint. Any
// tool using the script + data-website-id shape works (Umami, Plausible...).
const ANALYTICS_SCRIPT_URL = process.env.ANALYTICS_SCRIPT_URL;
const ANALYTICS_WEBSITE_ID = process.env.ANALYTICS_WEBSITE_ID;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [session, theme, navCategories, chrome] = await Promise.all([
    getSession(),
    getSiteTheme(),
    getNavCategories(),
    getHeaderCMS(),
  ]) as [SessionUser | null, Awaited<ReturnType<typeof getSiteTheme>>,
         Awaited<ReturnType<typeof getNavCategories>>,
         Awaited<ReturnType<typeof getHeaderCMS>>];

  const googleFontsUrl = buildGoogleFontsUrl(
    theme.heading_font,
    theme.body_font,
    demoMode ? SKIN_FONTS : [],
  );
  const headingStack  = theme.heading_font === "Geist" ? "var(--font-geist-sans), sans-serif" : `'${theme.heading_font}', sans-serif`;
  const bodyStack     = theme.body_font    === "Geist" ? "var(--font-geist-sans), sans-serif" : `'${theme.body_font}', sans-serif`;

  const themeCSS = `
    :root {
      --color-primary:       ${theme.color_primary};
      --color-primary-hover: ${darken(theme.color_primary)};
      --color-accent:        ${theme.color_accent};
      --color-accent-hover:  ${darken(theme.color_accent)};
      --color-background:    ${theme.color_background};
      --color-foreground:    ${theme.color_foreground};
      --font-heading:        ${headingStack};
      --font-body:           ${bodyStack};
    }
    h1, h2, h3, h4, h5, h6 { font-family: var(--font-heading); }
    body { font-family: var(--font-body); }
  `.trim();

  return (
    <html lang="en">
      <head>
        {googleFontsUrl && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
            <link rel="stylesheet" href={googleFontsUrl} />
          </>
        )}
        <style dangerouslySetInnerHTML={{ __html: themeCSS }} />
        {ANALYTICS_SCRIPT_URL && ANALYTICS_WEBSITE_ID && (
          <script
            defer
            src={ANALYTICS_SCRIPT_URL}
            data-website-id={ANALYTICS_WEBSITE_ID}
          />
        )}
      </head>
      <body className={`${geistSans.variable} antialiased`}>
        <CartProvider isLoggedIn={!!session}>
          <ErrorBoundary>
            {demoMode && <DemoBar repoUrl={REPO_URL} projectUrl={PROJECT_URL} />}
            <SiteChrome session={session} categories={navCategories} chrome={chrome} />
            {children}
            <SiteFooter categories={navCategories} />
            <CartDrawer />
            <ConsentBanner isLoggedIn={!!session} />
          </ErrorBoundary>
        </CartProvider>
      </body>
    </html>
  );
}
