"use client";

// Replaces the root layout entirely when a render fails above it, so this
// file must render its own <html> and <body> and depend on no providers.

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, -apple-system, sans-serif", background: "#f7f4ed", color: "#1f1d18" }}>
        <main style={{
          minHeight: "100vh", display: "flex", alignItems: "center",
          justifyContent: "center", padding: 24,
        }}>
          <div style={{ maxWidth: 480, textAlign: "center" }}>
            <p style={{
              fontSize: 11, fontWeight: 800, letterSpacing: "0.12em",
              textTransform: "uppercase", color: "#c4703e", margin: "0 0 12px",
            }}>
              Something went wrong
            </p>
            <h1 style={{ fontSize: 28, fontWeight: 800, margin: "0 0 12px", lineHeight: 1.2 }}>
              This page failed to load
            </h1>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "#5c574e", margin: "0 0 24px" }}>
              The error has been recorded. Try again, and if it keeps happening
              the details are in the admin error log.
            </p>
            {error.digest && (
              <p style={{ fontSize: 12, color: "#8a8378", margin: "0 0 24px", fontFamily: "ui-monospace, monospace" }}>
                Reference: {error.digest}
              </p>
            )}
            <button
              onClick={reset}
              style={{
                padding: "11px 24px", borderRadius: 7, border: "none",
                background: "#2d3a2e", color: "#f7f4ed",
                fontSize: 14, fontWeight: 700, cursor: "pointer",
              }}
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
