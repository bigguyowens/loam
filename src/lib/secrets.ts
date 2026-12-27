/**
 * Encryption for secrets the admin pastes into the database.
 *
 * Only used for provider credentials (currently Stripe). Everything else
 * Loam stores is either public or a bcrypt hash.
 *
 * AES-256-GCM, key derived from JWT_SECRET with scrypt. GCM rather than CBC
 * because it authenticates as well as encrypts: a tampered ciphertext fails
 * to decrypt instead of returning plausible garbage that then gets sent to
 * a payment provider.
 *
 * The honest limitation, stated plainly because it decides whether you
 * should use this at all: the database holds the ciphertext and the
 * environment holds the key. Anyone who has both has the secret. This
 * protects a leaked database dump, a backup on someone's laptop, or a
 * read-only SQL injection. It does NOT protect a fully compromised host.
 * If that matters to you, set STRIPE_SECRET_KEY in the environment instead
 * and leave the database field empty - Loam always prefers the env var.
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

const ALGO = "aes-256-gcm";
const VERSION = "v1";

// Fixed, application-specific salt. A random per-value salt would be more
// textbook, but it would have to be stored next to the ciphertext and adds
// nothing here: the threat is a leaked database, and the attacker learns
// nothing from the salt. Keeping it fixed means the format stays short and
// the key is derived once.
const SALT = "loam.payment.secrets.v1";

let cachedKey: Buffer | null = null;
let cachedFrom: string | null = null;

function key(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set; cannot encrypt or decrypt stored secrets");
  if (cachedKey && cachedFrom === secret) return cachedKey;
  cachedKey = scryptSync(secret, SALT, 32);
  cachedFrom = secret;
  return cachedKey;
}

/** Encrypt a secret for storage. Returns "v1:iv:tag:ciphertext", all base64. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);                      // 96-bit nonce, the GCM standard
  const cipher = createCipheriv(ALGO, key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"),
          enc.toString("base64")].join(":");
}

/**
 * Decrypt a stored secret. Returns null rather than throwing when the value
 * is missing, malformed, or was encrypted under a different JWT_SECRET -
 * which is exactly what happens if someone rotates that secret. The caller
 * treats null as "not configured" and the admin page says so, instead of
 * the storefront 500ing at checkout.
 */
export function decryptSecret(stored: string | null | undefined): string | null {
  if (!stored) return null;
  try {
    const [version, ivB64, tagB64, dataB64] = stored.split(":");
    if (version !== VERSION || !ivB64 || !tagB64 || !dataB64) return null;
    const decipher = createDecipheriv(ALGO, key(), Buffer.from(ivB64, "base64"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

/**
 * A safe fingerprint for the admin UI: "sk_test_…4242".
 *
 * The full secret is never sent back to the browser once saved. An admin
 * session is a plausible thing for an attacker to get hold of, and there is
 * no reason for a live key to be readable from a web page when the only
 * legitimate operation is replacing it.
 */
export function maskSecret(secret: string | null | undefined): string | null {
  if (!secret) return null;
  if (secret.length <= 12) return "…";
  const head = secret.slice(0, 8);
  const tail = secret.slice(-4);
  return `${head}…${tail}`;
}
