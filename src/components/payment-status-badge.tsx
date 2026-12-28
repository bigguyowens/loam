/**
 * Payment state, shown next to fulfilment state.
 *
 * These are two independent facts and an order list that shows only one of
 * them can mislead badly. A real case on the demo: a card succeeded at
 * Stripe, the webhook was never subscribed so Loam never heard, the order
 * sat at awaiting_payment, and someone marked it shipped by hand. Every
 * screen said SHIPPED. Nothing said the money had not been recorded.
 *
 * Deliberately silent for a store with no payment provider: an invoice
 * shop would otherwise see "unpaid" on every order forever, which is noise
 * rather than information.
 */

const STYLES: Record<string, { bg: string; color: string; label: string; title: string }> = {
  paid: {
    bg: "var(--ok-bg)", color: "var(--ok)", label: "Paid",
    title: "Confirmed by a signed webhook from the payment provider.",
  },
  awaiting_payment: {
    bg: "var(--warn-bg)", color: "var(--warn)", label: "Awaiting payment",
    title: "A payment was started but never confirmed. The money may still "
         + "have been taken - check the provider before fulfilling.",
  },
  unpaid: {
    bg: "var(--warn-bg)", color: "var(--warn)", label: "Unpaid",
    title: "No payment has been attempted for this order.",
  },
  failed: {
    bg: "var(--bad-bg)", color: "var(--bad)", label: "Payment failed",
    title: "The provider reported the payment did not go through.",
  },
  expired: {
    bg: "var(--bad-bg)", color: "var(--bad)", label: "Payment expired",
    title: "The checkout was abandoned and the reserved stock was released.",
  },
};

export function PaymentStatusBadge(
  { status, size = "normal" }: { status: string | null | undefined; size?: "normal" | "small" },
) {
  if (!status) return null;
  const s = STYLES[status];
  // An unrecognised value is still worth showing - better a raw string than
  // a silently missing badge.
  const style = s ?? { bg: "var(--paper-sunk)", color: "var(--color-muted)",
                       label: status.replace(/_/g, " "), title: "" };

  return (
    <span
      title={style.title}
      style={{
        padding: size === "small" ? "1px 7px" : "2px 10px",
        borderRadius: "var(--radius)",
        fontSize: size === "small" ? 10 : 11,
        fontWeight: 700,
        textTransform: "uppercase",
        letterSpacing: "0.04em",
        background: style.bg,
        color: style.color,
        whiteSpace: "nowrap",
      }}
    >
      {style.label}
    </span>
  );
}

/**
 * True when payment state is worth showing at all.
 *
 * A store that collects no money has nothing useful to say here, and an
 * order paid on time needs no second badge beside "completed" - but an
 * order that is NOT cleanly paid always does.
 */
export const paymentWorthShowing = (
  paymentStatus: string | null | undefined,
  provider: string | null | undefined,
): boolean => !!paymentStatus && !!provider && provider !== "none";
