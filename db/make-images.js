// Generates a placeholder SVG per product into public/products/.
// Deterministic: same slug always yields the same art.
// Swap these out for real photography when you have it.

const fs = require("fs");
const path = require("path");
const { CATEGORIES, PRODUCTS } = require("./catalog");

const OUT = path.join(__dirname, "..", "public", "products");

const slugify = s => s.toLowerCase()
  .replace(/['"]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// stable small hash so each product varies a little within its category
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

function marks(kind, c1, c2) {
  switch (kind) {
    case "houseplants": return `
      <path d="M200 250 C200 190 200 150 200 120" stroke="${c2}" stroke-width="6" fill="none" stroke-linecap="round"/>
      <ellipse cx="156" cy="150" rx="46" ry="26" fill="${c1}" transform="rotate(-28 156 150)"/>
      <ellipse cx="244" cy="150" rx="46" ry="26" fill="${c1}" transform="rotate(28 244 150)"/>
      <ellipse cx="164" cy="196" rx="40" ry="22" fill="${c2}" transform="rotate(-18 164 196)"/>
      <ellipse cx="236" cy="196" rx="40" ry="22" fill="${c2}" transform="rotate(18 236 196)"/>
      <ellipse cx="200" cy="116" rx="26" ry="38" fill="${c1}"/>`;
    case "outdoor-garden": return `
      <path d="M200 260 L200 170" stroke="${c2}" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M200 215 C170 205 160 185 164 170 C186 170 198 192 200 215Z" fill="${c2}"/>
      ${[0, 60, 120, 180, 240, 300].map(a =>
        `<ellipse cx="200" cy="124" rx="20" ry="40" fill="${c1}" transform="rotate(${a} 200 150)"/>`).join("")}
      <circle cx="200" cy="150" r="20" fill="${c2}"/>`;
    case "pots-planters": return `
      <path d="M136 150 L264 150 L246 254 Q244 266 232 266 L168 266 Q156 266 154 254 Z" fill="${c1}"/>
      <rect x="128" y="132" width="144" height="26" rx="8" fill="${c2}"/>`;
    case "soil-amendments": return `
      <path d="M142 140 Q200 120 258 140 L252 258 Q250 268 238 268 L162 268 Q150 268 148 258 Z" fill="${c1}"/>
      <rect x="156" y="172" width="88" height="54" rx="6" fill="${c2}" opacity="0.65"/>
      <path d="M160 140 Q200 128 240 140" stroke="${c2}" stroke-width="7" fill="none" stroke-linecap="round"/>`;
    case "tools": return `
      <rect x="188" y="92" width="24" height="112" rx="10" fill="${c1}"/>
      <path d="M170 196 L230 196 L222 262 Q220 272 208 272 L192 272 Q180 272 178 262 Z" fill="${c2}"/>
      <circle cx="200" cy="200" r="12" fill="${c1}"/>`;
    default: return `
      <path d="M156 128 L244 128 L236 254 Q234 264 222 264 L178 264 Q166 264 164 254 Z" fill="${c1}"/>
      <circle cx="200" cy="182" r="26" fill="${c2}"/>
      <path d="M200 208 L200 240" stroke="${c2}" stroke-width="5" stroke-linecap="round"/>`;
  }
}

function svg(name, slug, catSlug, hue) {
  const h = hash(slug);
  const shift = (h % 24) - 12;           // small per-product hue drift
  const base = (hue + shift + 360) % 360;
  const bg1 = `hsl(${base} 30% 95%)`;
  const bg2 = `hsl(${base} 26% 87%)`;
  const c1  = `hsl(${base} 42% 52%)`;
  const c2  = `hsl(${base} 46% 36%)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400" role="img" aria-label="${name.replace(/[<>&"]/g, "")}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/>
  </linearGradient></defs>
  <rect width="400" height="400" fill="url(#g)"/>
  <circle cx="200" cy="196" r="128" fill="hsl(${base} 28% 91%)"/>
  ${marks(catSlug, c1, c2)}
</svg>
`;
}

fs.mkdirSync(OUT, { recursive: true });
let n = 0;
for (const cat of CATEGORIES) {
  for (const p of (PRODUCTS[cat.name] || [])) {
    const slug = slugify(p[0]);
    fs.writeFileSync(path.join(OUT, slug + ".svg"), svg(p[0], slug, cat.slug, cat.hue), "utf8");
    n++;
  }
  // one hero image per category
  fs.writeFileSync(path.join(OUT, "cat-" + cat.slug + ".svg"),
    svg(cat.name, cat.slug, cat.slug, cat.hue), "utf8");
  n++;
}
console.log("wrote " + n + " SVGs to public/products/");
