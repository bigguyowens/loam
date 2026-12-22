// Loam demo seed. Safe to re-run: it clears content tables first.
//   node db/seed.js
// Requires DATABASE_URL in the environment (or .env.local).

const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const { CATEGORIES, PRODUCTS } = require("./catalog");

// --- load DATABASE_URL from .env.local if not already set -------------------
if (!process.env.DATABASE_URL) {
  const envPath = path.join(__dirname, "..", ".env.local");
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  }
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Copy .env.local.example to .env.local first.");
  process.exit(1);
}

const needsSsl = /sslmode=require|neon\.tech|supabase/.test(process.env.DATABASE_URL);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

const slugify = s => s.toLowerCase()
  .replace(/['"]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@loam.test";
const ADMIN_PASS  = process.env.SEED_ADMIN_PASSWORD || "loam-admin";

async function main() {
  console.log("seeding " + process.env.DATABASE_URL.replace(/:[^:@/]+@/, ":****@"));

  // ---- clear ---------------------------------------------------------------
  await pool.query(`
    TRUNCATE products, categories, subcategories, homepage_content, header_cms,
             about_content, contact_cms, faq_categories, faq_items,
             blog_posts, blog_categories, site_theme, promotions
    RESTART IDENTITY CASCADE
  `);
  console.log("  cleared content tables");

  // ---- categories + subcategories -----------------------------------------
  for (const c of CATEGORIES) {
    const r = await pool.query(
      `INSERT INTO categories (name, slug, description, image) VALUES ($1,$2,$3,$4) RETURNING id`,
      [c.name, c.slug, c.description, `/products/cat-${c.slug}.svg`]
    );
    const catId = r.rows[0].id;
    for (let i = 0; i < c.subs.length; i++) {
      await pool.query(
        `INSERT INTO subcategories (id, category_id, name, slug, sort_order)
         VALUES (gen_random_uuid(), $1, $2, $3, $4)`,
        [catId, c.subs[i], slugify(c.subs[i]), i]
      );
    }
  }
  console.log("  " + CATEGORIES.length + " categories");

  // ---- products ------------------------------------------------------------
  let n = 0, sku = 1000;
  for (const cat of CATEGORIES) {
    for (const [name, sub, price, unit, inventory, featured, brand, description, specs]
         of (PRODUCTS[cat.name] || [])) {
      const slug = slugify(name);
      // deterministic-ish rating so the demo looks lived-in
      const rating = (3.9 + ((name.length * 7) % 11) / 10).toFixed(1);
      const ratingCount = 8 + (name.length * 13) % 180;
      await pool.query(
        `INSERT INTO products
           (name, slug, description, price, currency, category, subcategory, tags,
            image, gallery, rating, rating_count, inventory, featured, brand, sku, unit, specs)
         VALUES ($1,$2,$3,$4,'USD',$5,$6,$7,$8,'[]'::jsonb,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [name, slug, description, price, cat.name, sub,
         JSON.stringify([cat.slug, slugify(sub), slugify(brand)]),
         `/products/${slug}.svg`,
         rating, ratingCount, inventory, featured, brand, "LM-" + (++sku), unit,
         JSON.stringify(specs)]
      );
      n++;
    }
  }
  console.log("  " + n + " products");
  return n;
}

module.exports = { main, pool, slugify, ADMIN_EMAIL, ADMIN_PASS, bcrypt };

if (require.main === module) {
  require("./seed-content").run()
    .then(() => { console.log("\ndone."); pool.end(); })
    .catch(e => { console.error("\nFAILED: " + e.message); pool.end(); process.exit(1); });
}
