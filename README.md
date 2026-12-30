<div align="center">

# Loam

**A free, self-hosted ecommerce platform. Next.js, Postgres, and an admin that actually runs the store.**

[**See the live demo →**](https://demo-loam.treemud.dev) &nbsp;·&nbsp; [**What this is →**](https://loam.treemud.dev) &nbsp;·&nbsp; [**Architecture →**](https://loam-architecture.treemud.dev)

[![build](https://github.com/bigguyowens/loam/actions/workflows/build.yml/badge.svg)](https://github.com/bigguyowens/loam/actions/workflows/build.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-black.svg)](LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16.5-black.svg)](https://nextjs.org)
[![Postgres](https://img.shields.io/badge/Postgres-14%2B-black.svg)](https://www.postgresql.org)

</div>

---

Your products, orders, promotions, page content, navigation, and colours all live in
one Postgres database you control. No Shopify account. No headless SaaS. No monthly bill.

Most Next.js commerce starters hand you a storefront and tell you to bring your own
backend. Loam brings the backend. It ships 32 tables, a working admin, and 47 demo
products so you can see the thing running ten minutes after you clone it.

## One store, three looks

The same components and the same data, rendered under three design languages. Nothing
below is a different template. Only tokens change — corner radius, rule weight, type
scale, spacing.

| [Letterpress](https://demo-loam.treemud.dev/?skin=letterpress) | [Studio](https://demo-loam.treemud.dev/?skin=studio) | [Press](https://demo-loam.treemud.dev/?skin=press) |
| :---: | :---: | :---: |
| ![Letterpress skin](docs/img/skin-letterpress.png) | ![Studio skin](docs/img/skin-studio.png) | ![Press skin](docs/img/skin-press.png) |
| Paper, hairline rules, square corners, serif at editorial scale | White cards, soft shadows, 12px radius, geometric sans | Flat, 2px rules, oversized uppercase, offset hovers |

Click any of the three to load it on the demo. Switch skins and palettes from the bar at
the top, or link straight to one with `?skin=press&palette=acid`.

---

## Setup

Two paths. Docker is faster if you already run it. Node is better if you want to edit
code. Both end at the same place.

| | Docker | Node |
| :--- | :--- | :--- |
| You need | Docker 24+ | Node 22+, Postgres 14+ |
| Postgres | Included | You supply it |
| Time to first page | ~3 minutes | ~5 minutes |
| Good for | Trying it, self-hosting | Developing on it |

### Path A — Docker

Postgres comes with it. Nothing else to install.

1. Clone the repo and enter it.
   ```bash
   git clone https://github.com/bigguyowens/loam.git
   cd loam
   ```
2. Copy the example environment file to `.env`. Compose reads `.env`, not `.env.local`.
   ```bash
   cp .env.local.example .env
   ```
3. Edit `.env` and set two values. `POSTGRES_PASSWORD` can be anything. `JWT_SECRET`
   signs login sessions, so make it long and random:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
4. Set `DATABASE_URL` to match the password you just chose. The host is `loam-db`, the
   compose service name — not `localhost`, which inside the container means the
   container itself:
   ```
   DATABASE_URL=postgresql://loam:YOUR_PASSWORD@loam-db:5432/loam
   ```
5. Start both containers. The app waits for Postgres to report healthy before booting.
   ```bash
   docker compose up -d
   ```
6. Create the schema and load the demo catalogue. Run this once.
   ```bash
   docker compose exec loam node db/setup.js
   ```
7. Open the store. The app listens on port 3000 inside the container and publishes no
   host port, so add a `ports:` mapping to the `loam` service if you want it directly
   on `localhost:3000`, or put a proxy in front of it.

### Path B — Node

1. Install Node 22 or later and Postgres 14 or later. Check both:
   ```bash
   node --version && psql --version
   ```
2. Create an empty database.
   ```bash
   createdb loam
   ```
3. Clone the repo, enter it, and install dependencies.
   ```bash
   git clone https://github.com/bigguyowens/loam.git
   cd loam && npm install
   ```
4. Copy the example environment file to `.env.local`.
   ```bash
   cp .env.local.example .env.local
   ```
5. Edit `.env.local`. Point `DATABASE_URL` at the database you created and set a long
   random `JWT_SECRET`. The `POSTGRES_*` values are for Docker only — ignore them here.
6. Create the schema, generate product art, and seed the demo content. One command.
   Against a local database it finishes in about a second.
   ```bash
   npm run setup
   ```
7. Start the dev server and open <http://localhost:3000>.
   ```bash
   npm run dev
   ```

### Sign in to the admin

Go to `/admin`. The seed prints the account it created: `admin@loam.test` with the
password `loam-admin`.

**Change that before anyone else can reach the site.** Set your own before seeding and
the password is never printed:

```bash
SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='a-long-one' npm run setup
```

### Hosted Postgres

Neon, Supabase, and RDS all work. Append `?sslmode=require` to `DATABASE_URL` and SSL
switches on by itself. Using one of these? Delete the `loam-db` service and the
`loam-db-data` volume from `docker-compose.yml`.

---

## When setup goes wrong

**`syntax error at or near "\"` while creating the schema.**
Your `schema.sql` has psql meta-commands in it, which the Postgres driver can't run.
Pull the latest — this was fixed in `ad56d19`, and `setup.js` now strips them.

**`MODULE_NOT_FOUND: bcryptjs` running setup in Docker.**
Your image predates `55514b5`. Run `docker compose pull` and start again.

**`npm run setup` says tables already present.**
It skips the schema when the database isn't empty, so it never overwrites your data.
Drop the database and recreate it for a clean slate.

**The site loads but every page is 500.**
Almost always `DATABASE_URL`. Under Docker the host is `loam-db`; outside Docker it's
`127.0.0.1`. Check with `docker compose logs loam`.

**Login fails with the password you set.**
`SEED_ADMIN_PASSWORD` is read at seed time, not at login. Changing it in `.env` after
seeding does nothing — re-run the seed, or change the password in the admin.

---

## What you get

**Storefront.** Catalogue with faceted filters, product pages, cart, checkout, promo
codes, wishlists, order history, returns, quote requests, and product reviews with
auto-moderation.

**Admin.** Products with bulk Excel import, categories, orders with a status timeline,
customers, promotions, reviews, returns, and error logs.

**CMS.** Homepage sections, header promo bar, about, contact, FAQ, and a blog. Edited in
the admin, not in source.

**Theme.** Colours and fonts live in the database. Change them in the admin and the
whole site follows, including the admin itself.

Orders are re-priced against the database on every checkout, stock is reserved inside
the same transaction, and item prices sent by the browser are treated as untrusted.

---

## Making it yours

The demo sells plants because the project is called Loam. Nothing in the code assumes
that.

**Start here:** the [architecture notes](https://loam-architecture.treemud.dev) cover the
request lifecycle, the 32-table schema, the three rules the money paths depend on, and a
table telling you which file to open for a given change.

**Want an AI agent to do it?** [docs/BUILD-WITH-AI.md](docs/BUILD-WITH-AI.md) has a
fill-in-the-blanks brief to paste into Claude Code, Cursor, or Codex. It covers the
catalogue, copy, colours, and shipping rules in one pass, and names the two things to
keep for yourself. `AGENTS.md` gives the agent the rules this codebase holds to.

**Catalogue.** Replace `db/catalog.js` with your products and run `npm run db:seed`. Or
skip the demo data and add products through the admin.

**Images.** `npm run db:images` writes placeholder SVGs to `public/products/` from the
catalogue file. Swap in real photography whenever you have it. The `image` column is
just a path.

**Navigation.** Driven by the `categories` and `subcategories` tables. Add a category in
the admin and it appears in the header, the footer, and the homepage. No code to edit.

**Store rules.** `src/lib/commerce-config.ts` holds the free-shipping threshold, the flat
shipping rate, and the price-filter bands — read by the cart, checkout, order placement,
and the admin. Set the bands to straddle your own prices. Bands above your highest price
can never match anything.

**The look.** Four colours come from the admin. Everything else — corner radius, rule
weights, the type scale, spacing — lives in `src/styles/tokens.css`. Components read
tokens and never literal colours, so changing one token moves the whole site at once.
For three worked examples, see `src/styles/skins.css`.

---

## Demo mode

`DEMO_MODE=true` adds a bar letting visitors preview the bundled skins. It exists for the
hosted demo and is **off unless you set it**.

The switch is per visitor: CSS custom properties applied in the browser, remembered in
that visitor's own `localStorage`, never written to the database. Your site-wide theme
stays whatever you set in the admin, so nobody can restyle your store for everyone else.
Leave the flag unset and the bar isn't rendered at all — the extra webfonts aren't even
requested.

---

## Payments

Stripe, or nothing at all. Both are supported deliberately.

**With no provider configured** — the default, and what the demo runs — checkout captures
the order, reserves stock, emails a confirmation, and collects no money. For a store that
invoices on account or takes payment on collection, that is the whole job.

**With Stripe configured**, the order is created first and waits at `awaiting_payment` while
the customer pays — on your own checkout page, or on Stripe's, depending on the layout you
pick below. It becomes a real order only once the payment is confirmed.

### Setting it up

1. Go to **/admin/payments**, choose Stripe, and paste your keys. They're encrypted at rest
   with AES-256-GCM. Or set `STRIPE_SECRET_KEY` and friends in the environment, which always
   wins over the database — the right answer for a serious deployment.
2. In Stripe, add a webhook pointing at `https://your-store/api/webhooks/stripe`, subscribed
   to all seven events below. Subscribe to all of them whatever layout you chose — an
   operator can switch layouts at any time, and the two layouts emit different events:

   ```
   checkout.session.completed                 payment_intent.succeeded
   checkout.session.expired                   payment_intent.payment_failed
   checkout.session.async_payment_succeeded   payment_intent.canceled
   checkout.session.async_payment_failed
   ```

   An event Loam has no use for is ignored. A missing one is a payment it cannot record.
3. Paste the signing secret (`whsec_…`) back into the admin.

The admin page tells you what's still missing rather than failing quietly, including the
case where your key says `live` but the mode says `test`.

### Things worth knowing

**Only Stripe decides that an order is paid — never the browser.** The redirect back from
checkout is a convenience for the customer. It can be closed, lost, or simply typed into the
address bar by anyone, so nothing it says is trusted. There are two ways the answer arrives,
and a store wants both:

- **The webhook**, signed and verified. It arrives even if the shopper closes the tab, which
  makes it the only thing that can settle an order nobody is watching.
- **A direct check at checkout.** Before Loam shows anyone a confirmation, the server asks
  Stripe outright whether that payment succeeded. A webhook is a push, and a push can be
  late — or missing entirely if an event was never subscribed. At the one moment it matters,
  Loam pulls the answer instead of waiting for it.

Both land on the same idempotent `markOrderPaid`, so whichever gets there first wins and the
second changes nothing. **No confirmation page is shown for a payment that has not been
verified.** If Stripe cannot be reached, the order is left honestly unconfirmed rather than
guessed either way: claiming paid could ship goods for free, and claiming failed could reject
money already taken.

Without a webhook secret, Loam refuses to process webhooks at all — so configure one even
though the direct check covers the common path.

**Stock is held for 30 minutes.** It's reserved the moment the order is created, because
that's the only way two people can't buy the last unit. Abandoned checkouts are swept and
the stock returned — opportunistically when the next order is placed, so there's no job
runner to install. Very quiet stores can drive `/api/payments/sweep` from cron instead.

**Totals come from your database, never the browser.** The line items sent to Stripe are
re-priced server-side, with shipping and tax as their own lines so Stripe's total matches
Loam's exactly.

**There is no Stripe SDK.** Creating a session is one form-encoded POST and verifying a
webhook is an HMAC, so `src/lib/stripe.ts` does both with `fetch` and `node:crypto`. Swap
that file for the official library if you'd rather; nothing else needs to change.

**Three checkout layouts, operator's choice.** Set it in the admin:

| Layout | What the shopper sees | Runs on |
|---|---|---|
| **Single page** | Card fields in the payment box, one button | Payment Intent |
| **Two steps** | Stripe's checkout inline, after the order is created | Checkout Session |
| **Redirect** | Stripe's own hosted page, off-site | Checkout Session |

Single page is the fewest steps and the layout most people expect. Two steps hands more of
the flow to Stripe. Redirect is the sturdiest and the only one that needs no publishable
key — the other two run Stripe.js in the browser, and without a publishable key Loam falls
back to redirect rather than rendering a form that can't load.

The layouts emit **different webhook events**. Subscribe to all seven and it doesn't matter
which you pick, or when you switch:

```
checkout.session.completed                 payment_intent.succeeded
checkout.session.expired                   payment_intent.payment_failed
checkout.session.async_payment_succeeded   payment_intent.canceled
checkout.session.async_payment_failed
```

A store missing one takes money and never records the order.

In all three the card fields are an iframe served by Stripe, and Loam's JavaScript can't
read them — that's the point, and it's what keeps you on the lightest PCI questionnaire.
The two inline layouts do mean the shopper's browser loads `js.stripe.com`, which is worth
knowing if you care about third-party requests. It's loaded on demand: a store with
payments switched off never contacts Stripe at all.

There's no npm package behind this either. `@stripe/stripe-js` is a wrapper around a script
tag, so `src/lib/stripe-js.ts` is that wrapper in about forty lines. Stripe.js itself has to
come from Stripe's domain — bundling or self-hosting it breaks the iframe guarantee above and
is against their terms.

**`DEMO_MODE=true` makes a live charge impossible.** Set it on a public demo and live keys are
refused outright rather than warned about: the admin won't save one, the mode selector loses
its live option, and `getPaymentConfig` discards any live key it finds and reports no provider
at all. That last layer is the one that counts — the form isn't the only way a key arrives. A
container environment variable, a database restore, or a copy of a production settings table
all skip the form, and a demo should never be one `STRIPE_SECRET_KEY=` away from billing
someone. A refused key fails closed: no provider, no session, no charge, and a blocker in the
admin saying exactly which switch to flip.

Test keys are unaffected — demo mode exists so the full payment path can be exercised with
`4242 4242 4242 4242` and nothing else.

---

## Analytics

The admin dashboard shows a conversion funnel — product viewed, added to cart, checkout
started, ordered — alongside revenue, top products and the rest. It works out of the box,
with nothing to configure and no third party involved.

**What is recorded.** Four events, written by your own server to your own Postgres, in a
`store_events` table. Each row holds the event, a visitor id, and optionally the product,
order and value.

**What a "visitor id" is.** A truncated SHA-256 of a server-side salt that rotates every
day, plus the visitor's IP address and user agent. The raw IP and user agent are hashed
and thrown away, never stored. Because the salt rotates, the same person is a different id
tomorrow — daily counts are accurate, and following somebody across days is impossible by
construction.

**No cookie is set for this.** Nothing is written to the visitor's device, so the funnel
adds no consent obligation of its own and no banner.

**Known crawlers are dropped** before a row is written. Without that, bots inflate the top
of the funnel and conversion reads far worse than reality.

One honest limit: the top of the funnel is people who opened a *product page*, not
everybody who reached the site. Loam only records these four commerce moments, so somebody
who lands on the homepage and leaves produces no row at all, and referrers are not captured.
For site-wide traffic and referrers, point `ANALYTICS_SCRIPT_URL` and `ANALYTICS_WEBSITE_ID`
at an endpoint you control — a self-hosted [Umami](https://umami.is) or
[Plausible](https://plausible.io) keeps that data on your own box too. Both are unset by
default, and a fresh install of Loam sends nothing to anyone, including us.

**Upgrading an existing store.** `db/schema.sql` only applies to an empty database, so new
tables reach existing stores through `db/ensure.sql`, which runs on every `npm run setup`
and is additive and idempotent by rule. If your dashboard says the funnel has nothing
recorded, run setup once:

```bash
npm run setup          # Path B
docker compose exec loam node db/setup.js   # Path A
```

---

## Self-hosting

The published image is `ghcr.io/bigguyowens/loam:latest`, 341 MB. Running it with
Postgres costs about 103 MB of RAM at idle — 72 MB for the app, 31 MB for the database.

Every setting is read at request time, so one image serves a public demo and a private
store. Change `SITE_URL` or `DEMO_MODE` and restart. No rebuild.

Pushing to `main` builds a fresh image and publishes it to GHCR. If you run `:latest`
behind Watchtower, that redeploys by itself within about five minutes.

---

## Stack

Next.js 16.5 with the App Router and Server Actions. PostgreSQL through `pg`, raw SQL,
no ORM. Custom session auth with a JWT in an httpOnly cookie, bcrypt at cost 12. Resend
for transactional email, optional. Inline styles driven by CSS custom properties.

About 22,600 lines across 198 TypeScript files.

Skipping the ORM is deliberate. Every query is visible, greppable, and yours to change.

---

## Getting in touch

**loam@treemud.dev** — questions, bug reports, "can I use this commercially" (yes), or
telling me something in here is wrong.

Found a security problem? Please don't open a public issue. See [SECURITY.md](SECURITY.md).

Loam is maintained by one person as a side project. That shapes what you should expect:
replies come when they come, and there is no support contract behind any of this. The
licence means you never have to wait for me — the code is yours to fix.

---

## Licence

MIT. Use it, sell what you build with it, no attribution required.

If it saved you time, say thanks. It's free either way.
