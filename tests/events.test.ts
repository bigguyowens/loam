/**
 * Conversion funnel: bot filtering, visitor hashing, and the stage counts
 * the dashboard reads.
 *
 * The hashing tests are the ones that matter most. If visitorHash stops
 * varying with the IP, every shopper collapses into one visitor and the
 * funnel silently reports a conversion rate of ~100%. That failure looks
 * like good news, which is exactly why it needs a test.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";

const ctx = vi.hoisted(() => ({
  reqHeaders: new Headers(),
}));

vi.mock("next/headers", () => ({
  headers: async () => ctx.reqHeaders,
}));

import { isBot, visitorHash, recordEvent } from "@/lib/events";
import { query } from "@/lib/db";

const TAG = "loamtest-funnel";

function setRequest(ip: string, ua: string, header = "cf-connecting-ip") {
  ctx.reqHeaders = new Headers({ [header]: ip, "user-agent": ua });
}

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SAFARI_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 " +
  "(KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

beforeAll(async () => {
  process.env.JWT_SECRET ??= "test-secret-not-a-real-one";
  await query(`DELETE FROM store_events WHERE product_id LIKE $1`, [TAG + "%"]);
});

afterAll(async () => {
  await query(`DELETE FROM store_events WHERE product_id LIKE $1`, [TAG + "%"]);
});

describe("isBot", () => {
  it("lets real browsers through", () => {
    expect(isBot(CHROME)).toBe(false);
    expect(isBot(SAFARI_IOS)).toBe(false);
  });

  it("blocks crawlers, scrapers and headless tooling", () => {
    const bots = [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
      "Mozilla/5.0 (compatible; GPTBot/1.0; +https://openai.com/gptbot)",
      "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)",
      "curl/8.4.0",
      "python-requests/2.31.0",
      "Go-http-client/2.0",
      "HeadlessChrome/120.0.0.0",
      "facebookexternalhit/1.1",
    ];
    for (const ua of bots) expect(isBot(ua), ua).toBe(true);
  });

  it("treats a missing or stub user agent as a bot", () => {
    expect(isBot(null)).toBe(true);
    expect(isBot(undefined)).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot("x")).toBe(true);
  });
});

describe("visitorHash", () => {
  const day = new Date("2026-06-15T12:00:00Z");

  it("is stable for the same visitor on the same day", () => {
    expect(visitorHash("203.0.113.9", CHROME, day))
      .toBe(visitorHash("203.0.113.9", CHROME, day));
  });

  it("separates different IPs", () => {
    expect(visitorHash("203.0.113.9", CHROME, day))
      .not.toBe(visitorHash("203.0.113.10", CHROME, day));
  });

  it("separates different user agents", () => {
    expect(visitorHash("203.0.113.9", CHROME, day))
      .not.toBe(visitorHash("203.0.113.9", SAFARI_IOS, day));
  });

  it("rotates across the UTC day boundary", () => {
    const before = new Date("2026-06-15T23:59:59Z");
    const after  = new Date("2026-06-16T00:00:01Z");
    expect(visitorHash("203.0.113.9", CHROME, before))
      .not.toBe(visitorHash("203.0.113.9", CHROME, after));
  });

  it("stores no raw address — the hash leaks neither IP nor UA", () => {
    const h = visitorHash("203.0.113.9", CHROME, day);
    expect(h).not.toContain("203.0.113");
    expect(h).not.toContain("Chrome");
    expect(h).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("recordEvent", () => {
  it("writes a row for a real browser", async () => {
    setRequest("198.51.100.4", CHROME);
    const ok = await recordEvent("product_view", { productId: TAG + "-a" });
    expect(ok).toBe(true);

    const rows = await query<{ event: string; visitor_id: string; user_id: number | null }>(
      `SELECT event, visitor_id, user_id FROM store_events WHERE product_id = $1`,
      [TAG + "-a"],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].event).toBe("product_view");
    expect(rows[0].user_id).toBeNull();          // anonymous is allowed - the whole point
    expect(rows[0].visitor_id).toMatch(/^[0-9a-f]{32}$/);
  });

  it("writes nothing for a crawler", async () => {
    setRequest("198.51.100.5", "Mozilla/5.0 (compatible; Googlebot/2.1)");
    const ok = await recordEvent("product_view", { productId: TAG + "-bot" });
    expect(ok).toBe(false);

    const rows = await query(
      `SELECT 1 FROM store_events WHERE product_id = $1`, [TAG + "-bot"],
    );
    expect(rows).toHaveLength(0);
  });

  it("reads the client IP from the proxy header, not the socket", async () => {
    // Behind a tunnel every request shares a socket address. If the real IP
    // is not read from the forwarded header, all of these collapse into one
    // visitor and the funnel reports nonsense.
    setRequest("198.51.100.11", CHROME, "x-forwarded-for");
    await recordEvent("product_view", { productId: TAG + "-x1" });

    ctx.reqHeaders = new Headers({
      "x-forwarded-for": "198.51.100.12, 10.0.0.1, 10.0.0.2",
      "user-agent": CHROME,
    });
    await recordEvent("product_view", { productId: TAG + "-x2" });

    const rows = await query<{ visitor_id: string }>(
      `SELECT visitor_id FROM store_events WHERE product_id IN ($1, $2)`,
      [TAG + "-x1", TAG + "-x2"],
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].visitor_id).not.toBe(rows[1].visitor_id);
  });

  it("never throws, even when the insert fails", async () => {
    setRequest("198.51.100.6", CHROME);
    // value_cents is an integer column; a wildly out-of-range value makes
    // Postgres reject the row. The call must still resolve, not reject.
    await expect(
      recordEvent("order_placed", { productId: TAG + "-bad", valueCents: 9e18 }),
    ).resolves.toBe(false);
  });
});

describe("funnel counts", () => {
  it("counts distinct visitors per stage, not events", async () => {
    // one visitor, three product views, one order
    setRequest("198.51.100.20", CHROME);
    await recordEvent("product_view", { productId: TAG + "-f1" });
    await recordEvent("product_view", { productId: TAG + "-f2" });
    await recordEvent("product_view", { productId: TAG + "-f3" });
    await recordEvent("order_placed", { productId: TAG + "-f4", valueCents: 1234 });

    // a second visitor who only looked
    setRequest("198.51.100.21", CHROME);
    await recordEvent("product_view", { productId: TAG + "-f5" });

    const rows = await query<{ viewed: number; purchased: number }>(`
      SELECT
        COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'product_view')::int AS viewed,
        COUNT(DISTINCT visitor_id) FILTER (WHERE event = 'order_placed')::int AS purchased
      FROM store_events
      WHERE product_id LIKE $1
    `, [TAG + "-f%"]);

    // two people looked, one bought - not "four views, one order"
    expect(rows[0].viewed).toBe(2);
    expect(rows[0].purchased).toBe(1);
  });
});
