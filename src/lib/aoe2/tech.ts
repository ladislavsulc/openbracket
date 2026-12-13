import { slugifyName } from "./identity";

export type TechItem = { kind: string; name: string; variants: TechValues[]; civilizations: string[] };
export type TechValues = {
  cost: Partial<Record<"Food" | "Wood" | "Gold" | "Stone", number>>;
  time?: number;
  hp?: number;
  attack?: number;
  range?: number;
  armor?: number;
  pierce?: number;
  movement?: number;
  sight?: number;
  capacity?: number;
  reload?: number;
  minimum?: number;
  delay?: number;
  accuracy?: number;
};
export const techSlug = (kind: string, label: string) =>
  slugifyName(kind + "-" + (label === "Ratha" ? "Ratha (Ranged)" : label));
export const compareTech = "/games/aoe2/tech-tree/compare";
export const techPath = (kind: string, name: string) => "/games/aoe2/tech-tree/" + techSlug(kind, name);
export const kindLabel = (kind: string) => (kind === "Tech" ? "Technology" : kind);
export const costText = (values: TechValues) =>
  Object.entries(values.cost)
    .map(([resource, amount]) => amount + " " + resource.toLowerCase())
    .join(" · ");

export const techStats = [
  ["hp", "Hit points", ""],
  ["attack", "Attack", ""],
  ["range", "Range", ""],
  ["armor", "Melee armor", ""],
  ["pierce", "Pierce armor", ""],
  ["movement", "Speed", ""],
  ["sight", "Line of sight", ""],
  ["capacity", "Garrison capacity", ""],
  ["minimum", "Minimum range", ""],
  ["accuracy", "Accuracy", "%"],
  ["reload", "Reload time", " s"],
  ["delay", "Attack delay", " s"],
] as const;
export const displayStat = (value: number | undefined, unit: string) =>
  value == null ? null : value.toLocaleString("en-US", { maximumFractionDigits: 3 }) + unit;

export const resources = ["Food", "Wood", "Gold", "Stone"] as const;

export function production(item: TechItem, variant: string, quantity: string) {
  const values = item.variants[Number(variant) - 1] ?? item.variants[0];
  const count =
    item.kind !== "Tech" && /^\d{1,3}$/.test(quantity) ? Math.max(1, Math.min(500, Number(quantity))) : 1;
  const hasCost = Object.keys(values.cost).length > 0;
  return {
    item,
    values,
    variant: String(item.variants.indexOf(values) + 1),
    count,
    total: hasCost ? Object.values(values.cost).reduce((sum, n) => sum + n, 0) * count : undefined,
    cost: (resource: (typeof resources)[number]) =>
      hasCost ? (values.cost[resource] ?? 0) * count : undefined,
    totalTime: values.time == null ? undefined : values.time * count,
  };
}
