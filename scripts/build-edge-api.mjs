import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

// Compile the actual App Router handlers for the Worker. Only their D1
// connection and post-response callback use a Workers-specific adapter.
// Static assets, the small indexed reads and HTML stay in the outer router.
const base = "src/app";
const api = base + "/api/v1";
const files = [
  ...readdirSync(api, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name === "route.ts")
    .map((entry) => entry.parentPath + "/route.ts"),
  base + "/llms.txt/route.ts",
].sort();
const routes = [];
const imports = [];
for (const file of files) {
  const path = "/" + relative(base, dirname(file)).replaceAll("\\", "/");
  if (["/api/v1/aoe2/catalog", "/api/v1/aoe2/series", "/api/v1/aoe2/feed/[name]"].includes(path)) continue;
  const methods = [
    ...readFileSync(file, "utf8").matchAll(/export (?:async )?function (GET|POST|DELETE|PATCH|PUT|OPTIONS)\(/g),
  ].map((m) => m[1]);
  if (!methods.length) throw Error("Unknown handler exports for " + file);
  const name = "route" + imports.length;
  imports.push("import * as " + name + ' from "./' + file.replaceAll("\\", "/") + '";');
  routes.push(
    JSON.stringify(path) + ":{" + methods.map((method) => method + ":" + name + "." + method).join(",") + "}",
  );
}
const adapter = resolve("edge/api-context.ts");
const result = await build({
  stdin: {
    contents:
      imports.join("\n") +
      '\nimport {dispatch} from "./edge/api-dispatch.ts";\n' +
      "export const serveApi=dispatch({" +
      routes.join(",") +
      "});",
    resolveDir: process.cwd(),
    loader: "ts",
  },
  outfile: ".open-next/openbracket-api.mjs",
  bundle: true,
  minify: true,
  metafile: true,
  format: "esm",
  platform: "neutral",
  external: ["node:*"],
  target: "es2023",
  conditions: ["workerd", "worker"],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  plugins: [
    {
      name: "openbracket-worker-context",
      setup(build) {
        // Precompute the small path registry. Reading one contribution should
        // never require indexing the entire tech tree or championship archive.
        build.onLoad({ filter: /note-pages\.server\.ts$/ }, () => ({
          contents:
            "export const noteTopics=" +
            execFileSync(
              process.execPath,
              [
                "--require",
                "tsx/cjs",
                "-e",
                'process.stdout.write(JSON.stringify(require("./src/lib/aoe2/note-pages.server.ts").noteTopics))',
              ],
              { encoding: "utf8", maxBuffer: 2_000_000 },
            ),
          loader: "js",
        }));
        build.onResolve({ filter: /^next\/server$/ }, () => ({ path: adapter }));
        build.onResolve({ filter: /^(?:@\/db(?:\/index)?|\.\/index)$/ }, (args) => {
          if (args.path !== "./index" || args.resolveDir === resolve("src/db")) return { path: adapter };
        });
      },
    },
  ],
});
for (const path of Object.keys(result.metafile.inputs)) {
  if (path === "src/db/index.ts" || /node_modules\/(?:next|@libsql|@opennextjs)\//.test(path))
    throw Error("Unexpected framework or local driver in the Worker API: " + path);
}
console.log("Compiled", routes.length, "route handlers for direct Worker requests.");
