/**
 * Seed the nurseries shown on /locations.
 * Run by `npm run setup`; safe to re-run.
 */
const { Client } = require("pg");
const fs = require("fs");
const path = require("path");

function loadEnv() {
  const f = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/i);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnv();

const NURSERIES = [
  ["Loam Portland",    "Portland",   "OR", "97212", "1480 NE Fremont St",  "(503) 555-0142", 45.5480, -122.6510,
   "Mon-Sat 9-6, Sun 10-5", ["Pickup", "Repotting bench", "Soil by the bag"]],
  ["Loam Asheville",   "Asheville",  "NC", "28801", "240 Haywood Rd",      "(828) 555-0198", 35.5790, -82.5760,
   "Tue-Sun 9-5",           ["Pickup", "Native perennials", "Bulk compost"]],
  ["Loam Austin",      "Austin",     "TX", "78702", "2101 E Cesar Chavez", "(512) 555-0176", 30.2560, -97.7210,
   "Daily 8-6",             ["Pickup", "Drought planting", "Shade house"]],
  ["Loam Providence",  "Providence", "RI", "02906", "815 Hope St",         "(401) 555-0113", 41.8450, -71.3950,
   "Wed-Sun 9-5",           ["Pickup", "Houseplant clinic", "Winter storage"]],
  ["Loam Bellingham",  "Bellingham", "WA", "98225", "1201 Cornwall Ave",   "(360) 555-0167", 48.7500, -122.4790,
   "Thu-Mon 9-5",           ["Pickup", "Bare-root stock", "Tool sharpening"]],
];

(async () => {
  const cs = process.env.DATABASE_URL;
  if (!cs) { console.error("DATABASE_URL not set"); process.exit(1); }
  const client = new Client({
    connectionString: cs,
    ssl: /sslmode=require|neon\.tech|supabase/.test(cs) ? { rejectUnauthorized: false } : undefined,
  });
  await client.connect();

  await client.query("TRUNCATE distribution_centers RESTART IDENTITY CASCADE");

  let i = 0;
  for (const [name, city, state, zip, address, phone, lat, lon, hours, services] of NURSERIES) {
    await client.query(
      `INSERT INTO distribution_centers
         (name, city, state, zip, address, phone, lat, lon, hours, services, active, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, TRUE, $11)`,
      [name, city, state, zip, address, phone, lat, lon, hours, services, ++i]
    );
  }

  const { rows } = await client.query("SELECT COUNT(*)::int n FROM distribution_centers");
  console.log(`seeded ${rows[0].n} nurseries`);
  await client.end();
})().catch(e => { console.error(e.message); process.exit(1); });
