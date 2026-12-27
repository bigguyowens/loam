-- Additive, idempotent schema changes.
--
-- schema.sql is the source of truth for a FRESH database, and setup.js skips
-- it entirely once any table exists. That is deliberate - Loam has no
-- migration tool and no migration ordering to reason about - but it means a
-- table added to schema.sql never reaches a store that is already running.
--
-- This file closes that gap. setup.js runs it on EVERY setup, skipped schema
-- or not, so an existing store picks up new tables by re-running `npm run
-- setup`.
--
-- Rules, so this never becomes a migration system by accident:
--
--   * additive only - CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT
--     EXISTS, ALTER TABLE ... ADD COLUMN IF NOT EXISTS
--   * never DROP, never RENAME, never UPDATE or DELETE data
--   * safe to run any number of times, in any order
--
-- Anything that cannot be expressed that way is a breaking change and belongs
-- in release notes, not here.

-- ─────────────────────────────────────────────────────────────────────────
-- store_events - the conversion funnel
--
-- Why this is not product_views: that table is user_id NOT NULL, so it only
-- ever records signed-in shoppers. It powers "recently viewed" and does that
-- job well. Anonymous traffic - most of a store's traffic - never appears in
-- it, which is why conversion rate could not be computed before this.
--
-- visitor_id is a truncated SHA-256 of a daily-rotating server-side salt plus
-- the client IP and user agent. No cookie, no localStorage, nothing stored on
-- the visitor's device, and the salt rotation means the same person is a
-- different id tomorrow. That is a deliberate trade: daily uniques are
-- accurate, multi-day returning-visitor counts are not possible, and the
-- store owes nobody a consent banner for it.
-- ─────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.store_events (
    id          bigserial PRIMARY KEY,
    event       text    NOT NULL,
    visitor_id  text    NOT NULL,
    user_id     integer,
    product_id  text,
    order_id    integer,
    value_cents integer,
    created_at  timestamp without time zone DEFAULT now() NOT NULL
);

-- Dashboard queries are "events of type X in the last N days", so lead with
-- created_at and let the event type narrow it.
CREATE INDEX IF NOT EXISTS store_events_created_at_idx
    ON public.store_events (created_at DESC);

CREATE INDEX IF NOT EXISTS store_events_event_created_at_idx
    ON public.store_events (event, created_at DESC);

-- Counting distinct visitors per day is the funnel's first number.
CREATE INDEX IF NOT EXISTS store_events_visitor_idx
    ON public.store_events (visitor_id, created_at DESC);

-- ─────────────────────────────────────────────────────────────────────────
-- payment_settings - one row, like site_theme
--
-- The secret key and webhook secret are encrypted at rest (AES-256-GCM,
-- key derived from JWT_SECRET). The publishable key is plaintext because
-- it is published to every browser by design.
--
-- An env var always wins over what is stored here, so a serious deployment
-- keeps secrets out of the database entirely and a casual one can paste
-- keys into the admin without touching a config file.
-- ─────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.payment_settings (
    id                       integer PRIMARY KEY DEFAULT 1,
    provider                 text NOT NULL DEFAULT 'none',     -- none | stripe
    mode                     text NOT NULL DEFAULT 'test',     -- test | live
    checkout_ui              text NOT NULL DEFAULT 'redirect', -- redirect | embedded
    publishable_key          text,
    secret_key_encrypted     text,
    webhook_secret_encrypted text,
    updated_at               timestamp without time zone DEFAULT now() NOT NULL,
    CONSTRAINT payment_settings_single_row CHECK (id = 1)
);

INSERT INTO public.payment_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────
-- Payment state on orders.
--
-- 'unpaid' is the default and is what every existing order keeps: it means
-- no payment was ever required, which is how Loam behaved before Stripe
-- existed and how it still behaves when no provider is configured.
--
--   unpaid            no payment collected, order stands (invoice, pickup)
--   awaiting_payment  stock held, customer is at the payment page
--   paid              confirmed by webhook, never by the browser redirect
--   expired           abandoned; the sweeper returned the stock
--   failed            the provider told us it did not go through
-- ─────────────────────────────────────────────────────────────────────────

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_status   text NOT NULL DEFAULT 'unpaid';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_provider text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_ref      text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_intent   text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS paid_at          timestamp without time zone;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_expires_at timestamp without time zone;

CREATE INDEX IF NOT EXISTS orders_payment_ref_idx
    ON public.orders (payment_ref);

-- The sweeper's only query: unpaid orders past their hold.
CREATE INDEX IF NOT EXISTS orders_payment_expiry_idx
    ON public.orders (payment_expires_at)
    WHERE payment_status = 'awaiting_payment';

-- ─────────────────────────────────────────────────────────────────────────
-- payment_events - webhook idempotency
--
-- Stripe retries a webhook until it gets a 2xx, and will happily deliver
-- the same event twice. The primary key is the provider's own event id, so
-- a replay hits a duplicate-key error and is ignored instead of marking an
-- order paid a second time or releasing stock twice.
-- ─────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.payment_events (
    id          text PRIMARY KEY,
    type        text NOT NULL,
    order_id    integer,
    received_at timestamp without time zone DEFAULT now() NOT NULL
);
