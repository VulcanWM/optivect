import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString)
	throw new Error("Set DATABASE_URL to the pooled Neon connection string.");

const globalDb = globalThis as typeof globalThis & { optivectPool?: Pool };
const pool = globalDb.optivectPool ?? new Pool({ connectionString });

if (process.env.NODE_ENV !== "production") globalDb.optivectPool = pool;

export const db = drizzle(pool, { schema });
