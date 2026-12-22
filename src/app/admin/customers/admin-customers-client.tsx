"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { updateUserRole } from "@/app/actions/admin-role";

type User = {
  id: number; first_name: string; last_name: string; email: string;
  role: string; created_at: string; order_count: number; total_spent: number;
  geo_city: string | null; geo_region_code: string | null;
};

type Tab = "all" | "customer" | "admin";

const ROLE_META: Record<string, { label: string; bg: string; color: string; avatarBg: string }> = {
  admin:    { label: "Admin",    bg: "var(--paper-sunk)", color: "var(--color-accent)", avatarBg: "var(--color-accent)" },
  customer: { label: "Customer", bg: "var(--paper-sunk)", color: "var(--ink-body)", avatarBg: "var(--info)" },
};

const ROLES_FOR_CHANGE: Record<string, string[]> = {
  admin:    ["admin", "customer"],
  customer: ["admin", "customer"],
};

export function AdminCustomersClient({ users }: { users: User[] }) {
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "all",      label: "All",       count: users.length },
    { key: "customer", label: "Customers", count: users.filter(u => u.role === "customer").length },
    { key: "admin",    label: "Admins",    count: users.filter(u => u.role === "admin").length },
  ];

  const filtered = users.filter(u => {
    const matchTab = tab === "all" || u.role === tab;
    const matchSearch = !search ||
      `${u.first_name} ${u.last_name} ${u.email}`.toLowerCase().includes(search.toLowerCase());
    return matchTab && matchSearch;
  });

  return (
    <div>
      {/* Tabs */}
      <div style={{ display: "flex", gap: 0, borderBottom: "1px solid var(--ad-border)",
        marginBottom: 16, overflowX: "auto" }}>
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)} style={{
            padding: "10px 16px", fontWeight: 700, fontSize: 13, cursor: "pointer",
            background: "none", border: "none", whiteSpace: "nowrap",
            borderBottom: tab === t.key ? "2px solid var(--color-accent)" : "2px solid transparent",
            color: tab === t.key ? "var(--color-accent)" : "var(--ad-muted)",
            display: "flex", alignItems: "center", gap: 6,
          }}>
            {t.label}
            <span style={{ fontSize: 11, fontWeight: 700, padding: "1px 7px", borderRadius: "var(--radius)",
              background: tab === t.key ? "var(--paper-sunk)" : "var(--ad-surface2)",
              color: tab === t.key ? "var(--color-accent)" : "var(--ad-muted2)" }}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Search */}
      <div style={{ position: "relative", marginBottom: 16, maxWidth: 360 }}>
        <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)",
          color: "var(--ad-muted2)", fontSize: 14 }}>🔍</span>
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by name or email..."
          style={{ width: "100%", padding: "8px 12px 8px 32px", borderRadius: "var(--radius)", fontSize: 13,
            border: "1px solid var(--ad-border)", background: "var(--ad-surface)",
            color: "var(--ad-text)", outline: "none", boxSizing: "border-box" as const }} />
      </div>

      {/* Table */}
      <div style={{ background: "var(--ad-surface)", borderRadius: "var(--radius)",
        overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ background: "var(--ad-surface2)" }}>
              {["User", "Email", "Role", "Orders", "Spent", "Joined", ""].map(h => (
                <th key={h} style={{ padding: "10px 16px", textAlign: "left", fontSize: 11,
                  fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em",
                  color: "var(--ad-muted2)" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={8} style={{ padding: "40px 24px", textAlign: "center",
                color: "var(--ad-muted)" }}>No users found</td></tr>
            ) : filtered.map(u => (
              <UserRow key={u.id} user={u} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function UserRow({ user }: { user: User }) {
  const [role, setRole] = useState(user.role);
  const [changing, setChanging] = useState(false);
  const [, startT] = useTransition();
  const meta = ROLE_META[role] ?? ROLE_META.customer;
  const roleOptions = ROLES_FOR_CHANGE[role] ?? ["customer"];

  function changeRole(newRole: string) {
    startT(async () => {
      await updateUserRole(user.id, newRole);
      setRole(newRole);
      setChanging(false);
    });
  }

  return (
    <tr style={{ borderTop: "1px solid var(--ad-border2)" }}>
      {/* User */}
      <td style={{ padding: "12px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 32, height: 32, borderRadius: "var(--radius)", background: meta.avatarBg,
            display: "flex", alignItems: "center", justifyContent: "center",
            color: "var(--paper)", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
            {user.first_name[0]}{user.last_name[0]}
          </div>
          <span style={{ fontWeight: 600, color: "var(--ad-text)" }}>
            {user.first_name} {user.last_name}
          </span>
        </div>
      </td>

      {/* Email */}
      <td style={{ padding: "12px 16px", color: "var(--ad-muted)" }}>{user.email}</td>

      {/* Role — click to change */}
      <td style={{ padding: "12px 16px" }}>
        {changing ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {roleOptions.map(r => (
              <button key={r} onClick={() => changeRole(r)} style={{
                padding: "4px 10px", borderRadius: "var(--radius)", fontSize: 11, fontWeight: 700,
                cursor: "pointer", border: `1px solid ${r === role ? "var(--color-accent)" : "var(--ad-border)"}`,
                background: r === role ? "var(--paper-sunk)" : "var(--ad-surface)",
                color: r === role ? "var(--color-accent)" : "var(--ad-text2)", textTransform: "capitalize",
              }}>{r.replace("_", " ")}</button>
            ))}
            <button onClick={() => setChanging(false)} style={{ fontSize: 11, color: "var(--ad-muted)",
              background: "none", border: "none", cursor: "pointer", textAlign: "left" }}>Cancel</button>
          </div>
        ) : (
          <button onClick={() => setChanging(true)} title="Click to change role"
            style={{ padding: "3px 10px", borderRadius: "var(--radius)", fontSize: 11, fontWeight: 700,
              textTransform: "uppercase", background: meta.bg, color: meta.color,
              border: "none", cursor: "pointer" }}>
            {meta.label}
          </button>
        )}
      </td>

      {/* Orders */}
      <td style={{ padding: "12px 16px", fontWeight: 600 }}>{user.order_count}</td>

      {/* Spent */}
      <td style={{ padding: "12px 16px", fontWeight: 700,
        color: user.total_spent > 0 ? "var(--ad-text)" : "var(--ad-muted2)" }}>
        ${Number(user.total_spent).toFixed(2)}
      </td>

      {/* Joined */}
      <td style={{ padding: "12px 16px", color: "var(--ad-muted2)" }}>
        {new Date(user.created_at).toLocaleDateString("en-US",
          { month: "short", day: "numeric", year: "numeric" })}
      </td>

      {/* Actions */}
      <td style={{ padding: "12px 16px" }}>
        <div style={{ display: "flex", gap: 8 }}>
          <Link href={`/admin/customers/${user.id}`}
            style={{ color: "var(--color-accent)", textDecoration: "none", fontSize: 12, fontWeight: 600 }}>
            View →
          </Link>
        </div>
      </td>
    </tr>
  );
}
