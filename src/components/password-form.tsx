'use client';

import { useActionState } from "react";
import { changePasswordAction } from "@/app/actions/profile";
import { useRef } from "react";

const initial: { error?: string; success?: string } = {};

export function PasswordForm() {
  const [state, formAction, pending] = useActionState(changePasswordAction, initial);
  const formRef = useRef<HTMLFormElement>(null);

  // Clear form on success
  if (state?.success && formRef.current) {
    formRef.current.reset();
  }

  return (
    <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--color-border)", overflow: "hidden" }}>
      <div style={{ padding: "16px 24px", borderBottom: "1px solid var(--color-border)" }}>
        <h2 style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>Change Password</h2>
        <p style={{ fontSize: 13, color: "var(--color-muted)", margin: "4px 0 0" }}>Use a strong password of at least 8 characters</p>
      </div>
      <form ref={formRef} action={formAction} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>

        {state?.error && (
          <div style={{ background: "var(--bad-bg)", border: "1px solid var(--bad)", borderRadius: "var(--radius)", padding: "10px 14px", color: "var(--bad)", fontSize: 13 }}>
            {state.error}
          </div>
        )}
        {state?.success && (
          <div style={{ background: "var(--ok-bg)", border: "1px solid var(--ok)", borderRadius: "var(--radius)", padding: "10px 14px", color: "var(--ok)", fontSize: 13 }}>
            {state.success}
          </div>
        )}

        <div>
          <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Current Password</label>
          <input
            name="current" type="password" required placeholder="••••••••"
            style={{ width: "100%", padding: "9px 12px", borderRadius: "var(--radius)", fontSize: 14, border: "1px solid var(--color-border)", outline: "none", boxSizing: "border-box" }}
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>New Password</label>
            <input
              name="newPass" type="password" required placeholder="Min. 8 characters"
              style={{ width: "100%", padding: "9px 12px", borderRadius: "var(--radius)", fontSize: 14, border: "1px solid var(--color-border)", outline: "none", boxSizing: "border-box" }}
            />
          </div>
          <div>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Confirm New Password</label>
            <input
              name="confirm" type="password" required placeholder="••••••••"
              style={{ width: "100%", padding: "9px 12px", borderRadius: "var(--radius)", fontSize: 14, border: "1px solid var(--color-border)", outline: "none", boxSizing: "border-box" }}
            />
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="submit" disabled={pending}
            style={{
              padding: "9px 24px", borderRadius: "var(--radius)", border: "none",
              background: pending ? "var(--ink-faint)" : "var(--color-foreground)",
              color: "var(--paper)", fontWeight: 700, fontSize: 14, cursor: pending ? "not-allowed" : "pointer",
            }}
          >
            {pending ? "Updating..." : "Update Password"}
          </button>
        </div>
      </form>
    </div>
  );
}
