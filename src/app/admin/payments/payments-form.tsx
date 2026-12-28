'use client';

import { useState } from "react";
import { savePaymentSettings, type PaymentConfigPublic } from "@/app/actions/payment-settings";
import type { CheckoutUi } from "@/lib/payments";

const label: React.CSSProperties = {
  display: "block", fontSize: 11, fontWeight: 700, textTransform: "uppercase",
  letterSpacing: "0.07em", color: "var(--ad-muted2)", marginBottom: 6,
};
const input: React.CSSProperties = {
  width: "100%", padding: "9px 12px", borderRadius: "var(--radius)", fontSize: 14,
  border: "1px solid var(--ad-border)", background: "var(--ad-surface)",
  color: "var(--ad-text)", outline: "none", boxSizing: "border-box",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
};
const note: React.CSSProperties = {
  fontSize: 12, color: "var(--ad-muted2)", margin: "6px 0 0", lineHeight: 1.5,
};

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--ad-surface)", borderRadius: "var(--radius)",
                  padding: "22px 24px", marginBottom: 20,
                  boxShadow: "0 1px 6px var(--paper-sunk)" }}>
      <h2 style={{ fontSize: 14, fontWeight: 800, margin: "0 0 18px", color: "var(--ad-text)" }}>{title}</h2>
      {children}
    </div>
  );
}

