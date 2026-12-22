import { validateResetToken } from "@/app/actions/password-reset";
import { ResetPasswordClient } from "./reset-password-client";
import Link from "next/link";

export default async function ResetPasswordPage({
  searchParams,
}: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;

  // No token at all
  if (!token) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center",
        justifyContent: "center", background: "var(--paper-sunk)", padding: 20 }}>
        <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", padding: "44px 40px",
          maxWidth: 440, width: "100%", textAlign: "center",
          boxShadow: "0 4px 24px var(--paper-sunk)" }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🔗</div>
          <h1 style={{ fontSize: 22, fontWeight: 900, color: "var(--ink)", margin: "0 0 10px" }}>
            Invalid Reset Link
          </h1>
          <p style={{ fontSize: 14, color: "var(--ink-muted)", margin: "0 0 24px", lineHeight: 1.6 }}>
            This password reset link is invalid or missing. Please request a new one.
          </p>
          <Link className="on-dark" href="/forgot-password" style={{ display: "inline-block", padding: "10px 24px",
            background: "var(--ink)", color: "var(--color-accent)", borderRadius: "var(--radius)",
            fontSize: 14, fontWeight: 800, textDecoration: "none" }}>
            Request New Link
          </Link>
        </div>
      </div>
    );
  }

  const validation = await validateResetToken(token);

  if (!validation.valid) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center",
        justifyContent: "center", background: "var(--paper-sunk)", padding: 20 }}>
        <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", padding: "44px 40px",
          maxWidth: 440, width: "100%", textAlign: "center",
          boxShadow: "0 4px 24px var(--paper-sunk)" }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>
            {validation.expired ? "⏰" : "🚫"}
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 900, color: "var(--ink)", margin: "0 0 10px" }}>
            {validation.expired ? "Link Expired" : "Link Already Used"}
          </h1>
          <p style={{ fontSize: 14, color: "var(--ink-muted)", margin: "0 0 24px", lineHeight: 1.6 }}>
            {validation.error}
            {validation.expired && " Reset links expire after 1 hour."}
          </p>
          <Link className="on-dark" href="/forgot-password" style={{ display: "inline-block", padding: "10px 24px",
            background: "var(--ink)", color: "var(--color-accent)", borderRadius: "var(--radius)",
            fontSize: 14, fontWeight: 800, textDecoration: "none", marginRight: 10 }}>
            Request New Link
          </Link>
          <Link href="/login" style={{ display: "inline-block", padding: "10px 20px",
            background: "transparent", border: "1px solid var(--rule)",
            color: "var(--ink-muted)", borderRadius: "var(--radius)",
            fontSize: 14, fontWeight: 700, textDecoration: "none" }}>
            Back to Login
          </Link>
        </div>
      </div>
    );
  }

  return <ResetPasswordClient token={token} />;
}
