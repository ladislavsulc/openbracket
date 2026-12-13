import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { relative, join } from "node:path";
import { spawnSync } from "node:child_process";
import contract from "./request-schemas.json";
import { requestSchemas } from "./request-schemas";
import { endpoints, readVersion, springCup } from "../../components/api-docs/examples";
import { GET } from "../../app/api/v1/openapi.json/route";
import { createBodySchema } from "../studio/patch";

describe("API examples and route coverage", () => {
  it("uses the current Zod request schemas", () => {
    expect(contract, "Regenerate with pnpm api:schema").toEqual(JSON.parse(JSON.stringify(requestSchemas())));
    expect(createBodySchema.parse(springCup).registration?.mode).toBe("openbracket");
  });
  it("describes every implemented method using one example per operation", async () => {
    const result = await GET(new Request("https://openbrackets.org/api/v1/openapi.json"));
    const spec = await result.json();
    const root = "src/app/api/v1";
    const methods: string[] = [];
    for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
      if (file.name !== "route.ts") continue;
      const path =
        "/api/v1/" +
        relative(root, file.parentPath)
          .replaceAll("\\", "/")
          .replace(/\[(\w+)\]/g, "{$1}");
      const code = readFileSync(join(file.parentPath, file.name), "utf8");
      for (const match of code.matchAll(/export (?:async )?function (GET|POST|DELETE|PATCH|PUT)\(/g))
        methods.push(match[1] + " " + path);
    }
    const documented = Object.entries(spec.paths).flatMap(([path, value]) =>
      Object.keys(value as object)
        .filter((m) => ["get", "post", "delete", "patch", "put"].includes(m))
        .map((m) => m.toUpperCase() + " " + path),
    );
    expect(documented.sort()).toEqual(methods.sort());
    expect(endpoints.map((e) => e.method + " " + e.path).sort()).toEqual(methods);
    expect(spec.paths["/api/v1/players"].post.security).toEqual([{ editor: [] }]);
    expect(spec.paths["/api/v1/tournaments/{slug}"].patch.responses["412"]).toBeTruthy();
    expect(spec.components.schemas.WebhookRegisterResponse.required).toContain("managementKey");
  });
  it("supplies valid shell examples and requires a deliberate destination for writes", () => {
    const script = [readVersion, ...endpoints.map((row) => row.curl)].join("\n");
    const result = spawnSync("bash", ["-n"], { input: script, encoding: "utf8" });
    expect(result.status, result.stderr).toBe(0);
    for (const e of endpoints.filter((e) => e.method !== "GET" && !/rules|import/.test(e.path))) {
      expect(e.curl).toContain("OPENBRACKET_ORIGIN:?");
      expect(e.curl).not.toContain("openbrackets.org");
    }
  });
});