export function PaymentsForm({ initial }: { initial: PaymentConfigPublic }) {
  const [provider, setProvider]     = useState(initial.provider);
  const [mode, setMode]             = useState(initial.mode);
  const [checkoutUi, setCheckoutUi] = useState(initial.checkoutUi);
  const [publishableKey, setPub]    = useState(initial.publishableKey ?? "");
  const [secretKey, setSecret]      = useState("");
  const [webhookSecret, setHook]    = useState("");
  const [saving, setSaving]         = useState(false);
  const [msg, setMsg]               = useState<{ ok: boolean; text: string } | null>(null);

  const envSecret = initial.source.secretKey === "env";
  const envHook   = initial.source.webhookSecret === "env";

  async function save() {
    setSaving(true); setMsg(null);
    const res = await savePaymentSettings({
      provider, mode, checkoutUi, publishableKey, secretKey, webhookSecret,
    });
    setSaving(false);
    setMsg(res.ok
      ? { ok: true, text: "Saved. Reload to see the current status." }
      : { ok: false, text: res.error ?? "Could not save." });
    if (res.ok) { setSecret(""); setHook(""); }
  }

  return (
    <div style={{ maxWidth: 720 }}>
      <Card title="Status">
        {initial.demoMode && (
          <p style={{ ...note, margin: "0 0 10px", padding: "8px 12px",
                      background: "var(--info-bg)", color: "var(--info)",
                      border: "1px solid var(--info)", borderRadius: "var(--radius)" }}>
            <b>Demo mode.</b> <code>DEMO_MODE=true</code> is set, so live keys are refused and
            mode is locked to test. Nothing here can charge a real card. Test cards work
            normally &mdash; use <code>4242 4242 4242 4242</code> with any future expiry and CVC.
          </p>
        )}

        {provider === "none" ? (
          <p style={{ ...note, margin: 0 }}>
            No payment provider. Checkout still works: an order is captured and stock is
            reserved, but no money is collected. That is a reasonable way to run a store
            on invoice or pay-on-collection, and it is what the public demo does.
          </p>
        ) : initial.ready ? (
          <p style={{ ...note, margin: 0, color: "var(--ok)" }}>
            <b>Stripe is live in {initial.mode} mode.</b> Orders go to Stripe Checkout and are
            marked paid when the webhook confirms them.
          </p>
        ) : (
          <div>
            <p style={{ ...note, margin: "0 0 8px", color: "var(--bad)" }}>
              <b>Not taking payments yet.</b> Checkout is falling back to capturing orders
              without collecting money.
            </p>
            <ul style={{ ...note, margin: 0, paddingLeft: 18 }}>
              {initial.blockers.map(b => <li key={b} style={{ marginBottom: 4 }}>{b}</li>)}
            </ul>
          </div>
        )}
      </Card>

      <Card title="Provider">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div>
            <label style={label}>Provider</label>
            <select value={provider} onChange={e => setProvider(e.target.value as "none" | "stripe")}
                    style={{ ...input, fontFamily: "inherit" }}>
              <option value="none">None — capture orders only</option>
              <option value="stripe">Stripe</option>
            </select>
          </div>
          <div>
            <label style={label}>Mode</label>
            <select value={mode} onChange={e => setMode(e.target.value as "test" | "live")}
                    style={{ ...input, fontFamily: "inherit" }}
                    disabled={initial.demoMode}>
              <option value="test">Test</option>
              {/* Offering a control that the server will refuse is worse than
                  not offering it. In demo mode live is simply not a choice. */}
              {!initial.demoMode && <option value="live">Live — real cards</option>}
            </select>
            {initial.demoMode && (
              <p style={{ ...note, margin: "6px 0 0" }}>
                Locked to test by <code>DEMO_MODE</code>.
              </p>
            )}
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <label style={label}>Checkout style</label>
          <select value={checkoutUi} onChange={e => setCheckoutUi(e.target.value as CheckoutUi)}
                  style={{ ...input, fontFamily: "inherit" }}>
            <option value="single_page">Single page — card fields on the checkout form</option>
            <option value="embedded">Two steps — Stripe&apos;s checkout, inline, after the form</option>
            <option value="redirect">Redirect — send the customer to Stripe&apos;s page</option>
          </select>
          <p style={note}>
            In all three the card fields are an iframe served by Stripe, so card details never
            touch your server and your PCI obligation stays at its lightest. What changes is
            where the customer is standing.
          </p>
          <ul style={{ ...note, margin: "6px 0 0", paddingLeft: 18 }}>
            <li style={{ marginBottom: 3 }}>
              <b>Single page</b> puts the card fields in the payment box alongside the address,
              with one button. Fewest steps, and the layout most people expect.
            </li>
            <li style={{ marginBottom: 3 }}>
              <b>Two steps</b> creates the order first, then shows Stripe&apos;s own checkout
              inline. Stripe handles more of the flow; the customer sees a second screen.
            </li>
            <li>
              <b>Redirect</b> is the sturdiest and needs no publishable key, but the customer
              leaves your site to pay.
            </li>
          </ul>
          <p style={{ ...note, margin: "6px 0 0" }}>
            The first two run Stripe.js in the browser and need a publishable key below.
            Without one, Loam falls back to redirect rather than showing a form that cannot load.
          </p>
        </div>
      </Card>

      <Card title="Keys">
        <div>
          <label style={label}>Publishable key</label>
          <input style={input} value={publishableKey} onChange={e => setPub(e.target.value)}
                 placeholder="pk_test_…" spellCheck={false} />
          <p style={note}>Public by design — it is sent to every browser. Stored as plain text.</p>
        </div>

        <div style={{ marginTop: 18 }}>
          <label style={label}>
            Secret key {envSecret && <span style={{ color: "var(--ok)" }}>— set by environment</span>}
          </label>
          <input style={{ ...input, opacity: envSecret ? 0.5 : 1 }}
                 value={secretKey} onChange={e => setSecret(e.target.value)}
                 placeholder={initial.secretKeyMasked ?? "sk_test_…"}
                 disabled={envSecret} spellCheck={false} type="password" />
          <p style={note}>
            {envSecret
              ? "STRIPE_SECRET_KEY is set in the environment and always wins. Nothing you type here would be used."
              : initial.secretKeyMasked
                ? `Currently ${initial.secretKeyMasked}. Leave blank to keep it; type a new key to replace it. It is never shown again after saving.`
                : "Encrypted before it is stored. Never displayed again once saved."}
          </p>
        </div>

        <div style={{ marginTop: 18 }}>
          <label style={label}>
            Webhook signing secret {envHook && <span style={{ color: "var(--ok)" }}>— set by environment</span>}
          </label>
          <input style={{ ...input, opacity: envHook ? 0.5 : 1 }}
                 value={webhookSecret} onChange={e => setHook(e.target.value)}
                 placeholder={initial.webhookSecretSet ? "•••••••• (set)" : "whsec_…"}
                 disabled={envHook} spellCheck={false} type="password" />
          <p style={note}>
            Without this, Loam cannot confirm that a payment happened and orders will sit
            unpaid forever. Stripe shows it when you create the endpoint.
          </p>
        </div>
      </Card>

      <Card title="Webhook endpoint">
        <p style={{ ...note, margin: "0 0 10px" }}>
          Add this URL in Stripe under Developers → Webhooks, and subscribe it to
          <code> checkout.session.completed</code>, <code>checkout.session.expired</code>,
          <code> checkout.session.async_payment_succeeded</code> and
          <code> checkout.session.async_payment_failed</code>.
        </p>
        <code style={{ ...input, display: "block", background: "var(--ad-surface2)" }}>
          {typeof window !== "undefined" ? window.location.origin : ""}/api/webhooks/stripe
        </code>
      </Card>

      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <button onClick={save} disabled={saving}
                style={{ background: "var(--color-accent)", color: "#fff", border: "none",
                         padding: "11px 26px", borderRadius: "var(--radius)", fontSize: 14,
                         fontWeight: 700, cursor: saving ? "default" : "pointer",
                         opacity: saving ? 0.6 : 1 }}>
          {saving ? "Saving…" : "Save payment settings"}
        </button>
        {msg && (
          <span style={{ fontSize: 13, color: msg.ok ? "var(--ok)" : "var(--bad)" }}>
            {msg.text}
          </span>
        )}
      </div>
    </div>
  );
}
