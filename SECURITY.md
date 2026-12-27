# Security

## Reporting a vulnerability

Email **loam@treemud.dev**, or use GitHub's private vulnerability reporting on this
repository (Security → Report a vulnerability). Either reaches me privately.

Please don't open a public issue for a security problem. Loam is self-hosted, so a
public report tells every running store about the hole before any of them can patch it.

Useful things to include, if you have them: what you found, how to reproduce it, which
version or commit, and what an attacker could actually do with it. A proof of concept
helps more than a scanner output.

## What to expect

Loam is maintained by one person as a side project, and being straight about that is
more useful than a response-time promise I can't keep:

- I'll acknowledge a report when I see it, usually within a few days.
- Anything that lets someone read or change another customer's data, place an order they
  shouldn't, or reach the admin without credentials gets fixed first and fast.
- Lower-severity issues get fixed when they get fixed.
- I'll credit you when the fix ships, unless you'd rather I didn't.

There is no bug bounty. There is no support contract. The MIT licence means you can
always fix it yourself and don't have to wait for me.

## Supported versions

There are no releases. `main` is the supported version, and the published image
`ghcr.io/bigguyowens/loam:latest` tracks it.

If you're running a pinned image, a fix won't reach you until you pull a newer one.

## What is and isn't in scope

In scope: the application code in this repository — authentication and sessions, the
server actions, the admin, the API routes, the SQL, the Docker image as published.

Out of scope, because they belong to whoever is running the store rather than to Loam:

- Your deployment. Exposed Postgres ports, a weak `JWT_SECRET`, a `.env` committed to a
  repository, missing TLS, an out-of-date host.
- The seeded admin account. `db/setup.js` creates one with a default password, and the
  README says to change it. Leaving it is a configuration choice, not a vulnerability.
- The public demo at `demo-loam.treemud.dev`. It's a throwaway with fake products and
  resets freely. Please don't use it as a target — report against the code instead.
- Denial of service through sheer volume. There's no rate limiting in front of Loam by
  default; put something there if you need it.

## Things I already know about

Stated plainly so nobody spends their evening writing these up:

- **No rate limiting.** Login, password reset and checkout will all accept requests as
  fast as you can send them. Put a reverse proxy or WAF in front for anything real.
- **No CSRF tokens on server actions** beyond what Next.js provides by default.
- **Prices are re-read from the database** on order placement, so a tampered cart can't
  change what you're charged — that one is deliberate and tested. If you find a path
  around it, that *is* a vulnerability and I want to hear about it.

## Payments

Worth stating separately, because it's the part where a bug costs real money.

Loam never sees a card number. With Stripe configured, the customer is sent to Stripe's
own hosted checkout; card details do not touch the application or its database.

An order is marked paid by the webhook handler and nowhere else, behind signature
verification with a timestamp tolerance against replay, and behind an idempotency table so
a redelivered event can't pay an order twice. Line items sent to Stripe are re-priced
server-side.

Stripe credentials pasted into the admin are encrypted at rest with AES-256-GCM, keyed from
`JWT_SECRET`. Be clear-eyed about what that buys: it protects a leaked database dump or a
read-only SQL injection, because the key lives in the environment rather than the database.
It does **not** protect a fully compromised host, where an attacker has both. Set
`STRIPE_SECRET_KEY` in the environment if that distinction matters to you — it takes
precedence and the database field can stay empty.

Specifically in scope and worth your time: a way to mark an order paid without a valid
webhook signature, a way to replay a webhook for a second effect, a way to make Stripe's
total differ from the order total, a way to read a stored secret back out through the
admin, or a way to make the stock sweeper release inventory from a live checkout.
