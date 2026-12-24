'use client';

import { useState } from "react";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import type {
  DailyRevenue, MonthlyRevenue, TopProduct, CategoryRevenue,
  OrderBucket, CustomerGrowth, KpiTrend, Funnel,
} from "@/app/actions/analytics";
import Link from "next/link";

const fmt  = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
const fmtK = (n: number) => n >= 1000 ? `$${(n / 1000).toFixed(1)}k` : fmt(n);

const ACCENT  = "var(--color-accent)";
const NAVY    = "var(--ink)";
const COLORS  = ["var(--color-accent)","var(--info)","var(--ok)","var(--info)","var(--warn)","var(--bad)","var(--info)"];
const STATUS_COLORS: Record<string, string> = {
  completed: "var(--ok)", processing: "var(--info)", shipped: "var(--info)",
  pending: "var(--warn)",   cancelled: "var(--bad)",
};

// ── Shared tooltip ──────────────────────────────────────────────────────────
const ChartTooltip = ({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "var(--ad-surface)", border: "1px solid var(--ad-border)", borderRadius: "var(--radius)", padding: "10px 14px", fontSize: 13 }}>
      {label && <p style={{ fontWeight: 700, margin: "0 0 6px", color: "var(--ad-text)" }}>{label}</p>}
      {payload.map(p => (
        <p key={p.name} style={{ margin: "3px 0", color: p.color }}>
          <span style={{ fontWeight: 600 }}>{p.name}: </span>
          {typeof p.value === "number" && p.name?.toLowerCase().includes("revenue") ? fmt(p.value) : p.value}
        </p>
      ))}
    </div>
  );
};

// ── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, color, trend, icon }: {
  label: string; value: string; sub: string;
  color: string; trend?: number; icon: string;
}) {
  const up = (trend ?? 0) >= 0;
  return (
    <div style={{ background: "var(--ad-surface)", borderRadius: "var(--radius)", padding: "20px 22px", borderTop: `3px solid ${color}`, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--ad-muted2)", margin: 0 }}>{label}</p>
        <span style={{ fontSize: 22 }}>{icon}</span>
      </div>
      <p style={{ fontSize: 28, fontWeight: 900, margin: 0, color: "var(--ad-text)", lineHeight: 1 }}>{value}</p>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {trend !== undefined && (
          <span style={{ fontSize: 12, fontWeight: 700, padding: "1px 8px", borderRadius: "var(--radius)", background: up ? "var(--ok-bg)" : "var(--bad-bg)", color: up ? "var(--ok)" : "var(--bad)" }}>
            {up ? "▲" : "▼"} {Math.abs(trend).toFixed(0)}%
          </span>
        )}
        <p style={{ fontSize: 12, color: "var(--ad-muted2)", margin: 0 }}>{sub}</p>
      </div>
    </div>
  );
}

// ── Section card wrapper ──────────────────────────────────────────────────────
function Card({ title, subtitle, children, action }: { title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div style={{ background: "var(--ad-surface)", borderRadius: "var(--radius)", padding: "22px 24px", boxShadow: "0 1px 6px var(--paper-sunk)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: 14, fontWeight: 800, margin: 0, color: "var(--ad-text)" }}>{title}</h2>
          {subtitle && <p style={{ fontSize: 12, color: "var(--ad-muted2)", margin: "3px 0 0" }}>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

// ── Conversion funnel ─────────────────────────────────────────────────────────
//
// One measure at ordered stages, so bar LENGTH carries the value and every
// bar is the same colour. Colouring the stages differently would imply they
// are separate categories that add up; they are nested subsets of each other.
function FunnelCard({ funnel }: { funnel: Funnel }) {
  const stages = [
    { label: "Viewed a product", value: funnel.viewed },
    { label: "Added to cart",    value: funnel.carted },
    { label: "Started checkout", value: funnel.checkout },
    { label: "Ordered",          value: funnel.purchased },
  ];
  const top = stages[0].value;
  const rate = top ? (funnel.purchased / top) * 100 : 0;
  const pct = (n: number) => (top ? (n / top) * 100 : 0);

  return (
    <Card
      title="Conversion funnel"
      subtitle="Distinct visitors, last 30 days. Counted by your own server — no cookies, no third party."
      action={
        <div style={{ textAlign: "right" }}>
          <p style={{ fontSize: 26, fontWeight: 900, margin: 0, color: "var(--ad-text)", lineHeight: 1 }}>
            {rate.toFixed(1)}%
          </p>
          <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ad-muted2)", margin: "4px 0 0" }}>
            view → order
          </p>
        </div>
      }
    >
      {top === 0 ? (
        <p style={{ color: "var(--ad-muted2)", fontSize: 13, padding: "28px 0", margin: 0 }}>
          Nothing recorded yet. New events appear as shoppers browse. If this store
          was upgraded from an earlier version of Loam, run <code>npm run setup</code> once
          to create the <code>store_events</code> table.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {stages.map((s, i) => {
            const prev = i === 0 ? null : stages[i - 1].value;
            const lost = prev === null ? 0 : prev - s.value;
            return (
              <div key={s.label}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 5 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--ad-text)" }}>{s.label}</span>
                  <span style={{ fontSize: 12, color: "var(--ad-muted2)" }}>
                    <b style={{ color: "var(--ad-text)" }}>{s.value.toLocaleString()}</b>
                    {" · "}{pct(s.value).toFixed(1)}%
                    {prev !== null && lost > 0 && (
                      <span style={{ color: "var(--bad)" }}>{"  −"}{lost.toLocaleString()} dropped</span>
                    )}
                  </span>
                </div>
                <div style={{ height: 10, background: "var(--ad-surface2)", borderRadius: 5, overflow: "hidden" }}>
                  <div style={{ width: `${Math.max(pct(s.value), s.value > 0 ? 1.5 : 0)}%`, height: "100%", background: "var(--color-accent)", borderRadius: 5 }} />
                </div>
              </div>
            );
          })}
          <p style={{ fontSize: 11.5, color: "var(--ad-muted2)", margin: "6px 0 0", lineHeight: 1.5 }}>
            The top stage is shoppers who opened a product page, not everyone who
            reached the site — Loam only records these four commerce moments.
            Site-wide traffic needs <code>ANALYTICS_SCRIPT_URL</code>.
          </p>
        </div>
      )}
    </Card>
  );
}

// ── Main dashboard ────────────────────────────────────────────────────────────
export function DashboardCharts({
  kpi: kpiRaw, daily30: daily30Raw, monthly12: monthly12Raw, topProducts: topProductsRaw, byCat: byCatRaw,
  buckets: bucketsRaw, custGrowth: custGrowthRaw, statusRows: statusRowsRaw, viewedProducts: viewedProductsRaw,
  recentOrders: recentOrdersRaw, lowStock: lowStockRaw, funnel: funnelRaw,
}: {
  kpi: KpiTrend;
  daily30: DailyRevenue[];
  monthly12: MonthlyRevenue[];
  topProducts: TopProduct[];
  byCat: CategoryRevenue[];
  buckets: OrderBucket[];
  custGrowth: CustomerGrowth[];
  statusRows: { status: string; count: number }[];
  viewedProducts: { name: string; views: number }[];
  recentOrders: { id: number; status: string; total: number; created_at: string; first_name: string; last_name: string }[];
  lowStock: { id: string; name: string; inventory: number; category: string }[];
  funnel: Funnel;
}) {
  // Null-safe all props — production can return null if a query errors
  const kpi           = kpiRaw           ?? { rev_cur:0, rev_prev:0, ord_cur:0, ord_prev:0, cust_total:0, cust_new:0, open_quotes:0, pending_apps:0, views_30:0, promo_savings:0 };
  const daily30       = daily30Raw       ?? [];
  const monthly12     = monthly12Raw     ?? [];
  const topProducts   = topProductsRaw   ?? [];
  const byCat         = byCatRaw         ?? [];
  const buckets       = bucketsRaw       ?? [];
  const custGrowth    = custGrowthRaw    ?? [];
  const statusRows    = statusRowsRaw    ?? [];
  const viewedProducts= viewedProductsRaw?? [];
  const funnel        = funnelRaw        ?? { viewed: 0, carted: 0, checkout: 0, purchased: 0 };
  const recentOrders  = recentOrdersRaw  ?? [];
  const lowStock      = lowStockRaw      ?? [];

  const [revenueRange, setRevenueRange] = useState<"30d" | "12m">("30d");
  const revenueData = revenueRange === "30d" ? daily30 : monthly12;
  const revenueKey  = revenueRange === "30d" ? "day" : "month";

  const revTrend  = kpi.rev_prev  > 0 ? ((kpi.rev_cur  - kpi.rev_prev)  / kpi.rev_prev  * 100) : 0;
  const ordTrend  = kpi.ord_prev  > 0 ? ((kpi.ord_cur  - kpi.ord_prev)  / kpi.ord_prev  * 100) : 0;
  const aovTrend  = kpi.ord_prev  > 0 ? (((kpi.rev_cur / (kpi.ord_cur || 1)) - (kpi.rev_prev / (kpi.ord_prev || 1))) / (kpi.rev_prev / (kpi.ord_prev || 1)) * 100) : 0;
  const totalOrders = statusRows.reduce((s, r) => s + r.count, 0);

  const STATUS_LABELS: Record<string, string> = { completed: "Completed", processing: "Processing", shipped: "Shipped", pending: "Pending", cancelled: "Cancelled" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>

      {/* ── KPI row ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
        <KpiCard label="Revenue (MTD)"    value={fmt(kpi.rev_cur)}  sub="vs last month"                    color="var(--ok)" trend={revTrend}  icon="💰" />
        <KpiCard label="Orders (MTD)"     value={String(kpi.ord_cur)} sub="vs last month"                  color="var(--info)" trend={ordTrend}  icon="📦" />
        <KpiCard label="Avg Order Value"  value={fmt(kpi.rev_cur / (kpi.ord_cur || 1))} sub="vs last month" color="var(--info)" trend={aovTrend} icon="🎯" />
        <KpiCard label="Customers"        value={String(kpi.cust_total)} sub={`+${kpi.cust_new} last 30 days`} color={ACCENT} icon="👥" />
      </div>

      {/* ── Secondary KPIs ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
        {[
          { label: "Product Views",     value: kpi.views_30.toLocaleString(),   sub: "last 30 days",      color: "var(--info)", icon: "👁️"  },
          { label: "Open Quotes",       value: String(kpi.open_quotes),          sub: "pending action",    color: "var(--warn)", icon: "📋"  },
          { label: "Promo Savings Given", value: fmt(kpi.promo_savings),          sub: "all time",          color: "var(--ok)", icon: "🎟️" },
        ].map(s => (
          <div key={s.label} style={{ background: "var(--ad-surface)", borderRadius: "var(--radius)", padding: "14px 18px", display: "flex", alignItems: "center", gap: 14, borderLeft: `3px solid ${s.color}` }}>
            <span style={{ fontSize: 24 }}>{s.icon}</span>
            <div>
              <p style={{ fontSize: 20, fontWeight: 800, margin: 0, color: "var(--ad-text)" }}>{s.value}</p>
              <p style={{ fontSize: 11, fontWeight: 700, color: "var(--ad-muted2)", margin: "2px 0 0", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</p>
              <p style={{ fontSize: 11, color: "var(--ink-faint)", margin: 0 }}>{s.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Revenue chart ── */}
      <Card
        title="Revenue Over Time"
        subtitle={revenueRange === "30d" ? "Daily — last 30 days" : "Monthly — last 12 months"}
        action={
          <div style={{ display: "flex", background: "var(--ad-surface2)", borderRadius: "var(--radius)", padding: 3 }}>
            {(["30d","12m"] as const).map(r => (
              <button key={r} onClick={() => setRevenueRange(r)} style={{ padding: "5px 14px", borderRadius: "var(--radius)", border: "none", fontSize: 12, fontWeight: 700, cursor: "pointer", background: revenueRange === r ? "white" : "transparent", color: revenueRange === r ? "var(--ink)" : "var(--ink-faint)", boxShadow: revenueRange === r ? "0 1px 3px var(--rule)" : "none" }}>
                {r === "30d" ? "30 Days" : "12 Months"}
              </button>
            ))}
          </div>
        }
      >
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={revenueData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor={ACCENT} stopOpacity={0.2} />
                <stop offset="95%" stopColor={ACCENT} stopOpacity={0}   />
              </linearGradient>
              <linearGradient id="ordGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="var(--info)" stopOpacity={0.15} />
                <stop offset="95%" stopColor="var(--info)" stopOpacity={0}    />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--paper-sunk)" />
            <XAxis dataKey={revenueKey} tick={{ fontSize: 11, fill: "var(--ink-faint)" }} axisLine={false} tickLine={false} />
            <YAxis yAxisId="rev" tick={{ fontSize: 11, fill: "var(--ink-faint)" }} axisLine={false} tickLine={false} tickFormatter={fmtK} />
            <YAxis yAxisId="ord" orientation="right" tick={{ fontSize: 11, fill: "var(--ink-faint)" }} axisLine={false} tickLine={false} />
            <Tooltip content={<ChartTooltip />} />
            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
            <Area yAxisId="rev" type="monotone" dataKey="revenue" name="Revenue" stroke={ACCENT} strokeWidth={2.5} fill="url(#revGrad)" dot={false} activeDot={{ r: 5 }} />
            <Area yAxisId="ord" type="monotone" dataKey="orders"  name="Orders"  stroke="var(--info)" strokeWidth={2} fill="url(#ordGrad)" dot={false} activeDot={{ r: 4 }} />
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      {/* ── Conversion funnel ── */}
      <FunnelCard funnel={funnel} />

      {/* ── Row: Order status donut + Top products bar ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: 20 }}>

        <Card title="Order Status" subtitle="All time breakdown">
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={statusRows} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3}>
                {statusRows.map((row, i) => (
                  <Cell key={row.status} fill={STATUS_COLORS[row.status] ?? COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v, n) => [v, STATUS_LABELS[String(n)] ?? n]} />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
            {statusRows.map((row, i) => (
              <div key={row.status} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ width: 10, height: 10, borderRadius: "var(--radius)", background: STATUS_COLORS[row.status] ?? COLORS[i % COLORS.length] }} />
                  <span style={{ fontSize: 12, color: "var(--ad-muted)", textTransform: "capitalize" }}>{row.status}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--ad-text)" }}>{row.count}</span>
                  <span style={{ fontSize: 11, color: "var(--ink-faint)" }}>{totalOrders > 0 ? ((row.count / totalOrders) * 100).toFixed(0) : 0}%</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Top Products by Revenue" subtitle="All time, non-cancelled orders">
          {topProducts.length === 0 ? (
            <p style={{ color: "var(--ad-muted2)", fontSize: 13, textAlign: "center", padding: "40px 0" }}>No product data yet</p>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={topProducts.filter(p => p.name).map(p => ({ ...p, name: p.name.length > 28 ? p.name.slice(0, 28) + "…" : p.name }))} layout="vertical" margin={{ top: 0, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--paper-sunk)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "var(--ink-faint)" }} axisLine={false} tickLine={false} tickFormatter={fmtK} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} axisLine={false} tickLine={false} width={160} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="revenue" name="Revenue" fill={ACCENT} radius={[0, 4, 4, 0]}>
                  {topProducts.map((_, i) => <Cell key={i} fill={i === 0 ? ACCENT : `${ACCENT}${Math.round(220 - i * 20).toString(16)}`} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      {/* ── Row: Category revenue + Customer growth ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 20 }}>

        <Card title="Revenue by Category" subtitle="All time breakdown">
          {byCat.length === 0 ? (
            <p style={{ color: "var(--ad-muted2)", fontSize: 13, textAlign: "center", padding: "40px 0" }}>No data yet</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={byCat} margin={{ top: 5, right: 10, left: 0, bottom: 40 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--paper-sunk)" vertical={false} />
                <XAxis dataKey="category" tick={{ fontSize: 10, fill: "var(--ink-faint)" }} axisLine={false} tickLine={false} angle={-30} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 11, fill: "var(--ink-faint)" }} axisLine={false} tickLine={false} tickFormatter={fmtK} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="revenue" name="Revenue" radius={[4, 4, 0, 0]}>
                  {byCat.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card title="New Customers" subtitle="Last 6 months">
          {custGrowth.length === 0 ? (
            <p style={{ color: "var(--ad-muted2)", fontSize: 13, textAlign: "center", padding: "40px 0" }}>No data yet</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={custGrowth} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--paper-sunk)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--ink-faint)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "var(--ink-faint)" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="count" name="New Customers" fill={NAVY} radius={[4, 4, 0, 0]}>
                  {custGrowth.map((_, i) => <Cell key={i} fill={i === custGrowth.length - 1 ? ACCENT : NAVY} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      {/* ── Row: Order size distribution + Most viewed ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>

        <Card title="Order Size Distribution" subtitle="Number of orders by value range">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={buckets} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--paper-sunk)" vertical={false} />
              <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "var(--ink-faint)" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "var(--ink-faint)" }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="count" name="Orders" radius={[4, 4, 0, 0]}>
                {buckets.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Most Viewed Products" subtitle="Last 30 days">
          {viewedProducts.length === 0 ? (
            <p style={{ color: "var(--ad-muted2)", fontSize: 13, textAlign: "center", padding: "40px 0" }}>No view data yet</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
              {viewedProducts.map((p, i) => {
                const maxViews = viewedProducts[0]?.views ?? 1;
                const pct = (p.views / maxViews) * 100;
                return (
                  <div key={p.name}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ad-text2)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginRight: 8 }}>{p.name}</span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "var(--ad-text)", flexShrink: 0 }}>{p.views} views</span>
                    </div>
                    <div style={{ height: 5, borderRadius: "var(--radius)", background: "var(--ad-surface2)", overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${pct}%`, background: COLORS[i % COLORS.length], borderRadius: 3 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* ── Row: Recent orders + Low stock ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 20 }}>

        <Card title="Recent Orders" action={<Link href="/admin/orders" style={{ fontSize: 12, color: ACCENT, textDecoration: "none", fontWeight: 700 }}>View all →</Link>}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr>
                {["Order", "Customer", "Date", "Total", "Status"].map(h => (
                  <th key={h} style={{ padding: "0 0 10px", textAlign: "left", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--ad-muted2)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recentOrders.map(o => {
                const sc = STATUS_COLORS[o.status] ?? "var(--ink-faint)";
                return (
                  <tr key={o.id} style={{ borderTop: "1px solid var(--paper-raised)" }}>
                    <td style={{ padding: "10px 0", fontWeight: 700 }}>
                      <Link href={`/admin/orders/${o.id}`} style={{ color: ACCENT, textDecoration: "none" }}>#{o.id}</Link>
                    </td>
                    <td style={{ padding: "10px 8px 10px 0", color: "var(--ad-text2)" }}>{o.first_name ? `${o.first_name} ${o.last_name}` : "Guest"}</td>
                    <td style={{ padding: "10px 8px 10px 0", color: "var(--ad-muted2)", fontSize: 11 }}>
                      {new Date(o.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </td>
                    <td style={{ padding: "10px 8px 10px 0", fontWeight: 700 }}>{fmt(Number(o.total))}</td>
                    <td style={{ padding: "10px 0" }}>
                      <span style={{ padding: "2px 8px", borderRadius: "var(--radius)", fontSize: 10, fontWeight: 700, textTransform: "uppercase", background: `${sc}22`, color: sc }}>
                        {o.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>

        <Card title="⚠️ Low Stock" action={<Link href="/admin/products" style={{ fontSize: 12, color: ACCENT, textDecoration: "none", fontWeight: 700 }}>View all →</Link>}>
          {lowStock.length === 0 ? (
            <p style={{ color: "var(--ad-muted2)", fontSize: 13, textAlign: "center", padding: "32px 0" }}>All products well stocked ✓</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {lowStock.map(p => (
                <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--paper-raised)" }}>
                  <div style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                    <p style={{ fontSize: 12, fontWeight: 600, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</p>
                    <p style={{ fontSize: 10, color: "var(--ad-muted2)", margin: "2px 0 0" }}>{p.category}</p>
                  </div>
                  <span style={{ padding: "2px 10px", borderRadius: "var(--radius)", fontSize: 11, fontWeight: 700, flexShrink: 0, background: p.inventory <= 5 ? "var(--bad-bg)" : "var(--warn-bg)", color: p.inventory <= 5 ? "var(--bad)" : "var(--warn)" }}>
                    {p.inventory} left
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
