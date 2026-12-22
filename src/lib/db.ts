import { Pool, type PoolClient } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function query<T = Record<string, unknown>>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const result = await pool.query(text, params);
  return result.rows as T[];
}

/** A query bound to one connection inside a transaction. */
export type Tx = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[]
) => Promise<T[]>;

/**
 * Run `fn` inside a transaction. Commits on return, rolls back on throw.
 *
 * Use this whenever a write must not half-happen — placing an order and
 * decrementing stock, or claiming a quote and creating its order.
 */
export async function transaction<T>(fn: (q: Tx) => Promise<T>): Promise<T> {
  const client: PoolClient = await pool.connect();
  const q: Tx = async (text, params) => (await client.query(text, params)).rows as never;
  try {
    await client.query("BEGIN");
    const result = await fn(q);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
