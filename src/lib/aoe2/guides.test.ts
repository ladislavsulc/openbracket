import { expect, test } from "vitest";
import { guideBuild, guides, uniqueResearch } from "./guides";
import { civs, patch } from "./catalog";
import tree from "@/content/aoe2/tech-tree.json";

test("the civilization bonuses cover the exact tech tree release and every unique technology", () => {
  expect(guideBuild).toBe(patch);
  expect(Object.keys(guides).sort()).toEqual(civs.map((c) => c.name).sort());
  expect(uniqueResearch.size).toBe(civs.length * 2);
  for (const civ of civs) {
    const guide = guides[civ.name];
    expect(guide.bonuses.length).toBeGreaterThan(1);
    expect(guide.team.trim()).toBeTruthy();
    expect(Object.keys(guide.research).sort()).toEqual([...civ.techs].sort());
    for (const name of civ.techs) {
      expect(uniqueResearch.get(name)).toEqual({ civilization: civ.name, effect: guide.research[name] });
      expect(guide.research[name].length).toBeGreaterThan(12);
      expect(tree.find((t) => t.kind === "Tech" && t.name === name)?.civilizations).toContain(civ.name);
    }
  }
});
