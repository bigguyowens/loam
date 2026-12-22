import { getSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ProductImage } from "@/components/product-image";
import { QuoteActions } from "./actions";

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  sent:     { bg: "var(--info-bg)", color: "var(--info)" },
  accepted: { bg: "var(--ok-bg)", color: "var(--ok)" },
  declined: { bg: "var(--bad-bg)", color: "var(--bad)" },
  expired:  { bg: "var(--warn-bg)", color: "var(--warn)" },
};

const fmt = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

type QuoteRow = { id: number; status: string; created_at: string; expires_at: string | null; notes: string | null; order_id: number | null };
type QuoteItem = { id: number; product_name: string; product_sku: string; product_image: string; product_slug: string; quantity: number; original_price: number; quoted_price: number };

export default async function AccountQuoteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;

  const [quote] = await query<QuoteRow>(
    `SELECT id, status, created_at, expires_at, notes, order_id FROM quotes WHERE id=$1 AND customer_id=$2 AND status != 'draft'`,
    [Number(id), session.id]
  );
  if (!quote) notFound();

  const items = await query<QuoteItem>(`SELECT * FROM quote_items WHERE quote_id=$1 ORDER BY id`, [quote.id]);

  const listTotal   = items.reduce((s, i) => s + Number(i.original_price) * i.quantity, 0);
  const quotedTotal = items.reduce((s, i) => s + Number(i.quoted_price)   * i.quantity, 0);
  const savings     = listTotal - quotedTotal;
  const isExpired   = quote.expires_at && new Date(quote.expires_at) < new Date() && quote.status === "sent";
  const displayStatus = isExpired ? "expired" : quote.status;
  const ss = STATUS_STYLE[displayStatus] ?? STATUS_STYLE.sent;

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background)" }}>
      <div className="on-dark" style={{ background: "var(--color-primary)", borderBottom: "3px solid var(--color-accent)" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", padding: "24px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <Link href="/account/quotes" style={{ color: "var(--ink-muted)", fontSize: 13, textDecoration: "none" }}>← My Quotes</Link>
            <h1 style={{ color: "var(--paper)", fontSize: 22, fontWeight: 700, margin: "4px 0 0", display: "flex", alignItems: "center", gap: 10 }}>
              Quote #{quote.id}
              <span style={{ padding: "2px 12px", borderRadius: "var(--radius)", fontSize: 12, fontWeight: 700, textTransform: "uppercase", background: ss.bg, color: ss.color }}>
                {displayStatus}
              </span>
            </h1>
          </div>
          {savings > 0 && (
            <div style={{ background: "var(--rule)", borderRadius: "var(--radius)", padding: "10px 20px", textAlign: "center" }}>
              <p style={{ color: "var(--ok)", fontWeight: 800, fontSize: 18, margin: 0 }}>{fmt(savings)}</p>
              <p style={{ color: "var(--ink-muted)", fontSize: 11, margin: 0, fontWeight: 600, textTransform: "uppercase" }}>You Save</p>
            </div>
          )}
        </div>
      </div>

      <main style={{ maxWidth: 1280, margin: "0 auto", padding: "32px 16px", display: "grid", gridTemplateColumns: "1fr 360px", gap: 24, alignItems: "start" }}>

        {/* Left */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

          {/* Notes from team */}
          {quote.notes && (
            <div style={{ background: "var(--warn-bg)", border: "1px solid var(--warn-bg)", borderRadius: "var(--radius)", padding: 20 }}>
              <p style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--warn)", margin: "0 0 8px" }}>Message from our team</p>
              <p style={{ fontSize: 14, color: "var(--warn)", lineHeight: 1.7, margin: 0, whiteSpace: "pre-wrap" }}>{quote.notes}</p>
            </div>
          )}

          {/* Line items */}
          <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", overflow: "hidden" }}>
            <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--color-border)" }}>
              <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Items in this Quote</h2>
            </div>

            {items.map((item, i) => {
              const lineSaving = (Number(item.original_price) - Number(item.quoted_price)) * item.quantity;
              const pct = Number(item.original_price) > 0
                ? ((Number(item.original_price) - Number(item.quoted_price)) / Number(item.original_price)) * 100 : 0;
              return (
                <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px 20px", borderBottom: i < items.length - 1 ? "1px solid var(--color-border)" : "none" }}>
                  <div style={{ width: 60, height: 60, borderRadius: "var(--radius)", overflow: "hidden", border: "1px solid var(--color-border)", flexShrink: 0, position: "relative", background: "var(--paper-raised)" }}>
                    <ProductImage src={item.product_image} alt={item.product_name} fill sizes="60px" />
                  </div>
                  <div style={{ flex: 1 }}>
                    <Link href={`/products/${item.product_slug}`} style={{ fontWeight: 700, fontSize: 14, color: "var(--ink)", textDecoration: "none" }}>{item.product_name}</Link>
                    <p style={{ fontSize: 12, color: "var(--ink-faint)", margin: "3px 0 0" }}>
                      SKU: {item.product_sku || "—"} · Qty: {item.quantity}
                    </p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "flex-end" }}>
                      {Number(item.original_price) !== Number(item.quoted_price) && (
                        <span style={{ fontSize: 13, color: "var(--ink-faint)", textDecoration: "line-through" }}>{fmt(Number(item.original_price))}</span>
                      )}
                      <span style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)" }}>{fmt(Number(item.quoted_price))}</span>
                      {pct !== 0 && (
                        <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: "var(--radius)", background: pct > 0 ? "var(--ok-bg)" : "var(--bad-bg)", color: pct > 0 ? "var(--ok)" : "var(--bad)" }}>
                          {pct > 0 ? `-${pct.toFixed(0)}%` : `+${Math.abs(pct).toFixed(0)}%`}
                        </span>
                      )}
                    </div>
                    {lineSaving > 0 && <p style={{ fontSize: 11, color: "var(--ok)", fontWeight: 700, margin: "4px 0 0" }}>Save {fmt(lineSaving)}</p>}
                    <p style={{ fontSize: 12, color: "var(--ink-muted)", margin: "2px 0 0" }}>Line total: {fmt(Number(item.quoted_price) * item.quantity)}</p>
                  </div>
                </div>
              );
            })}

            {/* Total bar */}
            <div style={{ padding: "14px 20px", background: "var(--paper-raised)", borderTop: "1px solid var(--color-border)", display: "flex", justifyContent: "flex-end", gap: 32 }}>
              <div style={{ textAlign: "right" }}>
                <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--ink-faint)", margin: "0 0 3px" }}>List Total</p>
                <p style={{ fontSize: 15, fontWeight: 700, color: "var(--ink-faint)", textDecoration: "line-through", margin: 0 }}>{fmt(listTotal)}</p>
              </div>
              <div style={{ textAlign: "right" }}>
                <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--ink-faint)", margin: "0 0 3px" }}>Your Price</p>
                <p style={{ fontSize: 20, fontWeight: 800, color: "var(--color-foreground)", margin: 0 }}>{fmt(quotedTotal)}</p>
              </div>
            </div>
          </div>

          {/* Action panel */}
          {!isExpired && quote.status !== "declined" && !quote.order_id && (
            <QuoteActions
              quoteId={quote.id}
              status={quote.status}
              items={items}
              expiresAt={quote.expires_at}
              userFirstName={session.firstName}
              userLastName={session.lastName}
              userEmail={session.email}
            />
          )}

          {quote.order_id && (
            <div style={{ background: "var(--ok-bg)", border: "1px solid var(--ok)", borderRadius: "var(--radius)", padding: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <p style={{ fontWeight: 700, color: "var(--ok)", fontSize: 15, margin: 0 }}>✓ Order Placed!</p>
                <p style={{ fontSize: 13, color: "var(--ink-muted)", margin: "4px 0 0" }}>This quote was converted to an order.</p>
              </div>
              <Link href={`/account/orders`} style={{ padding: "8px 18px", borderRadius: "var(--radius)", background: "var(--ok)", color: "var(--paper)", fontWeight: 700, fontSize: 13, textDecoration: "none" }}>
                View Order #{quote.order_id} →
              </Link>
            </div>
          )}
        </div>

        {/* Right sidebar */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", padding: 20 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, margin: "0 0 14px" }}>Quote Details</h3>
            {[
              { label: "Quote #", val: `#${quote.id}` },
              { label: "Received", val: new Date(quote.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) },
              { label: "Expires", val: quote.expires_at ? new Date(quote.expires_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "No expiry" },
              { label: "Items", val: `${items.length} product${items.length !== 1 ? "s" : ""}` },
            ].map(r => (
              <div key={r.label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--paper-raised)", fontSize: 13 }}>
                <span style={{ color: "var(--ink-faint)", fontWeight: 600 }}>{r.label}</span>
                <span style={{ fontWeight: 700 }}>{r.val}</span>
              </div>
            ))}
          </div>

          <div style={{ background: "var(--ok-bg)", border: "1px solid var(--ok)", borderRadius: "var(--radius)", padding: 16 }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: "var(--ok)", margin: "0 0 8px" }}>💰 Your Savings</p>
            <p style={{ fontSize: 24, fontWeight: 800, color: "var(--ok)", margin: "0 0 4px" }}>{fmt(savings)}</p>
            <p style={{ fontSize: 12, color: "var(--ink-muted)", margin: 0 }}>compared to list price of {fmt(listTotal)}</p>
          </div>
        </div>
      </main>
    </div>
  );
}
