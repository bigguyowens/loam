'use client';

import { useState, useTransition } from "react";
import Link from "next/link";
import { updateOrderStatusAction } from "@/app/actions/admin";
import { PaymentStatusBadge, paymentWorthShowing } from "@/components/payment-status-badge";

const STATUSES = ["pending", "processing", "shipped", "completed", "cancelled"];

const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  pending:    { bg: "var(--warn-bg)", color: "var(--warn)" },
  processing: { bg: "var(--info-bg)", color: "var(--info)" },
  shipped:    { bg: "var(--info-bg)", color: "var(--info)" },
  completed:  { bg: "var(--ok-bg)", color: "var(--ok)" },
  cancelled:  { bg: "var(--bad-bg)", color: "var(--bad)" },
};

type OrderRow = {
  id: number; status: string; total: number; created_at: string;
  first_name: string | null; last_name: string | null; email: string | null;
  item_count: number;
  payment_status: string | null; payment_provider: string | null;
};

function StatusSelect({ orderId, status }: { orderId: number; status: string }) {
  const [current, setCurrent] = useState(status);
  const [pending, startTransition] = useTransition();
  const style = STATUS_COLORS[current] ?? STATUS_COLORS.pending;

  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value;
    setCurrent(next);
    startTransition(() => updateOrderStatusAction(orderId, next));
  }

  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <select
        value={current}
        onChange={handleChange}
        disabled={pending}
        style={{
          padding: "3px 28px 3px 10px", borderRadius: "var(--radius)", fontSize: 11, fontWeight: 700,
          textTransform: "uppercase", border: "none", cursor: "pointer", appearance: "none",
          background: style.bg, color: style.color, opacity: pending ? 0.6 : 1,
        }}
      >
        {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
      </select>
      <span style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", fontSize: 8, color: style.color }}>▼</span>
    </div>
  );
}

export function AdminOrdersClient({ orders }: { orders: OrderRow[] }) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  const filtered = orders.filter(o => {
    const matchStatus = filter === "all" || o.status === filter;
    const matchSearch = !search || `${o.id} ${o.first_name} ${o.last_name} ${o.email}`.toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchSearch;
  });

  return (
    <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", overflow: "hidden" }}>
      {/* Filters */}
      <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--paper-sunk)", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by order #, name, email..."
          style={{ padding: "7px 12px", borderRadius: "var(--radius)", border: "1px solid var(--rule)", fontSize: 13, width: 260, outline: "none" }}
        />
        <div style={{ display: "flex", gap: 6 }}>
          {["all", ...STATUSES].map(s => (
            <button key={s} onClick={() => setFilter(s)} style={{
              padding: "5px 12px", borderRadius: "var(--radius)", fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
              background: filter === s ? "var(--ink)" : "var(--paper-sunk)",
              color: filter === s ? "white" : "var(--ink-muted)",
            }}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <span style={{ marginLeft: "auto", fontSize: 13, color: "var(--ink-faint)" }}>{filtered.length} order{filtered.length !== 1 ? "s" : ""}</span>
      </div>

      {/* Table */}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ background: "var(--paper-raised)" }}>
            {["Order", "Customer", "Date", "Items", "Total", "Payment", "Status", ""].map(h => (
              <th key={h} style={{ padding: "10px 16px", textAlign: "left", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--ink-faint)" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr><td colSpan={8} style={{ padding: "32px 16px", textAlign: "center", color: "var(--ink-faint)" }}>No orders found</td></tr>
          ) : filtered.map(o => (
            <tr key={o.id} style={{ borderTop: "1px solid var(--paper-sunk)" }}>
              <td style={{ padding: "12px 16px", fontWeight: 700 }}>#{o.id}</td>
              <td style={{ padding: "12px 16px" }}>
                {o.first_name ? (
                  <div>
                    <p style={{ margin: 0, fontWeight: 600, color: "var(--ink)" }}>{o.first_name} {o.last_name}</p>
                    <p style={{ margin: "1px 0 0", fontSize: 11, color: "var(--ink-faint)" }}>{o.email}</p>
                  </div>
                ) : <span style={{ color: "var(--ink-faint)" }}>Guest</span>}
              </td>
              <td style={{ padding: "12px 16px", color: "var(--ink-muted)" }}>
                {new Date(o.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </td>
              <td style={{ padding: "12px 16px", color: "var(--ink-muted)" }}>{o.item_count}</td>
              <td style={{ padding: "12px 16px", fontWeight: 700 }}>${Number(o.total).toFixed(2)}</td>
              <td style={{ padding: "12px 16px" }}>
                {paymentWorthShowing(o.payment_status, o.payment_provider)
                  ? <PaymentStatusBadge status={o.payment_status} size="small" />
                  : <span style={{ color: "var(--ink-faint)" }}>—</span>}
              </td>
              <td style={{ padding: "12px 16px" }}><StatusSelect orderId={o.id} status={o.status} /></td>
              <td style={{ padding: "12px 16px" }}>
                <Link href={`/admin/orders/${o.id}`} style={{ color: "var(--color-accent)", textDecoration: "none", fontSize: 12, fontWeight: 600 }}>View →</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
