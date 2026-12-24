import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

/** Mỗi module có Postgres riêng (CNPG cluster pg-<module>); không module nào nối DB của module khác. */
export function connectDb<TSchema extends Record<string, unknown>>(url: string, schema: TSchema) {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  return { pool, db: drizzle(pool, { schema }) };
}
