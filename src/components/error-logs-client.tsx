"use client";

import { useState, useTransition } from "react";
import type { ErrorLog } from "@/app/admin/error-logs/page";

const LEVEL_STYLES: Record<string, { bg: string; color: string; label: string }> = {
  error: { bg: "var(--bad-bg)", color: "var(--bad)", label: "ERROR" },
  warn:  { bg: "var(--warn-bg)", color: "var(--warn)", label: "WARN"  },
  info:  { bg: "var(--info-bg)", color: "var(--info)", label: "INFO"  },
};

async function clearLogsAction() {
  await fetch("/api/log-error/clear", { method: "POST" });
}

export function ErrorLogsClient({ logs: initial }: { logs: ErrorLog[] }) {
  const [logs, setLogs]         = useState(initial);
  const [filter, setFilter]     = useState<string>("all");
  const [search, setSearch]     = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  const filtered = logs.filter(log => {
    const matchLevel  = filter === "all" || log.level === filter;
    const matchSearch = !search || 
      log.message.toLowerCase().includes(search.toLowerCase()) ||
      (log.source ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (log.url ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (log.user_email ?? "").toLowerCase().includes(search.toLowerCase());
    return matchLevel && matchSearch;
  });

  function clearLogs() {
    startTransition(async () => {
      await clearLogsAction();
      setLogs([]);
    });
  }

  return (
    <div>
      {/* Toolbar */}
      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
        {/* Search */}
        <input
          placeholder="Search message, source, URL, user…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ flex: 1, minWidth: 220, padding: "8px 12px", borderRadius: "var(--radius)", border: "1px solid var(--rule)", fontSize: 13, outline: "none" }}
        />

        {/* Level filter tabs */}
        <div style={{ display: "flex", gap: 4 }}>
          {["all", "error", "warn", "info"].map(lvl => (
            <button
              key={lvl}
              onClick={() => setFilter(lvl)}
              style={{
                padding: "7px 14px", borderRadius: "var(--radius)", border: "none", cursor: "pointer",
                fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em",
                background: filter === lvl ? "var(--ink)" : "var(--paper-sunk)",
                color:      filter === lvl ? "white"   : "var(--ink-muted)",
              }}
            >
              {lvl}
            </button>
          ))}
        </div>

        {/* Clear button */}
        <button
          onClick={clearLogs}
          disabled={pending || logs.length === 0}
          style={{
            padding: "7px 16px", borderRadius: "var(--radius)", border: "1px solid var(--bad-bg)",
            background: "var(--bad-bg)", color: "var(--bad)", fontSize: 12, fontWeight: 700,
            cursor: pending || logs.length === 0 ? "not-allowed" : "pointer",
            opacity: logs.length === 0 ? 0.5 : 1,
          }}
        >
          {pending ? "Clearing…" : "🗑 Clear All"}
        </button>
      </div>

      {/* Results count */}
      <p style={{ fontSize: 12, color: "var(--ink-faint)", marginBottom: 10, fontWeight: 600 }}>
        Showing {filtered.length} of {logs.length} entries
      </p>

      {/* Log table */}
      {filtered.length === 0 ? (
        <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--rule)", padding: "48px 24px", textAlign: "center", color: "var(--ink-faint)" }}>
          <p style={{ fontSize: 32, marginBottom: 8 }}>✅</p>
          <p style={{ fontWeight: 700, fontSize: 15 }}>No logs found</p>
          <p style={{ fontSize: 13, marginTop: 4 }}>{logs.length === 0 ? "Everything is running clean." : "Try adjusting your filters."}</p>
        </div>
      ) : (
        <div style={{ background: "var(--paper)", borderRadius: "var(--radius)", border: "1px solid var(--rule)", overflow: "hidden" }}>
          {filtered.map((log, i) => {
            const style = LEVEL_STYLES[log.level] ?? LEVEL_STYLES.error;
            const isOpen = expanded === log.id;
            const date   = new Date(log.created_at);

            return (
              <div
                key={log.id}
                style={{ borderBottom: i < filtered.length - 1 ? "1px solid var(--paper-sunk)" : "none" }}
              >
                {/* Row */}
                <div
                  onClick={() => setExpanded(isOpen ? null : log.id)}
                  style={{ display: "grid", gridTemplateColumns: "80px 90px 120px 1fr 160px", gap: 12, padding: "12px 16px", cursor: "pointer", alignItems: "center", background: isOpen ? "var(--paper-raised)" : "white" }}
                >
                  {/* Level badge */}
                  <span style={{ background: style.bg, color: style.color, fontSize: 10, fontWeight: 800, padding: "3px 8px", borderRadius: "var(--radius)", textAlign: "center", letterSpacing: "0.05em" }}>
                    {style.label}
                  </span>

                  {/* Source */}
                  <span style={{ fontSize: 11, fontWeight: 700, color: "var(--ink-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {log.source ?? "—"}
                  </span>

                  {/* Time */}
                  <span style={{ fontSize: 11, color: "var(--ink-faint)", whiteSpace: "nowrap" }}>
                    {date.toLocaleDateString()} {date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>

                  {/* Message */}
                  <span style={{ fontSize: 13, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {log.message}
                  </span>

                  {/* User */}
                  <span style={{ fontSize: 11, color: "var(--ink-faint)", textAlign: "right", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {log.user_email ?? "Guest"}
                  </span>
                </div>

                {/* Expanded detail */}
                {isOpen && (
                  <div style={{ padding: "0 16px 16px", borderTop: "1px solid var(--paper-sunk)" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 12 }}>
                      {log.url && (
                        <div>
                          <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 4 }}>URL</p>
                          <p style={{ fontSize: 12, color: "var(--ink-body)", wordBreak: "break-all" }}>{log.url}</p>
                        </div>
                      )}
                      {log.user_email && (
                        <div>
                          <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 4 }}>User</p>
                          <p style={{ fontSize: 12, color: "var(--ink-body)" }}>{log.user_email} (ID: {log.user_id})</p>
                        </div>
                      )}
                    </div>

                    {log.stack && (
                      <div style={{ marginTop: 12 }}>
                        <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 6 }}>Stack Trace</p>
                        <pre className="on-dark" style={{ background: "var(--ink)", color: "var(--on-dark-muted)", padding: "12px 16px", borderRadius: "var(--radius)", fontSize: 11, overflow: "auto", maxHeight: 200, margin: 0, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                          {log.stack}
                        </pre>
                      </div>
                    )}

                    {log.context && Object.keys(log.context).length > 0 && (
                      <div style={{ marginTop: 12 }}>
                        <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 6 }}>Context</p>
                        <pre style={{ background: "var(--paper-raised)", border: "1px solid var(--rule)", color: "var(--ink-body)", padding: "10px 14px", borderRadius: "var(--radius)", fontSize: 11, overflow: "auto", maxHeight: 150, margin: 0, whiteSpace: "pre-wrap" }}>
                          {JSON.stringify(log.context, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
