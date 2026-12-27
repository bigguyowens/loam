/**
 * Tripwires for components that must be mounted on a page.
 *
 * Be clear about what these are: they read source text, not a rendered
 * page. That is a weaker test than rendering, and it is here because the
 * pages in question are async server components that query Postgres and call
 * next/navigation - rendering them properly needs an end-to-end harness this
 * project does not have yet.
 *
 * What they do buy is coverage of the exact regression that shipped twice:
 * a side-effect component quietly removed, or wrapped in a condition that
 * excludes the very visitors it exists to measure. A rename will fail these
 * tests; that is the intended cost, and the fix is to update the test in the
 * same commit as the rename.
 *
 * When an e2e harness exists, delete this file and assert on real traffic.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

const PRODUCT_PAGE = "src/app/products/[slug]/page.tsx";
const CONFIRM_PAGE = "src/app/order-confirmation/[id]/page.tsx";

describe("funnel tracker on the product page", () => {
  const src = read(PRODUCT_PAGE);

  it("is rendered at all", () => {
    expect(src).toMatch(/<RecentlyViewedTracker/);
  });

  it("is NOT gated on a session", () => {
    // The original bug, exactly: `{session && <RecentlyViewedTracker ... />}`
    // meant only signed-in shoppers were counted, so the top of the funnel
    // was empty for the anonymous visitors it was built to measure.
    expect(src).not.toMatch(/session\s*(\?\?|&&|\?)[^<]*<RecentlyViewedTracker/);
  });

  it("is not inside any conditional block on its own line", () => {
    const line = src.split("\n").find(l => l.includes("<RecentlyViewedTracker"));
    expect(line).toBeDefined();
    // A bare `<RecentlyViewedTracker ... />` with no `&&`, `?` or `:` ahead
    // of it on the line. Catches the gate coming back in any form.
    expect(line!).not.toMatch(/&&|\?|:/);
  });
});

describe("cart clearing on the confirmation page", () => {
  const src = read(CONFIRM_PAGE);

  it("renders ClearCartOnPaid", () => {
    expect(src).toMatch(/<ClearCartOnPaid/);
  });

  it("gates it on the paid marker, so an old receipt cannot wipe a live cart", () => {
    // The inverse risk to the one above: here the condition is the safety
    // feature, and losing it would clear carts on every visit to an old
    // order-confirmation URL.
    expect(src).toMatch(/paid\s*===\s*["']1["'][^<]*<ClearCartOnPaid/);
  });

  it("reads the marker from searchParams", () => {
    expect(src).toMatch(/searchParams/);
  });
});

describe("the order flow sends shoppers back with the marker", () => {
  const src = read("src/app/actions/orders.ts");

  it("appends ?paid=1 to the return URL", () => {
    expect(src).toMatch(/order-confirmation\/\$\{orderId\}\?paid=1/);
  });

  it("uses that same URL for both hosted and embedded checkout", () => {
    // Both branches must come back to the marker, or the embedded path
    // leaves the cart full after a successful payment.
    expect(src).toMatch(/successUrl:\s*back/);
    expect(src).toMatch(/returnUrl:\s*back/);
  });
});
