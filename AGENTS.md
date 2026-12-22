# Agent guide to Loam

Read this before changing code. The rules below are not style preferences —
each one exists because breaking it has already caused a bug here.

## Working on Loam

**Never write a literal colour.** Every colour comes from a token:
`var(--ink)`, `var(--paper)`, `var(--rule)`, `var(--color-accent)`, and the
semantic pairs `--ok`/`--ok-bg`, `--warn`/`--warn-bg`, `--bad`/`--bad-bg`,
`--info`/`--info-bg`. Tokens live in `src/styles/tokens.css`. A hex value in a
component breaks theming and every skin at once.

**Never write a literal `borderRadius`.** Use `var(--radius)`. Skins change the
geometry by rebinding that token; a hardcoded `0` or `8` ignores them.

**Light text on a dark ground needs `.on-dark`.** The `--ink-*` ramp is built for
paper. Inside a dark region, put `className="on-dark"` on the container and the
ramp rebinds to legible values. Writing `color: var(--paper)` on a light
background makes text invisible — this has happened.

**Store rules live in one file.** Shipping thresholds, flat rates and price bands
are in `src/lib/commerce-config.ts`. They were once copied across eight files and
disagreed with each other. Do not reintroduce a literal.

**Prices are never trusted from the client.** `placeOrderAction` re-prices every
line against the database, checks stock, and reserves it inside the same
transaction. Cart data arrives from `localStorage` and is attacker-controlled.
Do not "simplify" that by using the submitted totals.

**Navigation comes from the database.** Categories and subcategories drive the
header, footer and homepage via `src/lib/nav.ts`. Never hardcode a category list.

**No ORM, on purpose.** Raw SQL through `pg`. Parameterise every query. Do not add
Prisma or Drizzle.

**Demo-only code is gated on `DEMO_MODE`,** read server-side at request time so one
image serves both a demo and a real store. Never gate runtime behaviour on a
`NEXT_PUBLIC_` variable: those are inlined at build and cannot be overridden by
whoever runs the image.

## Checks before you call something done

```bash
npx tsc --noEmit     # must be 0 errors
npm run build        # must exit 0
```

A fresh-database check is worth running after touching `db/`:

```bash
createdb loam_check && DATABASE_URL=postgresql://localhost/loam_check npm run setup
```

`setup.js` skips the schema when tables already exist, so testing against your
existing database proves nothing about a new install.

## Layout

| Path | What's in it |
| :--- | :--- |
| `src/app/` | Routes, server actions in `actions/` |
| `src/components/` | Shared UI |
| `src/lib/` | db, auth, nav, commerce-config, skins |
| `src/styles/` | tokens.css, skins.css, per-area layout CSS |
| `db/` | schema.sql, catalog.js, seed scripts |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
