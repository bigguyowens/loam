import { loadPaymentSettings } from "@/app/actions/payment-settings";
import { PaymentsForm } from "./payments-form";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const settings = await loadPaymentSettings();

  if (!settings) {
    return (
      <div style={{ padding: 28 }}>
        <p style={{ color: "var(--ad-muted2)", fontSize: 14 }}>
          Admins only.
        </p>
      </div>
    );
  }

  return (
    <div style={{ padding: 28 }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>Payments</h1>
        <p style={{ color: "var(--ad-muted)", fontSize: 14, margin: "4px 0 0" }}>
          Connect a payment provider, or leave it off and capture orders without
          collecting money.
        </p>
      </div>
      <PaymentsForm initial={settings} />
    </div>
  );
}
