/**
 * The conversion funnel.
 *
 * Loam records four things its own server already handles - a product being
 * viewed, added to a cart, a checkout being started, and an order being
 * placed - so the admin dashboard can show a conversion rate. Before this,
 * the only browsing table was `product_views`, which is `user_id NOT NULL`
 * and therefore blind to anonymous traffic, which is most traffic.
 *
 * Three things this deliberately does NOT do:
 *
 *   1. No cookie and no localStorage. A visitor is a truncated SHA-256 of a
 *      daily-rotating salt plus their IP and user agent. Nothing is written
 *      to their device, and the same person hashes differently tomorrow.
 *      Daily uniques are therefore accurate and cross-day identity is
 *      impossible by construction - a trade made on purpose, because it
 *      means a store running Loam owes nobody a consent banner for this.
 *
 *   2. No raw IP or user agent is stored. They go into the hash and are
 *      discarded.
 *
 *   3. No third party. Rows land in the store's own Postgres.
 *
 * Nothing here may ever break a page. Every function swallows its own
 * errors: a store that cannot write an analytics row should still sell.
 */

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { query } from "@/lib/db";

export type FunnelEvent =
  | "product_view"
  | "add_to_cart"
  | "checkout_start"
  | "order_placed";

/**
 * Crawlers hit product pages constantly. Left in, they inflate the top of
 * the funnel and make conversion read far worse than it is - which is worse
 * than showing nothing, because a wrong number still looks like a number.
 *
 * Matched case-insensitively against the user agent.
 */
const BOT_PATTERN = new RegExp(
  [
    "bot", "crawl", "spider", "slurp", "scrape",
    "headless", "phantomjs", "puppeteer", "playwright", "selenium",
    "curl", "wget", "python-requests", "python-urllib", "go-http-client",
    "java/", "okhttp", "axios", "node-fetch", "got\\(", "libwww",
    "facebookexternalhit", "whatsapp", "telegrambot", "slackbot",
    "discordbot", "twitterbot", "linkedinbot", "embedly", "quora link",
    "pingdom", "uptimerobot", "statuscake", "site24x7", "newrelic",
    "lighthouse", "pagespeed", "gtmetrix", "ahrefs", "semrush", "mj12",
    "dotbot", "petalbot", "bytespider", "gptbot", "ccbot", "claudebot",
    "perplexitybot", "amazonbot", "applebot", "yandex", "baidu", "sogou",
    "archive.org_bot", "ia_archiver", "feedfetcher", "preview",
  ].join("|"),
  "i",
);

export function isBot(userAgent: string | null | undefined): boolean {
  if (!userAgent) return true;          // no UA at all is a script, not a shopper
  if (userAgent.length < 12) return true;
  return BOT_PATTERN.test(userAgent);
}

/**
 * The client's address as seen before the proxy.
 *
 * Loam is normally behind something - a Cloudflare Tunnel, nginx, a load
 * balancer - so the socket address is the proxy's. Reading it directly
 * collapses every visitor in the world into a single id, which silently
 * turns the visitor count into 1. Prefer the forwarded headers.
 */
function clientIp(h: Headers): string {
  const cf = h.get("cf-connecting-ip");
  if (cf) return cf.trim();

  const real = h.get("x-real-ip");
  if (real) return real.trim();

  // x-forwarded-for is "client, proxy1, proxy2" - the client is first
  const fwd = h.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

/**
 * The rotating salt. Derived from JWT_SECRET (already required, already
 * secret) plus today's UTC date, so there is no new configuration to set
 * and no salt to store or rotate by hand. Midnight UTC starts a new
 * identity space.
 */
function dailySalt(now = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  return `${process.env.JWT_SECRET ?? "loam"}:${day}`;
}

export function visitorHash(
  ip: string,
  userAgent: string,
  now = new Date(),
): string {
  return createHash("sha256")
    .update(`${dailySalt(now)}:${ip}:${userAgent}`)
    .digest("hex")
    .slice(0, 32);
}

type RecordOptions = {
  productId?: string | null;
  orderId?: number | null;
  valueCents?: number | null;
  userId?: number | null;
};

/**
 * Write one funnel event. Never throws, never rejects.
 *
 * Returns true if a row was written, false if it was skipped (bot, or any
 * failure). Callers do not need to check - the return value exists so the
 * tests can assert on it.
 */
export async function recordEvent(
  event: FunnelEvent,
  opts: RecordOptions = {},
): Promise<boolean> {
  try {
    const h = await headers();
    const ua = h.get("user-agent");
    if (isBot(ua)) return false;

    const visitor = visitorHash(clientIp(h), ua ?? "");

    await query(
      `INSERT INTO store_events
         (event, visitor_id, user_id, product_id, order_id, value_cents)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        event,
        visitor,
        opts.userId ?? null,
        opts.productId ?? null,
        opts.orderId ?? null,
        opts.valueCents ?? null,
      ],
    );
    return true;
  } catch {
    // A store that cannot write an analytics row should still sell.
    return false;
  }
}

/**
 * Fire-and-forget wrapper for render paths, where waiting on an INSERT
 * would add latency to a page the shopper is waiting for.
 */
export function recordEventAsync(
  event: FunnelEvent,
  opts: RecordOptions = {},
): void {
  void recordEvent(event, opts).catch(() => {});
}
