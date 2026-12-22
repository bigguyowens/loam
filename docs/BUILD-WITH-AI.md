# Build your store with an AI agent

Loam is a working store on day one. Turning it into *your* store means replacing the
catalogue, the words, and the look. An AI coding agent does that well, because every
one of those lives in a known file.

Fill in the brief below, paste it into Claude Code, Cursor, Codex, or whatever you use,
and let it work. Have it run `npm run setup` and `npm run dev` first so it can see the
site before it starts changing things.

Before you start: clone the repo, get it running, and sign in to the admin once. You'll
catch a bad answer much faster if you know what the thing looks like working.

---

## The brief

Copy everything in the block, replace the bracketed parts, and delete what doesn't apply.

```text
I'm building an online store from Loam, a self-hosted Next.js + Postgres starter
that's already cloned and running at http://localhost:3000.

Read AGENTS.md first. It lists the rules this codebase holds to — tokens instead of
literal colours, store rules in one config file, server-side re-pricing. Follow them.

ABOUT THE BUSINESS
- What I sell: [e.g. roasted coffee beans and brewing gear]
- Who buys it: [e.g. home brewers who grind fresh, mostly repeat customers]
- Business name: [NAME]
- Tone: [e.g. warm and nerdy, or plain and technical, or playful]

CATALOGUE
- Roughly [N] products across these categories: [list them]
- Price range: [e.g. $12 to $90]
- Unit: [each / bag / kg / box]
- I [do / don't] have product photos yet.

LOOK
- Closest of the three bundled skins: [letterpress / studio / press]
  (see them at https://demo-loam.treemud.dev — switch from the bar at the top)
- Colours: [e.g. dark brown, cream, a burnt orange accent] or [use the skin's defaults]
- Fonts: [names, or "pick something that fits"]

SHIPPING
- Free over: [$ amount]
- Flat rate below that: [$ amount]

WHAT I WANT YOU TO DO
1. Replace db/catalog.js with my categories and products, then run `npm run db:seed`.
2. Regenerate the placeholder art with `npm run db:images`.
3. Set the shipping threshold, flat rate, and price-filter bands in
   src/lib/commerce-config.ts. Make the bands straddle my actual prices — a band
   above my highest price can never match anything.
4. Update the homepage, about, contact and FAQ copy to suit the business. Tell me
   which of these are editable in the admin so I can do the rest myself.
5. Set the theme colours and fonts, using tokens only. No literal hex in components.
6. Rewrite the footer and header wording.
7. Leave DEMO_MODE unset. The skin switcher is for the public demo, not my store.

CHECKS
Run `npx tsc --noEmit` and `npm run build` when you're done. Both must pass. Then
tell me what you changed, and what's left for me to do in the admin.
```

---

## What to hand it, and what to keep

Agents do the mechanical work well: catalogue data, config values, copy passes, token
changes. Keep two things for yourself.

**Your prices and stock.** Have it scaffold the structure, then set the real numbers
yourself or import them. A wrong price that reaches checkout is expensive.

**Your admin password.** Set `SEED_ADMIN_PASSWORD` yourself before seeding. Don't put a
real credential in a prompt.

---

## Good follow-up prompts

Each of these is small enough that you can check the result.

**Add a product field.** "Add a `care_level` column to products, surface it on the
product page and as a filter on the catalogue, and include it in `db/catalog.js`."

**Change the geometry.** "Make the whole site rounded and soft rather than square.
Change only `src/styles/tokens.css`, not components."

**Write the content.** "Write the About page and three blog posts for this business.
Put them in the seed so they survive a re-seed."

**A fourth skin.** "Add a skin called `market` to `src/styles/skins.css` and
`src/lib/skins.ts` — heavy slab serif, warm paper, thick rules."

---

## When it goes wrong

**It hardcoded colours.** Tell it to read `AGENTS.md` again and replace every literal
with a token. Check with:

```bash
grep -rn "#[0-9a-fA-F]\{6\}" src/ --include=*.tsx --include=*.ts
```

Six files hold literals on purpose, and the grep will show them:

| File | Why |
| :--- | :--- |
| `lib/email.ts` | Email clients ignore CSS variables |
| `lib/theme-config.ts` | Preset values are data, not styling |
| `lib/skins.ts` | Same — palette definitions |
| `app/actions/theme.ts` | Default theme values |
| `app/global-error.tsx` | Renders without the stylesheet |
| `components/demo-bar.tsx` | Must stay readable whatever skin it's previewing |

Anything outside those six is a bug.

**It added an ORM.** Revert it. Raw SQL is deliberate, and the re-pricing logic in
`app/actions/orders.ts` depends on it.

**The build passes but a page is blank.** Usually light text on a light background. The
container needs `className="on-dark"`, or the text needs a darker token.

**It changed the checkout totals.** Check `src/app/actions/orders.ts` still re-prices
from the database. The browser's numbers are never authoritative.
