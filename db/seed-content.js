// CMS content, theme, and the admin account. Called by seed.js.
const { main, pool, ADMIN_EMAIL, ADMIN_PASS, bcrypt } = require("./seed");

const THEME = {
  primary: "#2d3a2e", accent: "#c4703e",
  background: "#f7f4ed", foreground: "#1f1d18",
  heading: "DM Serif Display", body: "Karla",
};

async function run() {
  await main();

  // ---- theme ---------------------------------------------------------------
  await pool.query(
    `INSERT INTO site_theme (id, color_primary, color_accent, color_background,
                             color_foreground, heading_font, body_font, updated_at)
     VALUES (1,$1,$2,$3,$4,$5,$6,NOW())
     ON CONFLICT (id) DO UPDATE SET
       color_primary=$1, color_accent=$2, color_background=$3,
       color_foreground=$4, heading_font=$5, body_font=$6, updated_at=NOW()`,
    [THEME.primary, THEME.accent, THEME.background, THEME.foreground,
     THEME.heading, THEME.body]
  );
  console.log("  theme");

  // ---- homepage ------------------------------------------------------------
  const homepage = [
    ["promo_bar", { text: "Free shipping on orders over $75", bg: THEME.primary, color: "#f7f4ed" }],
    ["hero", {
      tag: "Nursery & Supply",
      headline: "Things that grow, and what they grow in.",
      subtext: "Houseplants, hardy perennials, honest soil, and tools worth keeping. Grown and packed by people who garden.",
      cta_text: "Shop the catalog", cta_link: "/products",
      bg: THEME.primary, accent: THEME.accent,
    }],
    ["featured_deals", {
      title: "Start here",
      deals: [
        { label: "Houseplants",      badge: "Easy to keep alive", link: "/categories/houseplants",      bg: "#2f4733", color: "#f7f4ed" },
        { label: "Pots & Planters",  badge: "From $12",           link: "/categories/pots-planters",    bg: "#8a4b2a", color: "#faf3ee" },
        { label: "Soil & Amendments",badge: "Peat free",          link: "/categories/soil-amendments",  bg: "#4a3a28", color: "#f7f1e8" },
        { label: "Seeds & Bulbs",    badge: "Sow this season",    link: "/categories/seeds-bulbs",      bg: "#6b5a1f", color: "#faf6e8" },
      ],
    }],
    ["value_props", {
      props: [
        { icon: "🌱", title: "Grown, not drop-shipped", text: "Nursery stock raised on site" },
        { icon: "📦", title: "Packed to survive",       text: "Every plant ships braced and damp" },
        { icon: "↩",  title: "30-day guarantee",        text: "If it arrives unhappy, we replace it" },
        { icon: "✉",  title: "Real growing advice",     text: "Questions answered by people who garden" },
      ],
    }],
  ];
  for (const [section, content] of homepage) {
    await pool.query(
      `INSERT INTO homepage_content (section, enabled, content) VALUES ($1,true,$2)`,
      [section, JSON.stringify(content)]
    );
  }
  console.log("  homepage (" + homepage.length + " sections)");

  // ---- header --------------------------------------------------------------
  for (const [key, content] of [
    ["promo_bar", { text: "Free shipping over $75", link: "" }],
    ["announcement", {
      text: "Spring bulbs are in. Plant now, thank yourself in April.",
      link: "/categories/seeds-bulbs", bgColor: THEME.accent,
      textColor: "#ffffff", enabled: false,
    }],
  ]) {
    await pool.query(
      `INSERT INTO header_cms (key, content, updated_at) VALUES ($1,$2,NOW())
       ON CONFLICT (key) DO UPDATE SET content=$2, updated_at=NOW()`,
      [key, JSON.stringify(content)]
    );
  }
  console.log("  header");

  // ---- about ---------------------------------------------------------------
  for (const [section, content] of [
    ["hero", {
      tag: "Our Story",
      headline: "We sell the boring half of gardening.",
      subtext: "Anyone can sell you a pretty plant. Keeping it alive takes the right soil, a pot that drains, and a tool that does not bend. That is the half we care about.",
      cta_primary_text: "Shop the catalog", cta_primary_link: "/products",
      cta_secondary_text: "Ask us something", cta_secondary_link: "/contact",
      bg_image: "",
    }],
    ["values", {
      tag: "How we work",
      headline: "Four things we will not compromise on",
      values: [
        { icon: "🌿", title: "Grown here",        body: "Our nursery stock is raised on site, not bought in and flipped. We know how old every plant is and what it has been through." },
        { icon: "🪴", title: "Peat free",          body: "Peat bogs take millennia to form and minutes to strip. Every mix we sell is built on coir, bark, and compost instead." },
        { icon: "🔧", title: "Tools that outlast", body: "We stock fewer tools than most shops because we only carry ones we would still be using in ten years." },
        { icon: "💬", title: "Honest advice",      body: "If a plant will not work in your light, we will tell you before you buy it. We would rather lose a sale than sell you a slow death." },
      ],
    }],
  ]) {
    await pool.query(
      `INSERT INTO about_content (section, enabled, content, updated_at) VALUES ($1,true,$2,NOW())`,
      [section, JSON.stringify(content)]
    );
  }
  console.log("  about");

  // ---- contact -------------------------------------------------------------
  for (const [key, content] of [
    ["hero", {
      badge: "Get in touch",
      headline: "Ask us anything",
      subtext: "Plant problems, order questions, or whether that fig will survive your north window. We answer within one business day.",
    }],
    ["form", {
      title: "Send a message",
      subtitle: "We usually reply within one business day.",
      button: "Send →",
      reasons: ["Plant care question", "Order support", "Returns & replacements",
                "Wholesale enquiry", "Something else"],
    }],
  ]) {
    await pool.query(
      `INSERT INTO contact_cms (key, content, updated_at) VALUES ($1,$2,NOW())
       ON CONFLICT (key) DO UPDATE SET content=$2, updated_at=NOW()`,
      [key, JSON.stringify(content)]
    );
  }
  console.log("  contact");

  await require("./seed-extras").run(pool, ADMIN_EMAIL, ADMIN_PASS, bcrypt);
}

module.exports = { run };
