import pg from "pg";
export type Row = Record<string, any>;
export type Query = (sql: string, params?: unknown[]) => Promise<Row[]>;
export type Transaction = <T>(
  owner: string | null,
  fn: (q: Query) => Promise<T>,
) => Promise<T>;
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000,
});
export async function scope(q: Query, owner: string | null) {
  await q("set local search_path=pulse,pg_temp");
  if (owner) {
    await q("set local role pulse_member");
    await q("select set_config('pulse.owner',$1,true)", [owner]);
  }
}
export const transaction: Transaction = async (owner, fn) => {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const q: Query = async (s, v) => (await client.query(s, v)).rows;
    await scope(q, owner);
    const data = await fn(q);
    await client.query("commit");
    return data;
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
};
