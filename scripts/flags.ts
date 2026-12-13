import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { COUNTRY_NAMES } from "../src/lib/countries";

// Original inline art remains available offline for the most common countries.
// Serve the other 4:3 flags as images, never injected markup or an external CDN.
const root = dirname(createRequire(import.meta.url).resolve("flag-icons/package.json"));
const list = JSON.parse(readFileSync(join(root, "country.json"), "utf8"));
const out = "public/images/flags";
const extra: Record<string, string> = {};
const names = new Intl.DisplayNames(["en"], { type: "region" });
mkdirSync(out, { recursive: true });
for (const item of list) {
  if (!item.iso || !/^[a-z]{2}$/.test(item.code)) continue;
  const code = item.code.toUpperCase();
  if (Object.hasOwn(COUNTRY_NAMES, code)) continue;
  const file = join(root, "flags", "4x3", item.code + ".svg");
  const content = readFileSync(file, "utf8");
  if (
    !content.startsWith("<svg ") ||
    /<(?:script|image|foreignObject|iframe|!ENTITY)|\son[a-z]+=["']|href=["'](?!#)|url\((?!#)/i.test(content)
  )
    throw Error("Unexpected content in flag " + code);
  copyFileSync(file, join(out, item.code + ".svg"));
  extra[code] = names.of(code) ?? item.name;
}
copyFileSync(join(root, "LICENSE"), join(out, "LICENSE.txt"));
writeFileSync("src/content/flag-names.json", JSON.stringify(extra, null, 2) + "\n");
console.log(Object.keys(extra).length, "supplemental country flags");
