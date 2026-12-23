/**
 * Fixtures for the invariant tests.
 *
 * Every row these create carries a `loamtest-` marker so a failed run can be
 * cleaned up without touching seeded demo data.
 */

import { query } from "@/lib/db";

export const MARK = "loamtest";

let seq = 0;
const uniq = () => `${MARK}-${Date.now()}-${process.pid}-${seq++}`;

export type Fixture = { id: number };

export async function mkProduct(opts: {
  price: number;
  inventory: number;
  name?: string;
}): Promise<Fixture & { price: number }> {
  const tag = uniq();
  const rows = await query<{ id: number }>(
    `INSERT INTO products (name, slug, description, price, category, inventory, sku, brand, image)
     VALUES ($1, $2, 'test fixture', $3, 'Test', $4, $5, 'Test', '')
     RETURNING id`,
    [opts.name ?? tag, tag, opts.price, opts.inventory, tag],
  );
  return { id: rows[0].id, price: opts.price };
}

export async function mkUser(): Promise<Fixture & { email: string }> {
  const tag = uniq();
  const email = `${tag}@example.test`;
  const rows = await query<{ id: number }>(
    `INSERT INTO users (first_name, last_name, email, password, role)
     VALUES ('Test', 'User', $1, 'not-a-real-hash', 'customer')
     RETURNING id`,
    [email],
  );
  return { id: rows[0].id, email };
}

export async function mkAcceptedQuote(opts: {
  customerId: number;
  productId: number;
  quantity: number;
  quotedPrice: number;
}): Promise<Fixture> {
  const rows = await query<{ id: number }>(
    `INSERT INTO quotes (customer_id, created_by_id, status, order_id)
     VALUES ($1, $1, 'accepted', NULL)
     RETURNING id`,
    [opts.customerId],
  );
  const quoteId = rows[0].id;

  await query(
    `INSERT INTO quote_items
       (quote_id, product_id, product_name, product_sku, product_image, product_slug,
        quantity, original_price, quoted_price)
     VALUES ($1, $2, $3, $4, '', $5, $6, $7, $8)`,
    [
      quoteId,
      String(opts.productId),
      `${MARK} item`,
      `${MARK}-sku`,
      `${MARK}-slug`,
      opts.quantity,
      opts.quotedPrice,
      opts.quotedPrice,
    ],
  );
  return { id: quoteId };
}

export const shipping = {
  firstName: "Test",
  lastName: "User",
  email: "test@example.test",
  phone: "555-0100",
  company: "",
  address: "1 Test Way",
  city: "Testville",
  state: "GA",
  zip: "30101",
  country: "US",
};

export function cartLine(
  productId: number,
  opts: { claimedPrice: number; quantity: number },
) {
  return {
    id: String(productId),
    name: "whatever the client says",
    slug: "client-slug",
    image: "",
    price: opts.claimedPrice,
    quantity: opts.quantity,
    sku: "client-sku",
    brand: "client-brand",
  };
}

/** Remove every row these tests created, in FK-safe order. */
export async function cleanup() {
  await query(
    `DELETE FROM quote_items WHERE quote_id IN
       (SELECT id FROM quotes WHERE customer_id IN
          (SELECT id FROM users WHERE email LIKE $1))`,
    [`${MARK}-%`],
  );
  await query(
    `UPDATE quotes SET order_id = NULL WHERE customer_id IN
       (SELECT id FROM users WHERE email LIKE $1)`,
    [`${MARK}-%`],
  );
  await query(
    `DELETE FROM quotes WHERE customer_id IN (SELECT id FROM users WHERE email LIKE $1)`,
    [`${MARK}-%`],
  );
  await query(`DELETE FROM orders WHERE shipping->>'city' = 'Testville'`);
  await query(
    `DELETE FROM orders WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)`,
    [`${MARK}-%`],
  );
  await query(`DELETE FROM users WHERE email LIKE $1`, [`${MARK}-%`]);
  await query(`DELETE FROM products WHERE slug LIKE $1`, [`${MARK}-%`]);
}
