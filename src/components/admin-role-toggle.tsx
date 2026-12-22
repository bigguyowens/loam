'use client';

import { useState, useTransition } from "react";
import { toggleAdminRoleAction } from "@/app/actions/admin-role";

export function AdminRoleToggle({ userId, currentRole }: { userId: number; currentRole: string }) {
  const [role, setRole] = useState(currentRole);
  const [pending, startTransition] = useTransition();
  const isAdmin = role === "admin";

  function handleToggle() {
    const next = isAdmin ? "customer" : "admin";
    setRole(next);
    startTransition(() => toggleAdminRoleAction(userId, next === "admin"));
  }

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{
          padding: "3px 12px", borderRadius: "var(--radius)", fontSize: 12, fontWeight: 700,
          textTransform: "uppercase",
          background: isAdmin ? "var(--paper-sunk)" : "var(--paper-sunk)",
          color: isAdmin ? "var(--color-accent)" : "var(--ink-muted)",
        }}>
          {role}
        </span>
        {isAdmin && <span style={{ fontSize: 12, color: "var(--ink-faint)" }}>Has admin access</span>}
      </div>
      <button
        onClick={handleToggle}
        disabled={pending}
        style={{
          padding: "7px 16px", borderRadius: "var(--radius)", border: "none", cursor: pending ? "not-allowed" : "pointer",
          fontWeight: 700, fontSize: 13, transition: "all 0.15s",
          background: isAdmin ? "var(--bad-bg)" : "var(--paper-sunk)",
          color: isAdmin ? "var(--bad)" : "var(--color-accent)",
          opacity: pending ? 0.6 : 1,
        }}
      >
        {pending ? "Saving..." : isAdmin ? "Revoke Admin" : "Make Admin"}
      </button>
    </div>
  );
}
