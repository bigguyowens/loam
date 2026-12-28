import Link from "next/link";
import Image from "next/image";
import { ProductImage } from "@/components/product-image";
import { ClearCartOnPaid } from "@/components/clear-cart-on-paid";
import { AwaitPaymentRefresh } from "@/components/await-payment-refresh";
import { settleOrderPayment } from "@/app/actions/settle-payment";
import { query } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { notFound } from "next/navigation";

type OrderItem = { id: string; name: string; image: string; price: number; quantity: number; brand: string; sku: string };
type Shipping  = { firstName: string; lastName: string; email: string; phone: string; company: string; address: string; city: string; state: string; zip: string; country: string };
type OrderRow  = { id: number; status: string; total: number; created_at: string; items: OrderItem[]; shipping: Shipping; user_id: number | null; promo_code: string | null; discount_amount: number; payment_status: string | null; payment_provider: string | null };

/**
 * What this page is allowed to claim.
 *
 * It used to say "placed successfully" with a green tick on every order,
 * whatever the payment had done. On a store taking cards that is a lie the
 * shopper acts on: they close the tab believing they have bought something.
 * Worse, it hid a real failure - a card that succeeded at Stripe but whose
 * webhook was never subscribed left the order unpaid while this page
 * cheerfully confirmed it.
 *
 * So the banner follows payment, not hope. The only green tick is a payment
 * the webhook has confirmed.
 */
type Outcome = {
  tone: "ok" | "wait" | "bad";
  icon: string;
  title: string;
  detail: string;
};

function outcomeFor(order: OrderRow, email: string): Outcome {
  const takesCard = !!order.payment_provider && order.payment_provider !== "none";

  // No card payment configured: capturing the order IS the whole
  // transaction, so confirming it is honest.
  if (!takesCard) {
    return { tone: "ok", icon: "✅",
      title: `Order #${order.id} placed successfully`,
      detail: `A confirmation will be sent to ${email}` };
  }

  switch (order.payment_status) {
    case "paid":
      return { tone: "ok", icon: "✅",
        title: `Order #${order.id} confirmed`,
        detail: `Payment received. A receipt is on its way to ${email}` };

    case "failed":
      return { tone: "bad", icon: "⚠️",
        title: `Order #${order.id} — payment did not go through`,
        detail: "You have not been charged and nothing will ship. Your items are "
              + "still in your cart if you would like to try again." };

    case "expired":
      return { tone: "bad", icon: "⚠️",
        title: `Order #${order.id} — checkout expired`,
        detail: "The payment window closed before this was completed, so the order "
              + "was released. You have not been charged." };

    default:
      // awaiting_payment, unpaid, or anything unrecognised. The webhook
      // usually lands within a second or two of the shopper arriving here,
      // so this is a normal transient state - but it is NOT success, and
      // saying so would be the exact failure this page is meant to surface.
      return { tone: "wait", icon: "⏳",
        title: `Order #${order.id} received — confirming payment`,
        detail: `We are waiting for your bank to confirm the payment. This normally `
              + `takes a few seconds. We will email ${email} the moment it clears, `
              + `and nothing ships until it does.` };
  }
}

const TONES = {
  ok:   { bg: "var(--ok-bg)",   border: "var(--ok)",   text: "var(--ok)" },
  wait: { bg: "var(--warn-bg)", border: "var(--warn)", text: "var(--warn)" },
  bad:  { bg: "var(--bad-bg)",  border: "var(--bad)",  text: "var(--bad)" },
} as const;

const fmt = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  pending:    { bg: "var(--warn-bg)", color: "var(--warn)" },
  processing: { bg: "var(--info-bg)", color: "var(--info)" },
  shipped:    { bg: "var(--info-bg)", color: "var(--info)" },
  completed:  { bg: "var(--ok-bg)", color: "var(--ok)" },
  cancelled:  { bg: "var(--bad-bg)", color: "var(--bad)" },
};

