import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

// Tests exercise real writes. Always start a separate local Next server with
// a throwaway database. Never reuse a dev server or allow a production URL.
const dir = mkdtempSync(join(tmpdir(), "openbracket-browser-"));
try {
  const edge = process.argv[2] === "--edge";
  const result = spawnSync(
    "pnpm",
    [
      "exec",
      "playwright",
      "test",
      "--config",
      "tests/playwright.config.ts",
      ...process.argv.slice(edge ? 3 : 2),
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        OPENBRACKET_TEST_EDGE: edge ? "1" : "",
        DATABASE_URL: "file:" + join(dir, "studio.db"),
        OPENBRACKET_EDITOR_KEY: randomBytes(32).toString("hex"),
        OPENBRACKET_RENDER_DB: "",
        OPENBRACKET_RENDER_DAY: "",
        OPENBRACKET_TEST_DIR: dir,
      },
    },
  );
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
