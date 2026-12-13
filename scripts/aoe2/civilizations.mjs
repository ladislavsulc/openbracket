import { readFileSync, writeFileSync } from "node:fs";

// Pin data and locale strings to the same reviewed game version. Extract names,
// specializations, availability and base statistics. Leave out prose and artwork.
const revision = "e56728e76b7d08301fba7b18d5f16bc8554c109a";
async function get(name) {
  if (process.env.AOE2_TREE_ROOT)
    return JSON.parse(readFileSync(process.env.AOE2_TREE_ROOT + "/" + name, "utf8"));
  const url = "https://raw.githubusercontent.com/SiegeEngineers/aoe2techtree/" + revision + "/data/" + name;
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw Error(url + " returned " + response.status);
  return response.json();
}
const [{ civs, data }, strings] = await Promise.all([get("data.json"), get("locales/en/strings.json")]);
const checks = {
  Tech: {
    12: "Crop Rotation",
    39: "Husbandry",
    75: "Blast Furnace",
    80: "Plate Barding Armor",
    201: "Bracer",
    215: "Squires",
    219: "Ring Archer Armor",
    221: "Two-Man Saw",
    230: "Block Printing",
    316: "Redemption",
    377: "Siege Engineers",
    435: "Bloodlines",
    436: "Parthian Tactics",
    437: "Thumb Ring",
  },
  Unit: {
    5: "Hand Cannoneer",
    36: "Bombard Cannon",
    38: "Knight",
    283: "Paladin",
    359: "Halberdier",
    441: "Hussar",
    492: "Arbalester",
    548: "Siege Ram",
    588: "Siege Onager",
    567: "Champion",
  },
};
// Group alternate production buildings with the corresponding item. Preserve
// any differing base costs or training times as distinct variants.
const reference = new Map();
for (const [name, civ] of Object.entries(civs)) {
  for (const kind of ["Unit", "Building", "Tech"]) {
    for (const id of civ[kind]) {
      const row = data[kind][id];
      const label = (
        strings[row.LanguageNameId + (kind === "Tech" ? 10000 : 9000)] ?? strings[row.LanguageNameId]
      )
        ?.replace(/<br>\s*/g, " ")
        .replace(/-\s+/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (!label || /[<>]/.test(label)) throw Error("Missing label for " + kind + " " + id);
      const key = kind + "/" + label;
      const item = reference.get(key) ?? { kind, name: label, variants: [], civilizations: [] };
      const stats = {
        cost: Object.fromEntries(Object.entries(row.Cost).filter(([, n]) => n > 0)),
        time: row.TrainTime ?? row.ResearchTime,
        hp: row.HP,
        attack: row.Attack,
        range: row.Range,
        armor: row.MeleeArmor,
        pierce: row.PierceArmor,
        movement: row.Speed,
        sight: row.LineOfSight,
        capacity: row.GarrisonCapacity || undefined,
        reload: row.Attack > 0 && row.ReloadTime > 0 ? row.ReloadTime : undefined,
        minimum: row.MinRange || undefined,
        delay:
          row.Attack > 0 && row.AttackDelaySeconds > 0 ? Number(row.AttackDelaySeconds.toFixed(3)) : undefined,
        accuracy: row.Range > 0 && row.AccuracyPercent > 0 ? row.AccuracyPercent : undefined,
      };
      if (!item.variants.some((v) => JSON.stringify(v) === JSON.stringify(stats))) item.variants.push(stats);
      if (!item.civilizations.includes(name)) item.civilizations.push(name);
      reference.set(key, item);
    }
  }
}
const items = [...reference.values()].sort((a, b) => a.name.localeCompare(b.name, "en"));
if (items.length < 450) throw Error("Incomplete reference");
const rows = Object.entries(civs).map(([name, civ]) => {
  const clean = strings[civ.help_string_id].replaceAll(/<[^>]*>/g, "").trim();
  const focus = clean
    .split("\n")[0]
    .replace(/ civilization$/i, "")
    .trim();
  const units = clean
    .split(/Unique Units?:/)[1]
    ?.trim()
    .split("\n")[0]
    .replaceAll(/\s*\([^)]+\)/g, "")
    .split(/,\s*/);
  const techs = [...(clean.split("Unique Techs:")[1] ?? "").matchAll(/• ([^(\n]+) \(/g)].map((m) =>
    m[1].trim(),
  );
  if (!units?.length || techs.length !== 2 || !focus || /[<>]/.test(name + units + techs))
    throw Error("Review civilization " + name);
  for (const [kind, labels] of [
    ["Unit", units],
    ["Tech", techs],
  ]) {
    for (const title of labels) {
      const label = title === "Ratha" ? "Ratha (Ranged)" : title;
      if (!reference.get(kind + "/" + label)?.civilizations.includes(name))
        throw Error("Missing " + name + " " + label);
    }
  }
  const available = Object.entries(checks).flatMap(([kind, items]) =>
    Object.values(items).filter((label) => reference.get(kind + "/" + label)?.civilizations.includes(name)),
  );
  return { name, focus, units, techs, available };
});
if (rows.length < 56) throw Error("Incomplete tech tree");
const output = { revision, patch: "188329", checks: Object.values(checks).flatMap(Object.values), rows };
writeFileSync("src/content/aoe2/civilizations.json", JSON.stringify(output, null, 2) + "\n");
writeFileSync(
  "src/content/aoe2/tech-tree.json",
  "[\n" + items.map((item) => "  " + JSON.stringify(item)).join(",\n") + "\n]\n",
);
console.log(rows.length, "civilizations,", items.length, "units, buildings and technologies");
