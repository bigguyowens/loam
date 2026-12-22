"use client";

import { useState, useTransition } from "react";
import { createImpersonationToken } from "@/app/actions/impersonation";

export function ImpersonateButton({ userId, userName, compact = false }: {
  userId: number;
  userName: string;
  compact?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError]           = useState("");
  const [showConfirm, setShowConfirm] = useState(false);

  function handleImpersonate() {
    setError("");
    startTransition(async () => {
      const res = await createImpersonationToken(userId);
      if (res.ok && res.token) {
        window.open(`/api/impersonate?token=${res.token}`, "_blank", "noopener");
        setShowConfirm(false);
      } else {
        setError(res.error ?? "Failed to start impersonation");
      }
    });
  }

  // ── Compact version — lives in the dark header bar ────────────────────
  if (compact) {
    return (
      <div>
        {error && (
          <p style={{ fontSize: 11, color: "var(--bad)", margin: "0 0 4px" }}>⚠ {error}</p>
        )}
        {showConfirm ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 12, color: "var(--ink-faint)" }}>Open as {userName.split(" ")[0]}?</span>
            <button onClick={handleImpersonate} disabled={isPending} style={{
              padding: "5px 12px", borderRadius: "var(--radius)", border: "none",
              background: isPending ? "var(--ink-faint)" : "var(--color-accent)",
              color: "var(--paper)", fontSize: 11, fontWeight: 800,
              cursor: isPending ? "not-allowed" : "pointer" }}>
              {isPending ? "…" : "👁 Yes"}
            </button>
            <button onClick={() => setShowConfirm(false)} style={{
              padding: "5px 10px", borderRadius: "var(--radius)",
              background: "transparent", border: "1px solid var(--ink-body)",
              color: "var(--ink-faint)", fontSize: 11, cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        ) : (
          <button onClick={() => setShowConfirm(true)} style={{
            padding: "7px 14px", borderRadius: "var(--radius)", border: "1px solid var(--color-accent)",
            background: "transparent", color: "var(--color-accent)",
            fontSize: 12, fontWeight: 700, cursor: "pointer",
            display: "flex", alignItems: "center", gap: 5,
            whiteSpace: "nowrap" as const,
          }}>
            👁 View as Customer
          </button>
        )}
      </div>
    );
  }

  // ── Full version — sidebar card ───────────────────────────────────────
  return (
    <div>
      {error && (
        <p style={{ fontSize: 12, color: "var(--bad)", fontWeight: 700,
          background: "var(--bad-bg)", padding: "6px 10px", borderRadius: "var(--radius)",
          margin: "0 0 8px" }}>
          ⚠ {error}
        </p>
      )}
      {showConfirm ? (
        <div style={{ background: "var(--paper-sunk)", border: "1px solid var(--paper-sunk)",
          borderRadius: "var(--radius)", padding: "12px 14px" }}>
          <p style={{ fontSize: 13, fontWeight: 700, color: "var(--color-accent)", margin: "0 0 4px" }}>
            Open session as {userName}?
          </p>
          <p style={{ fontSize: 12, color: "var(--ink-muted)", margin: "0 0 12px", lineHeight: 1.5 }}>
            A new tab will open with you authenticated as this customer. The session is
            tracked for audit purposes and expires in 30 minutes.
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={handleImpersonate} disabled={isPending} style={{
              padding: "7px 16px", borderRadius: "var(--radius)", border: "none",
              background: isPending ? "var(--ink-faint)" : "var(--color-accent)",
              color: "var(--paper)", fontSize: 12, fontWeight: 800,
              cursor: isPending ? "not-allowed" : "pointer" }}>
              {isPending ? "Opening…" : "👁 Open New Tab"}
            </button>
            <button onClick={() => setShowConfirm(false)} style={{
              padding: "7px 14px", borderRadius: "var(--radius)", fontSize: 12, fontWeight: 600,
              background: "transparent", border: "1px solid var(--crm-border, var(--rule))",
              color: "var(--crm-muted, var(--ink-muted))", cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button onClick={() => setShowConfirm(true)} style={{
          width: "100%", padding: "9px 0", borderRadius: "var(--radius)",
          background: "transparent", border: "1px dashed var(--color-accent)",
          color: "var(--color-accent)", fontSize: 12, fontWeight: 700,
          cursor: "pointer", display: "flex", alignItems: "center",
          justifyContent: "center", gap: 6 }}>
          👁 Impersonate Customer
        </button>
      )}
    </div>
  );
}
