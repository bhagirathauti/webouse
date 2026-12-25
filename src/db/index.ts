import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type DbClient = NodePgDatabase<typeof schema>;

let pool: Pool | null = null;
let dbInstance: DbClient | null = null;

export function getDbPool(): Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not configured");
    }
    pool = new Pool({
      connectionString: url,
      max: 15,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return pool;
}

export function getDb(): DbClient {
  if (!dbInstance) {
    dbInstance = drizzle(getDbPool(), { schema });
  }
  return dbInstance;
}

export function createDbClient(connectionString: string): { db: DbClient; pool: Pool } {
  const customPool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5_000,
  });
  return {
    db: drizzle(customPool, { schema }),
    pool: customPool,
  };
}

export async function closeDbPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    dbInstance = null;
  }
}

export { schema };
