import { query } from "@/lib/db";
import { LocationsClient } from "./locations-client";

export const metadata = {
  title: "Nurseries | Loam",
  description: "Visit a Loam nursery for pickup, potting help, and plants too big to ship.",
};

async function getCenters() {
  return query<{
    id: number; name: string; city: string; state: string; zip: string;
    address: string; phone: string; lat: number; lon: number;
    hours: string; services: string[];
  }>(
    `SELECT id, name, city, state, zip, address, phone,
            lat::float, lon::float, hours, services
     FROM distribution_centers WHERE active = TRUE ORDER BY sort_order ASC`
  );
}

export default async function LocationsPage() {
  const [centers, countRows] = await Promise.all([
    getCenters(),
    query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM products`),
  ]);
  const productCount = countRows[0]?.c ?? 0;
  const states = new Set(centers.map(c => c.state)).size;

  return (
    <div style={{ minHeight: "100vh", background: "var(--paper)", color: "var(--ink)" }}>

      {/* Head */}
      <header className="grain" style={{ borderBottom: "var(--hair) solid var(--rule-firm)" }}>
        <div className="wrap" style={{ paddingBlock: "clamp(2rem, 5vw, 3.5rem)" }}>
          <p className="label" style={{ marginBottom: 14 }}>Come and see us</p>
          <h1 className="display" style={{ fontSize: "var(--step-4)", marginBottom: 16 }}>
            Our nurseries
          </h1>
          <p style={{
            fontSize: "var(--step-0)", lineHeight: 1.6,
            color: "var(--ink-body)", maxWidth: "46ch", margin: 0,
          }}>
            Pickup, potting help, and the specimens too large or too fragile to
            post. Everything in the catalogue is grown at one of these.
          </p>
        </div>
      </header>

      {/* Figures */}
      {centers.length > 0 && (
        <section style={{ borderBottom: "var(--hair) solid var(--rule-firm)" }}>
          <div className="wrap" style={{
            display: "flex", gap: "clamp(1.5rem, 6vw, 4rem)",
            paddingBlock: 22, flexWrap: "wrap",
          }}>
            {[
              { value: String(centers.length), label: centers.length === 1 ? "Nursery" : "Nurseries" },
              { value: String(states),         label: states === 1 ? "State" : "States" },
              { value: String(productCount),   label: "Varieties grown" },
            ].map(s => (
              <div key={s.label}>
                <p style={{
                  fontFamily: "var(--font-heading)", fontSize: "var(--step-3)",
                  margin: 0, lineHeight: 1,
                }}>
                  {s.value}
                </p>
                <p className="label" style={{ color: "var(--ink-faint)", marginTop: 6 }}>
                  {s.label}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <LocationsClient centers={centers} />
    </div>
  );
}
