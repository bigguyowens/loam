/**
 * Demo mode must make charging a real card impossible, not merely unlikely.
 *
 * The admin form refuses a live key, but the form is not the only way one
 * arrives: the container environment, a database restore, or a copy of a
 * production settings table all bypass it. These tests go after that - a
 * live key planted directly in the database, and a live key planted in
 * process.env, both of which skip every bit of form validation.
 */

import { describe, it, expect, beforeEach, afterEach, afterAll } from "vitest";
import { query } from "@/lib/db";
import { getPaymentConfig, getPaymentConfigPublic, isLiveKey, liveKeyRefused } from "@/lib/payments";
import { encryptSecret } from "@/lib/secrets";

const ORIGINAL_DEMO = process.env.DEMO_MODE;
const ORIGINAL_ENV_KEY = process.env.STRIPE_SECRET_KEY;

// Not a real key, and shaped to stay clear of secret scanners while still
// matching the live prefix the guard keys on. See tests/payments.test.ts.
const LIVE_LOOKALIKE = "sk" + "_live_" + "placeholder-not-a-real-key";
const TEST_LOOKALIKE = "sk" + "_test_" + "placeholder-not-a-real-key";

async function setStoredSecret(value: string | null) {
  await query(
    `UPDATE payment_settings
        SET provider = 'stripe', mode = 'test',
            secret_key_encrypted = $1,
            webhook_secret_encrypted = $2
      WHERE id = 1`,
    [value ? encryptSecret(value) : null, encryptSecret("signing-key-for-tests-only")],
  );
}

beforeEach(() => {
  process.env.JWT_SECRET ??= "test-secret-not-a-real-one";
  delete process.env.STRIPE_SECRET_KEY;
});

afterEach(async () => {
  await query(
    `UPDATE payment_settings
        SET provider = 'none', mode = 'test', checkout_ui = 'redirect',
            publishable_key = NULL,
            secret_key_encrypted = NULL, webhook_secret_encrypted = NULL
      WHERE id = 1`);
});

afterAll(() => {
  if (ORIGINAL_DEMO === undefined) delete process.env.DEMO_MODE;
  else process.env.DEMO_MODE = ORIGINAL_DEMO;
  if (ORIGINAL_ENV_KEY === undefined) delete process.env.STRIPE_SECRET_KEY;
  else process.env.STRIPE_SECRET_KEY = ORIGINAL_ENV_KEY;
});

describe("key classification", () => {
  it("treats sk_live_ as live", () => {
    expect(isLiveKey(LIVE_LOOKALIKE)).toBe(true);
  });

  it("treats restricted rk_live_ keys as live too", () => {
    // A scoped key is not a harmless key. With charge permission it bills a
    // real card exactly like an unrestricted one.
    expect(isLiveKey("rk" + "_live_" + "scoped-but-still-real")).toBe(true);
  });

  it("does not treat test keys as live", () => {
    expect(isLiveKey(TEST_LOOKALIKE)).toBe(false);
    expect(isLiveKey("rk" + "_test_" + "scoped")).toBe(false);
  });

  it("handles absent keys", () => {
    expect(isLiveKey(null)).toBe(false);
    expect(isLiveKey(undefined)).toBe(false);
    expect(isLiveKey("")).toBe(false);
  });

  it("only refuses when demo mode is on", () => {
    expect(liveKeyRefused(LIVE_LOOKALIKE, true)).toBe(true);
    expect(liveKeyRefused(LIVE_LOOKALIKE, false)).toBe(false);
    expect(liveKeyRefused(TEST_LOOKALIKE, true)).toBe(false);
  });
});

describe("a live key stored in the database", () => {
  it("is discarded in demo mode, leaving no provider", async () => {
    process.env.DEMO_MODE = "true";
    await setStoredSecret(LIVE_LOOKALIKE);

    const cfg = await getPaymentConfig();
    expect(cfg.liveKeyRefused).toBe(true);
    expect(cfg.secretKey).toBeNull();
    // The property that matters: with no provider, placeOrderAction never
    // reaches the Stripe branch, so no session is created and nothing is
    // charged.
    expect(cfg.provider).toBe("none");
  });

  it("is honoured when demo mode is off", async () => {
    process.env.DEMO_MODE = "false";
    await setStoredSecret(LIVE_LOOKALIKE);

    const cfg = await getPaymentConfig();
    expect(cfg.liveKeyRefused).toBe(false);
    expect(cfg.secretKey).toBe(LIVE_LOOKALIKE);
    expect(cfg.provider).toBe("stripe");
  });

  it("leaves test keys working normally in demo mode", async () => {
    process.env.DEMO_MODE = "true";
    await setStoredSecret(TEST_LOOKALIKE);

    const cfg = await getPaymentConfig();
    expect(cfg.liveKeyRefused).toBe(false);
    expect(cfg.secretKey).toBe(TEST_LOOKALIKE);
    expect(cfg.provider).toBe("stripe");
  });
});

describe("a live key injected through the environment", () => {
  it("is discarded too - env is not a way around demo mode", async () => {
    process.env.DEMO_MODE = "true";
    process.env.STRIPE_SECRET_KEY = LIVE_LOOKALIKE;
    await setStoredSecret(null);

    const cfg = await getPaymentConfig();
    expect(cfg.secretKey).toBeNull();
    expect(cfg.provider).toBe("none");
    expect(cfg.liveKeyRefused).toBe(true);
  });
});

describe("what the admin is told", () => {
  it("explains the refusal first, above every other blocker", async () => {
    process.env.DEMO_MODE = "true";
    await setStoredSecret(LIVE_LOOKALIKE);

    const pub = await getPaymentConfigPublic();
    expect(pub.ready).toBe(false);
    expect(pub.demoMode).toBe(true);
    expect(pub.liveKeyRefused).toBe(true);
    expect(pub.blockers[0]).toMatch(/LIVE key .* ignored .* demo mode/);
  });

  it("does not also claim the key is simply missing", async () => {
    process.env.DEMO_MODE = "true";
    await setStoredSecret(LIVE_LOOKALIKE);

    const pub = await getPaymentConfigPublic();
    // Two contradictory messages would send the operator to paste the same
    // rejected key again.
    expect(pub.blockers.filter(b => /No secret key/.test(b))).toHaveLength(0);
  });

  it("never reports live mode while demo mode is on", async () => {
    process.env.DEMO_MODE = "true";
    await query(`UPDATE payment_settings SET mode = 'live' WHERE id = 1`);

    const cfg = await getPaymentConfig();
    expect(cfg.mode).toBe("test");
  });
});
