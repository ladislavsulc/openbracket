import { expect, test } from "vitest";
import tree from "@/content/aoe2/tech-tree.json";
import { displayStat, production, resources, techSlug } from "./tech";

const get = (name: string) => tree.find((t) => t.name === name)!;

test("costs scale per queue without multiplying individual statistics or one-off upgrades", () => {
  const knights = production(get("Knight"), "1", "20");
  expect(knights).toMatchObject({ total: 2700, totalTime: 600, count: 20, values: { hp: 100, attack: 10 } });
  expect(knights.cost("Wood")).toBe(0);
  expect(knights.cost("Gold")).toBe(1500);
  expect(production(get("Yeomen"), "2", "100")).toMatchObject({ count: 1, total: 1200, totalTime: 60 });
  expect(production(get("Town Center"), "2", "4").totalTime).toBe(600);
  expect(production(get("Elite Kipchak"), "2", "3").total).toBeUndefined();
  expect(displayStat(0.35, " s")).toBe("0.35 s");
  expect(displayStat(0, "")).toBe("0");
  expect(displayStat(undefined, "")).toBeNull();
});

test("every comparison has valid resources, timing, quantities and defaults", () => {
  const slugs = new Set(tree.map((t) => techSlug(t.kind, t.name)));
  for (const slug of [
    "unit-knight",
    "unit-crossbowman",
    "tech-thumb-ring",
    "tech-bracer",
    "building-watch-tower",
    "building-castle",
  ])
    expect(slugs.has(slug)).toBe(true);
  for (const item of tree) {
    expect(production(item, "__proto__", "-8").count).toBe(1);
    expect(production(item, "1", "999").count).toBe(item.kind === "Tech" ? 1 : 500);
    for (const [i, values] of item.variants.entries()) {
      const row = production(item, String(i + 1), "3");
      expect(row.values).toBe(values);
      if (row.total !== undefined)
        expect(resources.reduce((s, r) => s + (row.cost(r) ?? 0), 0)).toEqual(row.total);
      expect(row.totalTime).toBeGreaterThanOrEqual(0);
    }
  }
});
