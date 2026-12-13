import { readFileSync } from "node:fs";
import { bindings, defineConfig } from "cf/config";

// OpenNext still reads the original configuration when producing its bundle.
const config = JSON.parse(readFileSync("../wrangler.jsonc", "utf8"));
const db = config.d1_databases[0];

export default defineConfig({
  accountId: config.account_id,
  worker: {
    name: config.name,
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags,
    entrypoint: "worker.mjs",
    domains: config.routes.map(({ pattern }: { pattern: string }) => pattern),
    assets: { runWorkerFirst: ["/_rendered/*"] },
    env: {
      NEXT_PUBLIC_SITE_URL: bindings.text(config.vars.NEXT_PUBLIC_SITE_URL),
      DB: bindings.d1({ name: db.database_name, id: db.database_id }),
      WORKER_SELF_REFERENCE: bindings.worker({ worker: config.name }),
      ASSETS: bindings.assets(),
    },
  },
});
