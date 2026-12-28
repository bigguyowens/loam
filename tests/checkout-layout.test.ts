/**
 * The operator's choice of checkout layout, and the two places it can be
 * silently lost.
 *
 * Adding a third layout meant touching code that had been written as a
 * two-way ternary - "embedded, else redirect". Left alone, every one of
 * those would have quietly collapsed single_page back to redirect, and the
 * symptom would have been an operator selecting single page, saving, and
 * finding redirect still in effect with no error anywhere.
 */

import { describe, it, expect, afterEach } from "vitest";
import { query } from "@/lib/db";
import { getPaymentConfig, uiNeedsPublishableKey, type CheckoutUi } from "@/lib/payments";

const LAYOUTS: CheckoutUi[] = ["redirect", "embedded", "single_page"];

afterEach(async () => {
  await query(`UPDATE payment_settings SET checkout_ui = 'redirect' WHERE id = 1`);
});

describe("which layouts need Stripe.js in the browser", () => {
  it("both inline layouts need a publishable key", () => {
    expect(uiNeedsPublishableKey("single_page")).toBe(true);
    expect(uiNeedsPublishableKey("embedded")).toBe(true);
  });

  it("redirect does not - that is why it is the fallback", () => {
    expect(uiNeedsPublishableKey("redirect")).toBe(false);
  });
});

describe("the stored value survives a round trip", () => {
  for (const layout of LAYOUTS) {
    it(`reads back ${layout} unchanged`, async () => {
      await query(`UPDATE payment_settings SET checkout_ui = $1 WHERE id = 1`, [layout]);
      const cfg = await getPaymentConfig();
      expect(cfg.checkoutUi).toBe(layout);
    });
  }

  it("falls back to redirect for a value it does not recognise", async () => {
    // A hand-edited database, or a column written by an older build.
    await query(`UPDATE payment_settings SET checkout_ui = 'nonsense' WHERE id = 1`);
    const cfg = await getPaymentConfig();
    expect(cfg.checkoutUi).toBe("redirect");
  });

  it("cannot be null in the first place", async () => {
    // coerceUi handles null anyway, because getPaymentConfig also runs when
    // there is no settings row at all - on a store that has not re-run
    // setup, readRow returns null and every field is undefined. Within an
    // existing row, though, the schema is the guarantee, and this asserts
    // it rather than leaving the defensive branch looking like the only
    // thing standing between the store and a null layout.
    const [col] = await query<{ is_nullable: string }>(
      `SELECT is_nullable FROM information_schema.columns
        WHERE table_name = 'payment_settings' AND column_name = 'checkout_ui'`);
    expect(col.is_nullable).toBe("NO");
  });
});