export default async function OrderConfirmationPage(
  { params, searchParams }: {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ paid?: string }>;
  },
) {
  const { id } = await params;
  const { paid } = await searchParams;
  const session = await getSession();

  const rows = await query<OrderRow>(
    `SELECT id, status, total, created_at, items, shipping, user_id, promo_code, discount_amount,
            payment_status, payment_provider
       FROM orders WHERE id = $1`,
    [id]
  );
  if (!rows.length) notFound();
  let order = rows[0];

  // Verify before claiming anything.
  //
  // The single-page flow settles before it navigates here, so it arrives
  // already paid. The redirect and two-step flows cannot: Stripe sends the
  // shopper back itself, usually a beat before the webhook lands. Rather
  // than render "confirming payment" and hope, ask Stripe now.
  //
  // Only on arrival from a payment attempt, and only while unsettled - this
  // must not fire for someone browsing old receipts in their order history.
  if (paid === "1" && order.payment_status !== "paid"
      && order.payment_provider && order.payment_provider !== "none") {
    await settleOrderPayment(order.id);
    const fresh = await query<OrderRow>(
      `SELECT id, status, total, created_at, items, shipping, user_id, promo_code,
              discount_amount, payment_status, payment_provider
         FROM orders WHERE id = $1`, [id]);
    if (fresh.length) order = fresh[0];
  }

  // Only show to the order owner or a guest viewing their fresh confirmation
  // (for guests we allow it since they won't have a session — the URL is the "receipt")

  const items: OrderItem[] = Array.isArray(order.items) ? order.items : JSON.parse(order.items as unknown as string ?? "[]");
  const shipping: Shipping = typeof order.shipping === "object" ? order.shipping : JSON.parse(order.shipping as unknown as string ?? "{}");
  const statusStyle = STATUS_COLORS[order.status] ?? STATUS_COLORS.pending;
  const subtotal        = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discountAmount  = Number(order.discount_amount ?? 0);
  const isGuest = !order.user_id;
  const outcome = outcomeFor(order, shipping.email);
  const tone = TONES[outcome.tone];

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-background)" }}>

      {paid === "1" && <ClearCartOnPaid />}

      {/* Header */}
      <div className="on-dark" style={{ background: "var(--color-primary)", borderBottom: "3px solid var(--color-accent)" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", padding: "20px 16px" }}>
          <h1 style={{ color: "var(--paper)", fontSize: 22, fontWeight: 700, margin: 0 }}>
            {outcome.tone === "ok" ? "Order Confirmed"
              : outcome.tone === "wait" ? "Order Received" : "Payment Problem"}
          </h1>
          <p style={{ color: "var(--ink-muted)", fontSize: 14, margin: "4px 0 0" }}>
            {outcome.tone === "bad"
              ? `Order #${order.id} was not completed.`
              : `Thank you! Your order #${order.id} has been received.`}
          </p>
        </div>
      </div>

      <main style={{ maxWidth: 860, margin: "0 auto", padding: "32px 16px", display: "flex", flexDirection: "column", gap: 20 }}>

        {/* Outcome banner — reflects payment, not merely that a row exists */}
        <div style={{ background: tone.bg, border: `1px solid ${tone.border}`, borderRadius: "var(--radius)", padding: "16px 20px", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 28 }}>{outcome.icon}</span>
          <div>
            <p style={{ fontWeight: 700, margin: 0 }}>{outcome.title}</p>
            <p style={{ color: tone.text, fontSize: 13, margin: "2px 0 0" }}>
              {outcome.detail}
            </p>
            {/* Only reachable for genuinely async payment methods now that
                the page verifies with Stripe on arrival. Keeps checking so
                the shopper never has to reload a page they just paid on. */}
            {outcome.tone === "wait" && <AwaitPaymentRefresh />}
          </div>
          <span style={{
            marginLeft: "auto", padding: "4px 12px", borderRadius: "var(--radius)", fontSize: 12, fontWeight: 700, textTransform: "uppercase",
            background: statusStyle.bg, color: statusStyle.color,
          }}>
            {order.status}
          </span>
        </div>

        {/* Guest prompt — create account to track order */}
        {isGuest && !session && (
          <div style={{ background: "var(--paper)", border: "2px solid var(--color-accent)", borderRadius: "var(--radius)", padding: "20px 24px" }}>
            <p style={{ fontWeight: 700, fontSize: 15, margin: "0 0 6px" }}>💡 Want to track this order?</p>
            <p style={{ color: "var(--color-muted)", fontSize: 14, margin: "0 0 16px" }}>
              Create a free account to view order history, track shipments, and re-order with one click.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <Link href="/register" style={{
                padding: "8px 20px", borderRadius: "var(--radius)", background: "var(--color-accent)",
                color: "var(--paper)", fontWeight: 700, fontSize: 14, textDecoration: "none",
              }}>
                Create Account
              </Link>
              <Link href="/login" style={{
                padding: "8px 20px", borderRadius: "var(--radius)", border: "1px solid var(--color-border)",
                color: "var(--color-foreground)", fontWeight: 600, fontSize: 14, textDecoration: "none",
              }}>
                Sign In
              </Link>
            </div>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>

          {/* Order details */}
          <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", padding: 20 }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 14 }}>Order Details</h2>
            <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
              <tbody>
                {[
                  ["Order #", `#${order.id}`],
                  ["Date", new Date(order.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })],
                  ["Status", order.status.charAt(0).toUpperCase() + order.status.slice(1)],
                  ["Subtotal", fmt(subtotal)],
                  ...(discountAmount > 0 ? [[`Promo (${order.promo_code})`, `−${fmt(discountAmount)}`]] : []),
                  ["Total", fmt(Number(order.total))],
                ].map(([label, value]) => (
                  <tr key={label} style={{ borderBottom: "1px solid var(--color-border)" }}>
                    <td style={{ padding: "8px 0", color: "var(--color-muted)", fontWeight: 500 }}>{label}</td>
                    <td style={{ padding: "8px 0", fontWeight: label === `Promo (${order.promo_code})` ? 700 : 600, color: label === `Promo (${order.promo_code})` ? "var(--ok)" : undefined, textAlign: "right" }}>{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Shipping info */}
          <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", padding: 20 }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 14 }}>Ship To</h2>
            <div style={{ fontSize: 13, lineHeight: 1.7, color: "var(--color-foreground)" }}>
              <p style={{ margin: 0, fontWeight: 600 }}>{shipping.firstName} {shipping.lastName}</p>
              {shipping.company && <p style={{ margin: 0, color: "var(--color-muted)" }}>{shipping.company}</p>}
              <p style={{ margin: 0 }}>{shipping.address}</p>
              <p style={{ margin: 0 }}>{shipping.city}, {shipping.state} {shipping.zip}</p>
              <p style={{ margin: 0 }}>{shipping.country}</p>
              <p style={{ margin: "6px 0 0", color: "var(--color-muted)" }}>{shipping.email}</p>
            </div>
          </div>
        </div>

        {/* Line items */}
        <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", overflow: "hidden" }}>
          <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--color-border)" }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 }}>
              Items Ordered ({items.length})
            </h2>
          </div>
          <div style={{ padding: "0 20px" }}>
            {items.map((item, i) => (
              <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 0", borderBottom: i < items.length - 1 ? "1px solid var(--color-border)" : "none" }}>
                <div style={{ position: "relative", width: 56, height: 56, borderRadius: "var(--radius)", overflow: "hidden", flexShrink: 0, border: "1px solid var(--color-border)" }}>
                  <ProductImage src={item.image} alt={item.name} fill sizes="56px" style={{ objectFit: "cover" }} />
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontWeight: 600, margin: 0, fontSize: 14 }}>{item.name}</p>
                  <p style={{ color: "var(--color-muted)", fontSize: 12, margin: "2px 0 0" }}>{item.brand} · SKU: {item.sku}</p>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <p style={{ fontWeight: 700, margin: 0 }}>{fmt(item.price * item.quantity)}</p>
                  <p style={{ color: "var(--color-muted)", fontSize: 12, margin: "2px 0 0" }}>Qty {item.quantity} × {fmt(item.price)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: "flex", gap: 12, justifyContent: "flex-end" }}>
          {session && (
            <Link href="/account/orders" style={{ padding: "10px 20px", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", color: "var(--color-foreground)", textDecoration: "none", fontWeight: 600, fontSize: 14 }}>
              View Order History
            </Link>
          )}
          <Link href="/" style={{ padding: "10px 20px", borderRadius: "var(--radius)", background: "var(--color-accent)", color: "var(--paper)", textDecoration: "none", fontWeight: 700, fontSize: 14 }}>
            Continue Shopping
          </Link>
        </div>

      </main>
    </div>
  );
}
