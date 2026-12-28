import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const globalForDb = globalThis as unknown as {
  pgClient?: ReturnType<typeof postgres>;
};

const client =
  globalForDb.pgClient ??
  postgres(url, {
    // Hosted databases share connections, which prepared statements may not survive.
    prepare: false,
    // Each server on Vercel has its own pool, so it stays small and lets go.
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
  });
if (process.env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle(client, { schema });
