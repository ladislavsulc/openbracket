import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";

// Free allowances reset at UTC midnight. The CPU budget applies to each
// request, so keep that analysis separate from account-wide daily usage.
// https://developers.cloudflare.com/workers/platform/limits/
// https://developers.cloudflare.com/d1/platform/pricing/
export const allowances = { invocations: 100_000, reads: 5_000_000, writes: 100_000 };
const cpu = 10_000; // microseconds
const stamp = (date) => date.toISOString().replace(/\.\d{3}Z$/, "Z");

export function ranges(hours, now = new Date()) {
  if (!Number.isInteger(hours) || hours < 1 || hours > 24) throw Error("--hours must be 1 through 24");
  const until = stamp(now);
  return {
    since: stamp(new Date(now.getTime() - hours * 3_600_000)),
    midnight: until.slice(0, 10) + "T00:00:00Z",
    until,
  };
}

function value(row, key) {
  const count = Number(row[key]);
  if (row[key] == null || !Number.isFinite(count) || count < 0) throw Error("Missing usage metric " + key);
  return Math.round(count);
}

export function usageReport(window, worker, account, database) {
  const alerts = [];
  if (!worker.length) alerts.push("No Worker observations for the selected interval");
  const versions = worker.map((row) => {
    const invocations = value(row, "invocations");
    const highCpu = value(row, "highCpu");
    const samples = value(row, "observed");
    const version = String(row.scriptVersion);
    if (/exceeded|limit/i.test(row.status))
      alerts.push(version.slice(0, 8) + " had " + row.status + " outcomes");
    if (highCpu) alerts.push(version.slice(0, 8) + " had requests at or above 10 ms");
    const millis = (key) => (row[key] == null ? null : value(row, key) / 1000);
    return {
      version,
      outcome: row.status,
      samples,
      invocations,
      highCpu,
      medianMs: millis("cpuMedian"),
      p95Ms: millis("cpuP95"),
      maxMs: millis("cpuMax"),
    };
  });
  const daily = Object.fromEntries(
    Object.entries(allowances).map(([key, limit]) => {
      const count = value(key === "invocations" ? (account[0] ?? {}) : (database[0] ?? {}), key);
      if (count >= 0.8 * limit) alerts.push("Account " + key + " at least 80% of Free allowance");
      return [key, { estimate: count, allowance: limit, percent: Math.round((10_000 * count) / limit) / 100 }];
    }),
  );
  return { window, daily, versions, alerts: [...new Set(alerts)] };
}

// SQL applies sampling weights to COUNT and SUM. Dividing by the weight
// recovers the raw number of observations. Percentiles use explicit weights.
// https://developers.cloudflare.com/analytics/sql-api/sql-reference/functions/
export function workerQuery(name) {
  if (!/^[a-z0-9_-]+$/i.test(name)) throw Error("Invalid Worker name");
  return `SELECT scriptVersion, status, COUNT(*) AS invocations, SUM(1 / sampleInterval) AS observed,
    SUM(CASE WHEN cpuTimeUs >= ${cpu} THEN 1 ELSE 0 END) AS highCpu,
    quantileWeighted(0.5)(cpuTimeUs,sampleInterval) AS cpuMedian,
    quantileWeighted(0.95)(cpuTimeUs,sampleInterval) AS cpuP95, APPROX_MAX(cpuTimeUs) AS cpuMax
    FROM events.workersInvocations WHERE scriptName = '${name}'
    GROUP BY scriptVersion,status ORDER BY scriptVersion,status LIMIT 1000 FORMAT JSON`;
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      json: { type: "boolean" },
      strict: { type: "boolean" },
      hours: { type: "string", default: "24" },
    },
  });
  const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  const window = ranges(Number(values.hours));
  const query = (sql, since = window.midnight) => {
    const args = [
      "sql",
      "query",
      sql,
      "--scope-account",
      config.account_id,
      "--time-since",
      since,
      "--time-until",
      window.until,
    ];
    const raw = execFileSync("cf", args, {
      encoding: "utf8",
      timeout: 45_000,
      stdio: ["ignore", "pipe", "inherit"],
    });
    const parsed = JSON.parse(raw);
    // rows_before_limit_at_least includes raw input rows for scalar aggregates.
    if (!Array.isArray(parsed.data) || parsed.rows !== parsed.data.length || parsed.rows >= 1000)
      throw Error("Incomplete Cloudflare usage report");
    return parsed.data;
  };
  const report = usageReport(
    window,
    query(workerQuery(config.name), window.since),
    query("SELECT COUNT(*) AS invocations FROM events.workersInvocations FORMAT JSON"),
    query("SELECT SUM(rowsRead) AS reads, SUM(rowsWritten) AS writes FROM events.d1BackendRequest FORMAT JSON"),
  );
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log("Account estimates since", window.midnight, "UTC");
    console.table(report.daily);
    console.log(config.name, window.since, "through", window.until, "UTC");
    console.table(report.versions.map((row) => ({ ...row, version: row.version.slice(0, 8) })));
    console.log(
      "Samples are observations. Other counts are estimates. High CPU alone does not imply a failed request.",
    );
    for (const warning of report.alerts) console.log("•", warning);
  }
  if (values.strict && report.alerts.length) process.exitCode = 1;
}
