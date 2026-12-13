import { defineConfig } from "@playwright/test";

const dir = process.env.OPENBRACKET_TEST_DIR;
if (!dir || process.env.DATABASE_URL !== "file:" + dir + "/studio.db") {
  throw Error("Run pnpm test:browser for an isolated test database.");
}

const edge = process.env.OPENBRACKET_TEST_EDGE === "1";
const port = edge ? 3279 : 3277;
const baseURL = "http://127.0.0.1:" + port;
export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  workers: 1,
  reporter: "line",
  outputDir: edge ? "../test-results/edge" : "../test-results/next",
  use: {
    baseURL,
    locale: "en-US",
    timezoneId: "Europe/Prague",
    reducedMotion: "reduce",
    screenshot: "only-on-failure",
    actionTimeout: 8000,
    navigationTimeout: 15000,
  },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1440, height: 920 } } },
    {
      name: "mobile",
      use: { browserName: "webkit", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: edge
    ? {
        command: `pnpm exec cf dev -- --port ${port} --ip 127.0.0.1 --local --persist-to "${dir}/d1" --var OPENBRACKET_EDITOR_KEY:${process.env.OPENBRACKET_EDITOR_KEY}`,
        env: { DATABASE_URL: "", CLOUDFLARE_API_TOKEN: "", CLOUDFLARE_ACCOUNT_ID: "", CLOUDFLARE_API_KEY: "" },
        cwd: "../edge",
        url: baseURL + "/api/v1/tournaments?game=aoe2",
        timeout: 60000,
        reuseExistingServer: false,
      }
    : {
        command: `pnpm exec next start --hostname 127.0.0.1 --port ${port}`,
        cwd: "..",
        url: baseURL + "/studio",
        timeout: 35000,
        reuseExistingServer: false,
      },
});
