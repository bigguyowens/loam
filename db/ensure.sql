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
