import type { D1Database } from "@cloudflare/workers-types";
import * as schema from "./schema";
import { DDL_STATEMENTS, getD1Db, seedPlayersIfEmpty, seedTournamentsOnce, type AppDb } from "./bootstrap";

export type { AppDb } from "./bootstrap";

async function getCloudflareD1(): Promise<D1Database | null> {
  try {
    const mod = await import("@opennextjs/cloudflare");
    const ctx = await mod.getCloudflareContext({ async: true });
    const env = ctx?.env as { DB?: D1Database } | undefined;
    return env?.DB ?? null;
  } catch {
    return null;
  }
}

let localDbPromise: Promise<AppDb> | null = null;

async function getLocalLibsqlDb(): Promise<AppDb> {
  if (!localDbPromise) {
    localDbPromise = (async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const { createClient } = await import("@libsql/client");
      const { drizzle: drizzleLibsql } = await import("drizzle-orm/libsql");

      const dbUrl = process.env.DATABASE_URL ?? "file:./data/openbracket.db";
      if (dbUrl.startsWith("file:")) {
        const filePath = dbUrl.slice("file:".length);
        if (filePath !== ":memory:") {
          const dir = path.dirname(
            path.resolve(/*turbopackIgnore: true*/ process.cwd(), filePath)
          );
          fs.mkdirSync(dir, { recursive: true });
        }
      }

      const client = createClient({
        url: dbUrl,
        authToken: process.env.DATABASE_AUTH_TOKEN,
      });
      await client.executeMultiple(`${DDL_STATEMENTS.join(";\n")};`);
      const instance = drizzleLibsql(client, { schema }) as unknown as AppDb;
      if (!process.env.OPENBRACKET_RENDER_DB) {
        await seedTournamentsOnce(instance);
        await seedPlayersIfEmpty(instance);
      }
      return instance;
    })().catch((err) => {
      localDbPromise = null;
      throw err;
    });
  }
  return localDbPromise;
}

export async function getDb(): Promise<AppDb> {
  if (process.env.OPENBRACKET_RENDER_DB || process.env.DATABASE_URL?.startsWith("file:")) return getLocalLibsqlDb();
  const d1 = await getCloudflareD1();
  if (d1) return getD1Db(d1);
  return getLocalLibsqlDb();
}

export async function ensureDbReady(): Promise<void> {
  await getDb();
}
