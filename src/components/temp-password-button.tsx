"use client";

import { useState, useTransition } from "react";
import { issueTempPassword } from "@/app/actions/temp-password";

export function TempPasswordButton({ userId, userName }: {
  userId: number;
  userName: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{ tempPassword: string; issuedAt: string } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  function handleIssue() {
    setError("");
    startTransition(async () => {
      const res = await issueTempPassword(userId);
      if (res.ok && res.tempPassword) {
        setResult({ tempPassword: res.tempPassword, issuedAt: new Date().toLocaleTimeString() });
        setShowConfirm(false);
      } else {
        setError(res.error ?? "Failed to issue temporary password");
      }
    });
  }

  function handleCopy() {
    if (!result) return;
    navigator.clipboard.writeText(result.tempPassword);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleReset() {
    setResult(null);
    setShowConfirm(false);
    setError("");
  }

  if (result) {
    return (
      <div style={{ background: "var(--warn-bg)", border: "1px solid var(--warn-bg)",
        borderRadius: "var(--radius)", padding: "16px 18px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <span style={{ fontSize: 16 }}>🔐</span>
          <p style={{ fontSize: 13, fontWeight: 800, color: "var(--warn)", margin: 0 }}>
            Temporary Password Issued
          </p>
        </div>
        <p style={{ fontSize: 12, color: "var(--ink-muted)", margin: "0 0 10px" }}>
          Share this with {userName}. It expires in 24 hours and they'll be forced to change it on login.
        </p>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <code style={{ flex: 1, background: "var(--paper)", border: "1px solid var(--warn-bg)",
            borderRadius: "var(--radius)", padding: "8px 12px", fontSize: 15, fontWeight: 800,
            color: "var(--ink)", letterSpacing: "0.05em", fontFamily: "monospace" }}>
            {result.tempPassword}
          </code>
          <button onClick={handleCopy} style={{ padding: "8px 14px", borderRadius: "var(--radius)",
            background: copied ? "var(--ok)" : "var(--ink)", color: copied ? "var(--paper)" : "var(--color-accent)",
            border: "none", fontSize: 12, fontWeight: 700, cursor: "pointer",
            flexShrink: 0 }}>
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>
        <p style={{ fontSize: 11, color: "var(--ink-faint)", margin: "0 0 10px" }}>
          Issued at {result.issuedAt} · Valid for 24 hours
        </p>
        <button onClick={handleReset} style={{ fontSize: 12, color: "var(--ink-faint)",
          background: "none", border: "none", cursor: "pointer",
          textDecoration: "underline", padding: 0 }}>
          Issue another
        </button>
      </div>
    );
  }

  return (
    <div>
      {error && (
        <p style={{ fontSize: 12, color: "var(--bad)", fontWeight: 700,
          background: "var(--bad-bg)", padding: "6px 10px", borderRadius: "var(--radius)",
          marginBottom: 8 }}>⚠ {error}</p>
      )}

      {showConfirm ? (
        <div style={{ background: "var(--warn-bg)", border: "1px solid var(--warn-bg)",
          borderRadius: "var(--radius)", padding: "12px 14px" }}>
          <p style={{ fontSize: 13, fontWeight: 700, color: "var(--warn)", margin: "0 0 4px" }}>
            Issue temp password to {userName}?
          </p>
          <p style={{ fontSize: 12, color: "var(--ink-muted)", margin: "0 0 12px" }}>
            This will override their current password and force them to change it on next login.
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={handleIssue} disabled={isPending} style={{
              padding: "7px 16px", borderRadius: "var(--radius)", border: "none",
              background: isPending ? "var(--ink-faint)" : "var(--ink)",
              color: "var(--color-accent)", fontSize: 12, fontWeight: 800,
              cursor: isPending ? "not-allowed" : "pointer" }}>
              {isPending ? "Issuing…" : "Yes, Issue Password"}
            </button>
            <button onClick={() => setShowConfirm(false)} style={{
              padding: "7px 14px", borderRadius: "var(--radius)",
              background: "transparent", border: "1px solid var(--rule)",
              color: "var(--ink-muted)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button onClick={() => setShowConfirm(true)} style={{
          width: "100%", padding: "9px 0", borderRadius: "var(--radius)",
          background: "transparent", border: "1px dashed var(--rule-firm)",
          color: "var(--ink-muted)", fontSize: 12, fontWeight: 700,
          cursor: "pointer", display: "flex", alignItems: "center",
          justifyContent: "center", gap: 6 }}>
          🔐 Issue Temporary Password
        </button>
      )}
    </div>
  );
}
