"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { requestPasswordReset } from "@/app/actions/password-reset";

export default function ForgotPasswordPage() {
  const [email, setEmail]     = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError]     = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit() {
    setError("");
    if (!email.trim()) { setError("Please enter your email address"); return; }
    startTransition(async () => {
      const res = await requestPasswordReset(email);
      if (res.ok) setSubmitted(true);
      else setError(res.error ?? "Something went wrong");
    });
  }

  if (submitted) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center",
        justifyContent: "center", background: "var(--paper-sunk)", padding: 20 }}>
        <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", padding: "44px 40px",
          maxWidth: 440, width: "100%", textAlign: "center",
          boxShadow: "0 4px 24px var(--paper-sunk)" }}>
          <div style={{ width: 64, height: 64, borderRadius: "var(--radius)", background: "var(--ok-bg)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 30, margin: "0 auto 20px" }}>✉️</div>
          <h1 style={{ fontSize: 22, fontWeight: 900, color: "var(--ink)", margin: "0 0 10px" }}>
            Check your email
          </h1>
          <p style={{ fontSize: 14, color: "var(--ink-muted)", lineHeight: 1.7, margin: "0 0 6px" }}>
            If an account exists for <strong style={{ color: "var(--ink)" }}>{email}</strong>,
            we've sent a password reset link to that address.
          </p>
          <p style={{ fontSize: 13, color: "var(--ink-faint)", margin: "0 0 28px" }}>
            The link expires in 1 hour. Check your spam folder if you don't see it.
          </p>
          <Link className="on-dark" href="/login" style={{ display: "inline-block", padding: "10px 28px",
            background: "var(--ink)", color: "var(--color-accent)", borderRadius: "var(--radius)",
            fontSize: 14, fontWeight: 800, textDecoration: "none" }}>
            Back to Login
          </Link>
          <p style={{ fontSize: 12, color: "var(--ink-faint)", marginTop: 16 }}>
            Didn't get it?{" "}
            <button onClick={() => { setSubmitted(false); setEmail(""); }}
              style={{ background: "none", border: "none", color: "var(--color-accent)",
                fontWeight: 700, cursor: "pointer", fontSize: 12 }}>
              Try again
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center",
      justifyContent: "center", background: "var(--paper-sunk)", padding: 20 }}>
      <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", padding: "44px 40px",
        maxWidth: 440, width: "100%",
        boxShadow: "0 4px 24px var(--paper-sunk)" }}>

        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <Link href="/" style={{ fontSize: 22, fontWeight: 900, textDecoration: "none",
            color: "var(--ink)", display: "block", marginBottom: 24 }}>
            Lo<span style={{ color: "var(--color-accent)" }}>a</span>m
          </Link>
          <div style={{ width: 56, height: 56, borderRadius: "var(--radius)", background: "var(--warn-bg)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 26, margin: "0 auto 14px" }}>🔑</div>
          <h1 style={{ fontSize: 22, fontWeight: 900, color: "var(--ink)", margin: "0 0 8px" }}>
            Forgot your password?
          </h1>
          <p style={{ fontSize: 14, color: "var(--ink-muted)", margin: 0, lineHeight: 1.6 }}>
            No problem. Enter your email and we'll send you a reset link.
          </p>
        </div>

        {error && (
          <div style={{ background: "var(--bad-bg)", color: "var(--bad)", padding: "10px 14px",
            borderRadius: "var(--radius)", fontSize: 13, fontWeight: 600, marginBottom: 18 }}>
            ⚠ {error}
          </div>
        )}

        <div style={{ marginBottom: 18 }}>
          <label style={{ display: "block", fontSize: 13, fontWeight: 700,
            color: "var(--ink-body)", marginBottom: 6 }}>Email Address</label>
          <input
            type="email" value={email}
            onChange={e => setEmail(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSubmit()}
            placeholder="you@example.com"
            autoFocus
            style={{ width: "100%", padding: "11px 14px", borderRadius: "var(--radius)", fontSize: 14,
              border: "1.5px solid var(--rule)", outline: "none",
              boxSizing: "border-box" as const }} />
        </div>

        <button onClick={handleSubmit} disabled={isPending}
          style={{ width: "100%", padding: "12px 0",
            background: isPending ? "var(--ink-faint)" : "var(--ink)",
            color: "var(--color-accent)", border: "none", borderRadius: "var(--radius)",
            fontSize: 15, fontWeight: 800,
            cursor: isPending ? "not-allowed" : "pointer",
            marginBottom: 16 }}>
          {isPending ? "Sending…" : "Send Reset Link"}
        </button>

        <p style={{ textAlign: "center", fontSize: 13, color: "var(--ink-faint)", margin: 0 }}>
          Remember your password?{" "}
          <Link href="/login" style={{ color: "var(--color-accent)", fontWeight: 700,
            textDecoration: "none" }}>Sign in</Link>
        </p>
      </div>
    </div>
  );
}
