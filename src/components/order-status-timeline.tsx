// OrderStatusTimeline — shared component used on CRM & Admin order detail pages
// Accepts: status (current), statusHistory (array of {status, timestamp})

type StatusEvent = { status: string; timestamp: string };

type Props = {
  status: string;
  statusHistory: StatusEvent[];
  compact?: boolean;
};

const PIPELINE = [
  {
    key: "pending",
    label: "Order Placed",
    icon: "📋",
    desc: "Order received and confirmed",
  },
  {
    key: "processing",
    label: "Processing",
    icon: "⚙️",
    desc: "Items picked and prepared for shipment",
  },
  {
    key: "shipped",
    label: "Shipped",
    icon: "🚚",
    desc: "Package handed to carrier",
  },
  {
    key: "completed",
    label: "Delivered",
    icon: "✅",
    desc: "Order delivered successfully",
  },
];

const STATUS_ORDER: Record<string, number> = {
  pending: 0, processing: 1, shipped: 2, completed: 3,
};

function fmtDate(ts: string) {
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}
function fmtTime(ts: string) {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour: "numeric", minute: "2-digit",
  });
}

export function OrderStatusTimeline({ status, statusHistory, compact = false }: Props) {
  const isCancelled = status === "cancelled";
  const currentStep = STATUS_ORDER[status] ?? (isCancelled ? -1 : 0);
  const dotSize     = compact ? 36 : 44;
  const iconSize    = compact ? 16 : 18;

  // Build a map of status → event for quick lookup
  const eventMap: Record<string, StatusEvent> = {};
  for (const ev of (statusHistory ?? [])) {
    eventMap[ev.status] = ev;
  }

  if (isCancelled) {
    const cancelledAt = eventMap["cancelled"]?.timestamp;
    const placedAt    = eventMap["pending"]?.timestamp;
    return (
      <div style={{ padding: "8px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {/* Placed dot */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0 }}>
            <div style={{ width: 36, height: 36, borderRadius: "var(--radius)",
              background: "var(--ok-bg)", border: "2px solid var(--ok)",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>
              📋
            </div>
          </div>
          {/* Strikethrough line */}
          <div style={{ flex: 1, height: 3, background: "var(--bad-bg)",
            backgroundImage: "repeating-linear-gradient(90deg, var(--bad) 0, var(--bad) 8px, transparent 8px, transparent 16px)",
            borderRadius: 2 }} />
          {/* Cancelled dot */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ width: 36, height: 36, borderRadius: "var(--radius)",
              background: "var(--bad-bg)", border: "2px solid var(--bad)",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>
              ✕
            </div>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
          <div>
            <p style={{ fontSize: 12, fontWeight: 700, color: "var(--ok)", margin: 0 }}>Order Placed</p>
            {placedAt && (
              <p style={{ fontSize: 11, color: "var(--ink-faint)", margin: "2px 0 0" }}>
                {fmtDate(placedAt)} · {fmtTime(placedAt)}
              </p>
            )}
          </div>
          <div style={{ textAlign: "right" }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: "var(--bad)", margin: 0 }}>Cancelled</p>
            {cancelledAt && (
              <p style={{ fontSize: 11, color: "var(--ink-faint)", margin: "2px 0 0" }}>
                {fmtDate(cancelledAt)} · {fmtTime(cancelledAt)}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Step nodes + connectors */}
      <div style={{ display: "flex", alignItems: "center" }}>
        {PIPELINE.map((step, i) => {
          const isDone    = currentStep > i;
          const isCurrent = currentStep === i;
          const isPending = currentStep < i;
          const event     = eventMap[step.key];

          const dotBg     = isDone ? "var(--ok)" : isCurrent ? "var(--ink)" : "var(--paper-sunk)";
          const dotBorder = isDone ? "var(--ok)" : isCurrent ? "var(--ink)" : "var(--rule)";
          const iconColor = isDone || isCurrent ? "var(--paper)" : "var(--ink-faint)";

          return (
            <div key={step.key} style={{ display: "flex", alignItems: "center", flex: i < PIPELINE.length - 1 ? 1 : 0 }}>
              {/* Node */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center",
                position: "relative", flexShrink: 0 }}>
                <div style={{
                  width: dotSize, height: dotSize, borderRadius: "var(--radius)",
                  background: dotBg, border: `2px solid ${dotBorder}`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: iconSize, transition: "all 0.3s",
                  boxShadow: isCurrent ? "0 0 0 4px var(--paper-sunk)" : "none",
                }}>
                  {isDone
                    ? <span style={{ fontSize: iconSize }}>✓</span>
                    : <span style={{ fontSize: iconSize, filter: isPending ? "grayscale(1) opacity(0.4)" : "none" }}>
                        {step.icon}
                      </span>
                  }
                </div>
                {/* Pulse for current active step */}
                {isCurrent && (
                  <div style={{
                    position: "absolute", width: dotSize, height: dotSize, borderRadius: "var(--radius)",
                    border: "2px solid var(--ink)", animation: "pulse 2s infinite",
                    opacity: 0.3, pointerEvents: "none",
                  }} />
                )}
              </div>

              {/* Connector line */}
              {i < PIPELINE.length - 1 && (
                <div style={{ flex: 1, height: 3, margin: "0 4px",
                  background: isDone ? "var(--ok)" : "var(--rule)",
                  borderRadius: "var(--radius)", transition: "background 0.3s",
                  position: "relative", overflow: "hidden" }}>
                  {isCurrent && (
                    <div style={{
                      position: "absolute", top: 0, left: 0, bottom: 0, width: "60%",
                      background: "linear-gradient(90deg, var(--ok), transparent)",
                      borderRadius: "var(--radius)",
                    }} />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Labels below each node */}
      <div style={{ display: "flex", marginTop: compact ? 8 : 12 }}>
        {PIPELINE.map((step, i) => {
          const isDone    = currentStep > i;
          const isCurrent = currentStep === i;
          const isPending = currentStep < i;
          const event     = eventMap[step.key];

          return (
            <div key={step.key} style={{
              flex: i < PIPELINE.length - 1 ? 1 : 0,
              minWidth: compact ? 64 : 80,
              paddingRight: i < PIPELINE.length - 1 ? 8 : 0,
            }}>
              <p style={{
                fontSize: compact ? 11 : 12, fontWeight: 800, margin: "0 0 2px",
                color: isDone ? "var(--ok)" : isCurrent ? "var(--ink)" : "var(--ink-faint)",
              }}>
                {step.label}
                {isCurrent && !compact && (
                  <span className="on-dark" style={{ marginLeft: 5, fontSize: 9, fontWeight: 800,
                    background: "var(--ink)", color: "var(--color-accent)",
                    padding: "1px 5px", borderRadius: "var(--radius)",
                    verticalAlign: "middle", textTransform: "uppercase",
                    letterSpacing: "0.06em" }}>
                    Current
                  </span>
                )}
              </p>
              {event ? (
                <>
                  <p style={{ fontSize: compact ? 10 : 11, color: "var(--ink-muted)", margin: 0, fontWeight: 600 }}>
                    {fmtDate(event.timestamp)}
                  </p>
                  {!compact && (
                    <p style={{ fontSize: 10, color: "var(--ink-faint)", margin: "1px 0 0" }}>
                      {fmtTime(event.timestamp)}
                    </p>
                  )}
                </>
              ) : (
                <p style={{ fontSize: compact ? 10 : 11, color: "var(--rule-firm)", margin: 0 }}>Pending</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Pulse animation */}
      <style>{`
        @keyframes pulse {
          0%, 100% { transform: scale(1); opacity: 0.3; }
          50%       { transform: scale(1.4); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
