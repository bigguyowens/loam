"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ProductImage } from "@/components/product-image";
import { submitReturn } from "@/app/actions/returns";

const RETURN_REASONS = [
  "Wrong item received",
  "Item damaged or defective",
  "Item not as described",
  "Changed my mind",
  "Ordered by mistake",
  "Better price found elsewhere",
  "Missing parts or accessories",
  "Other",
];

type OrderItem = { id: string; name: string; image: string; price: number; quantity: number; brand: string; sku: string; slug: string };

type Props = { orderId: number; items: OrderItem[] };

export function ReturnRequestForm({ orderId, items }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"items" | "reason" | "confirm" | "done">("items");
  const [selectedItems, setSelectedItems] = useState<Record<string, number>>({});
  const [itemReasons, setItemReasons] = useState<Record<string, string>>({});
  const [overallReason, setOverallReason] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const fmt = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);

  const selectedCount = Object.values(selectedItems).filter(q => q > 0).length;
  const refundEstimate = items
    .filter(i => selectedItems[i.id] > 0)
    .reduce((s, i) => s + i.price * (selectedItems[i.id] || 0), 0);

  function toggleItem(id: string, maxQty: number) {
    setSelectedItems(prev => ({
      ...prev,
      [id]: prev[id] > 0 ? 0 : maxQty,
    }));
  }

  function setQty(id: string, qty: number, maxQty: number) {
    setSelectedItems(prev => ({ ...prev, [id]: Math.min(Math.max(0, qty), maxQty) }));
  }

  async function handleSubmit() {
    if (!overallReason) { setError("Please select a return reason."); return; }
    const returnItems = items
      .filter(i => selectedItems[i.id] > 0)
      .map(i => ({
        product_id: i.id, name: i.name, sku: i.sku, image: i.image,
        price: i.price, quantity: selectedItems[i.id], reason: itemReasons[i.id] || undefined,
      }));
    if (!returnItems.length) { setError("Please select at least one item."); return; }

    startTransition(async () => {
      const res = await submitReturn({ orderId, reason: overallReason, notes: notes || undefined, items: returnItems });
      if (res.error) { setError(res.error); return; }
      setStep("done");
    });
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        style={{ padding: "9px 20px", borderRadius: "var(--radius)", border: "1px solid var(--rule)", background: "var(--paper)", fontSize: 13, fontWeight: 700, color: "var(--ink-body)", cursor: "pointer" }}
      >
        ↩ Request Return
      </button>
    );
  }

  return (
    <>
      {/* Backdrop */}
      <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(31,29,24,0.45)", zIndex: 400 }} />

      {/* Modal */}
      <div style={{
        position: "fixed", top: "5vh", left: "50%", transform: "translateX(-50%)",
        width: "min(640px, 96vw)", maxHeight: "88vh", background: "var(--paper)",
        borderRadius: "var(--radius)", zIndex: 401, display: "flex", flexDirection: "column",
        overflow: "hidden",
      }}>
        {/* Header */}
        <div className="on-dark" style={{ padding: "18px 24px", borderBottom: "1px solid var(--rule)", background: "var(--ink)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <h2 style={{ color: "var(--paper)", fontSize: 17, fontWeight: 900, margin: 0 }}>Request a Return</h2>
            <p style={{ color: "var(--ink-muted)", fontSize: 12, margin: "3px 0 0" }}>Order #{orderId}</p>
          </div>
          <button onClick={() => setOpen(false)} style={{ background: "var(--rule)", border: "none", borderRadius: "var(--radius)", width: 32, height: 32, cursor: "pointer", color: "var(--paper)", fontSize: 18 }}>✕</button>
        </div>

        {/* Step indicator */}
        <div style={{ display: "flex", borderBottom: "1px solid var(--rule)" }}>
          {[["items", "1. Select Items"], ["reason", "2. Reason"], ["confirm", "3. Confirm"]].map(([s, label]) => {
            const steps = ["items", "reason", "confirm"];
            const active = step === s;
            const done = step === "done" || steps.indexOf(step) > steps.indexOf(s as string);
            return (
              <div key={s} style={{ flex: 1, padding: "10px 0", textAlign: "center", fontSize: 12, fontWeight: 700,
                color: active ? "var(--color-accent)" : done ? "var(--ok)" : "var(--ink-faint)",
                borderBottom: active ? "2px solid var(--color-accent)" : "2px solid transparent",
              }}>
                {done && step !== "done" ? "✓ " : ""}{label}
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px" }}>
          {error && <div style={{ background: "var(--bad-bg)", border: "1px solid var(--bad)", borderRadius: "var(--radius)", padding: "10px 14px", fontSize: 13, color: "var(--bad)", marginBottom: 16 }}>{error}</div>}

          {/* ── Step 1: Item selection ── */}
          {step === "items" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <p style={{ fontSize: 13, color: "var(--ink-muted)", margin: "0 0 4px" }}>Select the items you want to return and the quantity.</p>
              {items.map(item => {
                const checked = (selectedItems[item.id] || 0) > 0;
                return (
                  <div key={item.id} onClick={() => toggleItem(item.id, item.quantity)} style={{
                    display: "flex", alignItems: "center", gap: 14, padding: "12px 14px", borderRadius: "var(--radius)",
                    border: `1px solid ${checked ? "var(--color-accent)" : "var(--rule)"}`,
                    background: checked ? "var(--paper-sunk)" : "white", cursor: "pointer",
                    boxShadow: checked ? "0 0 0 2px color-mix(in srgb, var(--color-accent) 15%, transparent)" : "none",
                    transition: "all 0.15s",
                  }}>
                    <div style={{ width: 20, height: 20, borderRadius: "var(--radius)", border: `2px solid ${checked ? "var(--color-accent)" : "var(--rule-firm)"}`, background: checked ? "var(--color-accent)" : "white", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {checked && <span style={{ color: "var(--paper)", fontSize: 13, fontWeight: 900 }}>✓</span>}
                    </div>
                    <div style={{ position: "relative", width: 48, height: 48, borderRadius: "var(--radius)", overflow: "hidden", flexShrink: 0, background: "var(--paper-raised)" }}>
                      <ProductImage src={item.image} alt={item.name} fill style={{ objectFit: "contain" }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontWeight: 700, fontSize: 13, margin: 0, color: "var(--ink)" }}>{item.name}</p>
                      <p style={{ fontSize: 11, color: "var(--ink-faint)", margin: "2px 0 0" }}>SKU: {item.sku} · {fmt(item.price)} each</p>
                    </div>
                    {checked && (
                      <div onClick={e => e.stopPropagation()} style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                        <button onClick={() => setQty(item.id, (selectedItems[item.id] || 1) - 1, item.quantity)}
                          style={{ width: 26, height: 26, borderRadius: "var(--radius)", border: "1px solid var(--rule)", background: "var(--paper)", cursor: "pointer", fontWeight: 700 }}>−</button>
                        <span style={{ fontWeight: 700, fontSize: 14, minWidth: 20, textAlign: "center" }}>{selectedItems[item.id]}</span>
                        <button onClick={() => setQty(item.id, (selectedItems[item.id] || 1) + 1, item.quantity)}
                          style={{ width: 26, height: 26, borderRadius: "var(--radius)", border: "1px solid var(--rule)", background: "var(--paper)", cursor: "pointer", fontWeight: 700 }}>+</button>
                        <span style={{ fontSize: 11, color: "var(--ink-faint)" }}>of {item.quantity}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Step 2: Reason ── */}
          {step === "reason" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-muted)", marginBottom: 10 }}>
                  Primary return reason *
                </label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {RETURN_REASONS.map(r => (
                    <button key={r} type="button" onClick={() => setOverallReason(r)} style={{
                      padding: "7px 14px", borderRadius: "var(--radius)", fontSize: 12, fontWeight: 600, cursor: "pointer",
                      border: `1px solid ${overallReason === r ? "var(--color-accent)" : "var(--rule)"}`,
                      background: overallReason === r ? "color-mix(in srgb, var(--color-accent) 8%, transparent)" : "white",
                      color: overallReason === r ? "var(--color-accent)" : "var(--ink-body)", transition: "all 0.15s",
                    }}>{r}</button>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-muted)", marginBottom: 6 }}>
                  Additional notes (optional)
                </label>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  rows={3}
                  placeholder="Describe the issue in more detail..."
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "var(--radius)", border: "1px solid var(--rule)", fontSize: 13, resize: "vertical", boxSizing: "border-box", color: "var(--ink)", outline: "none" }}
                />
              </div>
            </div>
          )}

          {/* ── Step 3: Confirm ── */}
          {step === "confirm" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ background: "var(--paper-raised)", borderRadius: "var(--radius)", padding: "14px 16px", border: "1px solid var(--rule)" }}>
                <p style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-muted)", margin: "0 0 10px" }}>Items to Return</p>
                {items.filter(i => (selectedItems[i.id] || 0) > 0).map(item => (
                  <div key={item.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "4px 0", borderBottom: "1px solid var(--rule)" }}>
                    <span style={{ fontWeight: 600, color: "var(--ink)" }}>{item.name} <span style={{ color: "var(--ink-faint)", fontWeight: 400 }}>×{selectedItems[item.id]}</span></span>
                    <span style={{ fontWeight: 700 }}>{fmt(item.price * selectedItems[item.id])}</span>
                  </div>
                ))}
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, fontWeight: 800, marginTop: 10, color: "var(--ink)" }}>
                  <span>Estimated Refund</span>
                  <span style={{ color: "var(--color-accent)" }}>{fmt(refundEstimate)}</span>
                </div>
              </div>
              <div style={{ background: "var(--paper-raised)", borderRadius: "var(--radius)", padding: "14px 16px", border: "1px solid var(--rule)" }}>
                <p style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-muted)", margin: "0 0 6px" }}>Reason</p>
                <p style={{ fontSize: 13, color: "var(--ink)", margin: 0 }}>{overallReason}</p>
                {notes && <p style={{ fontSize: 12, color: "var(--ink-muted)", margin: "4px 0 0", fontStyle: "italic" }}>{notes}</p>}
              </div>
              <div style={{ background: "var(--warn-bg)", border: "1px solid var(--warn-bg)", borderRadius: "var(--radius)", padding: "12px 14px", fontSize: 13, color: "var(--warn)" }}>
                ⓘ Refunds are processed within 3–5 business days once your return is received and inspected.
              </div>
            </div>
          )}

          {/* ── Done ── */}
          {step === "done" && (
            <div style={{ textAlign: "center", padding: "32px 0" }}>
              <div style={{ fontSize: 52, marginBottom: 16 }}>✅</div>
              <h3 style={{ fontSize: 18, fontWeight: 900, color: "var(--ink)", margin: "0 0 8px" }}>Return Requested!</h3>
              <p style={{ fontSize: 14, color: "var(--ink-muted)", margin: "0 0 24px" }}>
                We&apos;ve received your request. Our team will review it and get back to you within 1–2 business days.
              </p>
              <button onClick={() => { setOpen(false); router.refresh(); }} style={{ background: "var(--color-accent)", border: "none", borderRadius: "var(--radius)", padding: "11px 28px", fontSize: 14, fontWeight: 700, color: "var(--paper)", cursor: "pointer" }}>
                Done
              </button>
            </div>
          )}
        </div>

        {/* Footer nav */}
        {step !== "done" && (
          <div style={{ padding: "14px 24px", borderTop: "1px solid var(--rule)", display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--paper-raised)" }}>
            <div style={{ fontSize: 13, color: "var(--ink-muted)" }}>
              {step === "items" && selectedCount > 0 && <span><strong style={{ color: "var(--ink)" }}>{selectedCount}</strong> item{selectedCount !== 1 ? "s" : ""} · Est. refund: <strong style={{ color: "var(--color-accent)" }}>{fmt(refundEstimate)}</strong></span>}
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              {step !== "items" && (
                <button onClick={() => { setError(""); setStep(step === "confirm" ? "reason" : "items"); }}
                  style={{ background: "var(--paper)", border: "1px solid var(--rule)", borderRadius: "var(--radius)", padding: "9px 18px", fontSize: 13, fontWeight: 600, color: "var(--ink-body)", cursor: "pointer" }}>
                  Back
                </button>
              )}
              {step === "items" && (
                <button disabled={selectedCount === 0} onClick={() => { setError(""); setStep("reason"); }}
                  style={{ background: selectedCount > 0 ? "var(--color-accent)" : "var(--rule)", border: "none", borderRadius: "var(--radius)", padding: "9px 22px", fontSize: 13, fontWeight: 700, color: selectedCount > 0 ? "white" : "var(--ink-faint)", cursor: selectedCount > 0 ? "pointer" : "not-allowed" }}>
                  Next: Reason →
                </button>
              )}
              {step === "reason" && (
                <button disabled={!overallReason} onClick={() => { setError(""); setStep("confirm"); }}
                  style={{ background: overallReason ? "var(--color-accent)" : "var(--rule)", border: "none", borderRadius: "var(--radius)", padding: "9px 22px", fontSize: 13, fontWeight: 700, color: overallReason ? "white" : "var(--ink-faint)", cursor: overallReason ? "pointer" : "not-allowed" }}>
                  Review Return →
                </button>
              )}
              {step === "confirm" && (
                <button onClick={handleSubmit} disabled={isPending}
                  style={{ background: isPending ? "var(--ink-faint)" : "var(--color-accent)", border: "none", borderRadius: "var(--radius)", padding: "9px 22px", fontSize: 13, fontWeight: 700, color: "var(--paper)", cursor: isPending ? "not-allowed" : "pointer" }}>
                  {isPending ? "Submitting…" : "Submit Return Request"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
