// One-command setup: apply schema, generate images, seed demo content.
//   npm run setup
// Needs DATABASE_URL in .env.local (or the environment). No psql required.

const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const ROOT = path.join(__dirname, "..");

// load .env.local
if (!process.env.DATABASE_URL) {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) {
    console.error("\nNo .env.local found.\nCopy .env.local.example to .env.local and set DATABASE_URL.\n");
    process.exit(1);
  }
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}
if (!process.env.DATABASE_URL) {
  console.error("\nDATABASE_URL is not set in .env.local.\n");
  process.exit(1);
}

const needsSsl = /sslmode=require|neon\.tech|supabase/.test(process.env.DATABASE_URL);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

async function run() {
  const target = process.env.DATABASE_URL.replace(/:[^:@/]+@/, ":****@");
  console.log("\nLoam setup\n  target: " + target + "\n");

  // 1. schema
  //
  // pg_dump 17 emits psql meta-commands (\restrict, \unrestrict). psql
  // understands them; this driver does not, and fails with
  // `syntax error at or near "\"`. Strip them so a schema.sql regenerated
  // with pg_dump still applies cleanly here.
  const schema = fs
    .readFileSync(path.join(__dirname, "schema.sql"), "utf8")
    .replace(/^[ \t]*\\[a-z]+.*$/gim, "");
  const existing = await pool.query(
    "SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema='public'"
  );
  if (existing.rows[0].c > 0) {
    console.log("  schema: " + existing.rows[0].c + " tables already present, skipping");
    console.log("          (drop the database first if you want a clean slate)");
  } else {
    await pool.query(schema);
    const after = await pool.query(
      "SELECT count(*)::int AS c FROM information_schema.tables WHERE table_schema='public'"
    );
    console.log("  schema: created " + after.rows[0].c + " tables");
  }

  // 1b. additive schema, applied every time
  //
  // The block above skips schema.sql entirely once any table exists, so a
  // table added later would never reach a store that is already running.
  // ensure.sql is additive and idempotent by rule, so it is safe to run on
  // every setup - that is how an existing store picks up new tables.
  const ensurePath = path.join(__dirname, "ensure.sql");
  if (fs.existsSync(ensurePath)) {
    const ensure = fs
      .readFileSync(ensurePath, "utf8")
      .replace(/^[ \t]*\\[a-z]+.*$/gim, "");
    await pool.query(ensure);
    console.log("  additive schema: applied (ensure.sql)");
  }

  // 2. product art
  require("./make-images");

  // 3. demo content
  await pool.end();
  await require("./seed-content").run();

  // 4. nurseries shown on /locations
  await new Promise((resolve, reject) => {
    const { fork } = require("child_process");
    fork(require.resolve("./seed-locations.js"), { stdio: "inherit" })
      .on("exit", code => (code === 0 ? resolve() : reject(new Error("seed-locations failed"))));
  });
}

run()
  .then(() => {
    console.log("\nReady. Start the dev server:\n  npm run dev\n");
    process.exit(0);
  })
  .catch(e => {
    console.error("\nSetup failed: " + e.message + "\n");
    process.exit(1);
  });
