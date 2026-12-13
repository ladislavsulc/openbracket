import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import { reportChanges } from "./changes.mjs";
import { shardCount } from "../../src/lib/aoe2/ranked-keys.mjs";

const output = ["public/aoe2", "src/content/aoe2"];

// Compile against a copy, including all files that the TypeScript audit imports.
// Preserve the shared request log and source cache even on a failed refresh.
function prepare(dir) {
  for (const name of [
    "public/aoe2",
    "src/content",
    "src/lib",
    "scripts/aoe2/status.ts",
    "scripts/aoe2/cups.ts",
    "scripts/aoe2/discover.ts",
    "tsconfig.json",
    "package.json",
  ]) {
    cpSync(name, join(dir, name), { recursive: true });
  }
  mkdirSync("data/aoe2-cache", { recursive: true });
  mkdirSync(join(dir, "data"));
  for (const name of ["node_modules", "data/aoe2-cache"])
    symlinkSync(resolve(name), join(dir, name), "junction");
}
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
function snapshot(dir) {
  const files = new Map();
  for (const root of output) {
    for (const name of readdirSync(join(dir, root), { recursive: true, withFileTypes: true })) {
      if (!name.isFile() || !/\.(?:json|bin)$/.test(name.name)) continue;
      const path = join(name.parentPath, name.name);
      files.set(relative(dir, path), readFileSync(path));
    }
  }
  return files;
}
function verifyAssets(dir) {
  const read = (name) => JSON.parse(readFileSync(join(dir, "src/content/aoe2", name + ".json"), "utf8"));
  const verify = (name, digest) => {
    const data = readFileSync(join(dir, "public/aoe2", name + ".bin"));
    if (sha(data).slice(0, 16) !== digest || data.length > 25 * 1024 * 1024)
      throw Error("Check generated asset " + name);
  };
  const ladder = read("ladder"),
    search = read("ranked-search");
  for (const board of ladder.modes) verify("ladder/" + board.mode, board.digest);
  if (
    search.date !== ladder.date ||
    search.total !== ladder.profiles ||
    search.parts.length !== shardCount ||
    search.modes.join(",") !== ladder.modes.map((row) => row.mode).join(",")
  )
    throw Error("Rebuild the cross-ladder search index before publishing");
  search.parts.forEach((value, i) => verify("search/" + i, value));
  for (const team of [false, true]) {
    const index = read(team ? "team-stats" : "stats");
    verify("stats/" + (team ? "teams" : "matches"), index.grid);
    if (index.profilesDigest.length !== 64) throw Error("Incomplete profile data");
    index.profilesDigest.forEach((value, i) => verify("stats/" + (team ? "team-" : "") + "form-" + i, value));
  }
}

function replace(path, bytes) {
  if (!bytes) {
    rmSync(path, { force: true });
    return;
  }
  const tmp = path + "." + randomUUID() + ".tmp";
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(tmp, bytes, { flag: "wx" });
    renameSync(tmp, path);
  } finally {
    rmSync(tmp, { force: true });
  }
}

// Detect local work that arrived during downloads. Put back only files this
// refresh actually changed if an interrupted write fails during publication.
export function publish(before, after, write = replace, current = snapshot(process.cwd())) {
  const updated = [];
  const equal = (a, b) => a === b || (!!a && !!b && a.equals(b));
  for (const name of new Set([...before.keys(), ...current.keys()])) {
    if (!equal(current.get(name), before.get(name)))
      throw Error("Local data changed during refresh. Nothing replaced. Check " + name);
  }
  try {
    for (const [name, data] of after) {
      if (equal(before.get(name), data)) continue;
      write(name, data);
      updated.push(name);
    }
  } catch (error) {
    for (const name of updated.reverse()) write(name, before.get(name));
    throw error;
  }
  return updated.length;
}

export function refresh(args = process.argv.slice(2)) {
  const { values } = parseArgs({
    args,
    options: {
      only: { type: "string" },
      cached: { type: "boolean" },
      changes: { type: "boolean" },
      "dry-run": { type: "boolean" },
      strict: { type: "boolean" },
      limit: { type: "string", default: "50" },
      "accept-pair-changes": { type: "string", multiple: true },
    },
  });
  const sources = ["competition", "calendar", "releases", "ranked"];
  if (values.only && !sources.includes(values.only)) throw Error("Choose --only " + sources.join(", "));
  if (values.cached && values.only && values.only !== "competition")
    throw Error("--cached recompiles only the tournament cache.");
  if (values.cached && !existsSync("data/aoe2-cache/players.json"))
    throw Error("Collect the tournament source lists first.");
  const include = (key) => !values.only || key === values.only;
  const before = snapshot(process.cwd());
  const dir = mkdtempSync(join(tmpdir(), "openbracket-data-"));
  function run(script, ...options) {
    const typescript = script.endsWith(".ts");
    const file = "scripts/aoe2/" + script;
    const result = spawnSync(
      process.execPath,
      typescript ? ["--import", "tsx", file, ...options] : [resolve(file), ...options],
      { cwd: dir, stdio: "inherit", env: { ...process.env, TSX_TSCONFIG_PATH: join(dir, "tsconfig.json") } },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error(script + " did not pass. The published snapshot is unchanged.");
  }
  try {
    prepare(dir);
    if (include("competition")) {
      if (!values.cached) run("collect.mjs", "--refresh", "--standings", "--results", "--limit", values.limit);
      run(
        "catalog.mjs",
        ...(values["accept-pair-changes"] ?? []).flatMap((id) => ["--accept-pair-changes", id]),
      );
    }
    if (!values.cached) {
      if (include("calendar")) {
        run("official.mjs");
        run("discover.ts", ...(values.strict ? ["--strict"] : []));
      }
      if (include("releases")) run("patches.mjs");
      if (include("ranked")) {
        run("ladder.mjs");
        run("ranked-stats.mjs");
      }
    }
    run("accounts.mjs");
    verifyAssets(dir);
    run("status.ts", ...(values.strict ? ["--strict"] : []));
    const after = snapshot(dir);
    if ([...before.keys()].some((name) => !after.has(name)))
      throw Error("Incomplete generated data. Nothing replaced.");
    const changed = [...after].filter(([name, data]) => !before.get(name)?.equals(data));
    console.log("Validated", after.size, "files ·", changed.length, "changed.");
    reportChanges(before, after, values.changes);
    if (values["dry-run"]) {
      console.log("Dry run. No project data replaced.");
      return;
    }
    console.log(
      "Updated",
      publish(before, after),
      "local data files. Run your release checks before deployment.",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (import.meta.main) refresh();
