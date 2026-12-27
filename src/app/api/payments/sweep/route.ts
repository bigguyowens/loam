/**
 * Release stock held by checkouts nobody finished.
 *
 * Loam already sweeps opportunistically whenever an order is placed, so a
 * store with any traffic at all never needs this. It exists for the quiet
 * store where an abandoned cart could otherwise hold the last unit for
 * days, and for anyone who would simply rather run housekeeping on a timer:
 *
 *   * / 10 * * * *  curl -fsS -H "Authorization: Bearer $SWEEP_TOKEN" \
 *                     https://your-store/api/payments/sweep
 *
 * Requires SWEEP_TOKEN to be set, and refuses otherwise. An open endpoint
 * that cancels orders is not something to leave lying around, even though
 * it only ever touches orders that have already expired.
 */

import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { sweepExpiredOrders } from "@/lib/order-payments";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function authorised(req: NextRequest): boolean {
  const expected = process.env.SWEEP_TOKEN;
  if (!expected) return false;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!authorised(req)) {
    return NextResponse.json(
      { error: "Set SWEEP_TOKEN and send it as a bearer token." }, { status: 401 });
  }
  const released = await sweepExpiredOrders(200);
  return NextResponse.json({ ok: true, released });
}

// Convenience for cron tools that only send GET.
export const GET = POST;
