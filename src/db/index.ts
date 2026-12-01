import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { normalizeDatabaseUrl } from "./url";

const globalForDb = globalThis as unknown as { pgPool?: Pool };

// Pool-ul nu se conectează până la prima interogare, deci importul e sigur și la build.
function createPool() {
  if (!process.env.DATABASE_URL && process.env.NODE_ENV !== "test") {
    console.warn("[db] DATABASE_URL lipsește — copiază .env.example în .env.");
  }
  return new Pool({
    connectionString: normalizeDatabaseUrl(process.env.DATABASE_URL),
    max: Number(process.env.DATABASE_POOL_MAX) || 10,
  });
}

// Un singur pool per proces (în dev, hot-reload-ul nu deschide conexiuni noi la fiecare salvare).
const pool = globalForDb.pgPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.pgPool = pool;

export const db = drizzle(pool, { schema, casing: "snake_case" });
export type Db = typeof db;
export { pool, schema };
