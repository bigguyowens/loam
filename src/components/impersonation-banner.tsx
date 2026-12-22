"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type ImpersonationCtx = {
  impersonatorName: string;
  impersonatorRole: string;
  targetName: string;
  targetUserId: number;
  returnUrl: string;
  logId: number;
};

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

export function ImpersonationBanner() {
  const [ctx, setCtx] = useState<ImpersonationCtx | null>(null);
  const router = useRouter();

  useEffect(() => {
    const raw = getCookie("bs_impersonating");
    if (raw) {
      try { setCtx(JSON.parse(raw)); } catch {}
    }
  }, []);

  if (!ctx) return null;

  function handleEnd() {
    window.location.href = "/api/impersonate/end";
  }

  const roleLabel = "Admin";

  return (
    <div style={{
      position: "fixed", top: 0, left: 0, right: 0, zIndex: 9999,
      background: "var(--color-accent)",
      display: "flex", alignItems: "center", justifyContent: "space-between",
      padding: "0 20px", height: 44,
      }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 16 }}>👁</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: "var(--paper)" }}>
          Viewing as{" "}
          <strong style={{ textDecoration: "underline" }}>{ctx.targetName}</strong>
          {" "}—{" "}
          <span style={{ fontWeight: 400, opacity: 0.85 }}>
            Impersonated by {ctx.impersonatorName} ({roleLabel})
          </span>
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
          Session expires in 30 minutes
        </span>
        <button
          onClick={handleEnd}
          style={{
            padding: "6px 16px", background: "var(--paper)", color: "var(--color-accent)",
            border: "none", borderRadius: "var(--radius)", fontSize: 12, fontWeight: 800,
            cursor: "pointer",
          }}>
          ✕ End Session
        </button>
      </div>
    </div>
  );
}
