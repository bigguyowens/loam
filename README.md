# Loam

A self-hosted ecommerce starter. Next.js, Postgres, and an admin that actually runs the site.

Most Next.js commerce starters hand you a storefront and tell you to bring your own
backend — Shopify, a headless SaaS, a monthly bill. Loam doesn't. Products, orders,
promotions, page content, navigation, and the colour scheme all live in your own
Postgres database and are edited from an admin panel that ships with it.

No third-party account required. One database, one deploy.

---

## Quick start

```bash
git clone https://github.com/bigguyowens/loam.git
cd loam
npm install

cp .env.local.example .env.local   # then set DATABASE_URL
npm run setup                      # schema + demo catalog
npm run dev
```

Open http://localhost:3000. Sign in to the admin at `/admin` with the account the
seed prints — `admin@loam.test` / `loam-admin` unless you overrode it.

Override the seeded admin with environment variables:

```bash
SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD=something-better npm run setup
```

### With Docker instead

Brings up the app and a Postgres alongside it. Nothing else to install.

```bash
cp .env.local.example .env        # set POSTGRES_PASSWORD and JWT_SECRET
docker compose up -d
docker compose exec loam node db/setup.js   # once, to create the schema
```

The app listens on port 3000 inside the container and publishes no host
port — put a reverse proxy or tunnel in front of it and route to
`http://loam:3000`. To publish it directly instead, add a `ports:` mapping
to the `loam` service.

Already have Postgres? Delete the `loam-db` service and the volume from
`docker-compose.yml` and point `DATABASE_URL` at your own.

### Database

Anything that speaks Postgres 14 or later. A local instance:

```
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/loam
```

Hosted (Neon, Supabase, RDS) — append `?sslmode=require` and the connection
switches to SSL automatically.

---

## What you get

**Storefront** — catalog with faceted filtering, product pages, cart, checkout,
promo codes, wishlists, order history, returns, quote requests, product reviews
with auto-moderation.

**Admin** — products (including bulk Excel import), categories, orders with a
status timeline, customers, promotions, reviews, returns, error logs.

**CMS** — homepage sections, header promo bar, about, contact, FAQ, and a blog.
Edited in the admin, not in source.

**Theme** — colours and fonts live in the database. Change them in the admin and
the whole site follows, including the admin itself.

---

## Making it yours

The demo is a plant shop because the project is called Loam. Nothing about the
code assumes that.

**Catalog.** Replace `db/catalog.js` with your own products and run
`npm run db:seed`. Or skip the demo entirely and add products through the admin.

**Images.** `npm run db:images` generates placeholder SVGs into `public/products/`
from the catalog file. Replace them with real photography whenever you have it —
the `image` column is just a path.

**Navigation.** Driven by the `categories` and `subcategories` tables. Add a
category in the admin and it appears in the header, the footer, and the homepage.
Nothing to edit in code.

**Branding.** Admin → Theme sets colours and fonts. The logo lives in
`src/components/header.tsx` and `src/components/footer.tsx`.

**Store rules.** `src/lib/commerce-config.ts` holds the free-shipping
threshold, the flat shipping rate, and the catalogue price-filter bands — in
one place, read by the cart, checkout, order placement and the admin. Set the
bands to straddle your own prices; bands above your highest price can never
match anything.

**The look.** Theme colours are the four values in the admin. The *feel* —
hairline rules instead of shadows, square corners, the type scale — lives in
`src/styles/tokens.css`. The demo is letterpress: paper stock, serif at
editorial scale, no rounded corners anywhere. Change `--radius`, the
`--step-*` scale and the `--rule-*` colours there and the whole site moves
with it, admin included. Components reference tokens, not literal colours.

**Skins.** `src/styles/skins.css` carries three worked examples of that —
Letterpress, Studio and Press — each a different design language rather
than a different palette. Set `data-skin` on `<html>` to use one as your
starting point, or delete the file and write your own tokens.

---

## Demo mode

`DEMO_MODE=true` adds a bar letting visitors preview the bundled skins. It
exists for the hosted demo and is **off unless explicitly set**.

The switch is per visitor: CSS custom properties applied in the browser,
remembered in that visitor's own `localStorage`, never written to the
database. The site-wide theme stays whatever the admin set, so one visitor
cannot restyle the store for everyone. With the flag unset, the bar is not
rendered at all and the extra webfonts are not requested.

---

## Stack

Next.js 16 (App Router, Server Actions) · PostgreSQL via `pg`, raw SQL, no ORM ·
custom session auth (JWT in an httpOnly cookie) · Resend for transactional email,
optional · inline styles driven by CSS custom properties.

No ORM is deliberate. Every query is visible, greppable, and yours to change.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run setup` | Schema, images, demo content and locations in one go |
| `npm run db:seed` | Re-seed demo content only |
| `npm run db:images` | Regenerate product placeholder art |

---

## Licence

MIT. Use it, sell what you build with it, no attribution required.

If it saved you time, you can say thanks — but it's free either way.
