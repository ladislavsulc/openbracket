import type { TournamentInput } from "../types";
import { same, type Field } from "./changes";

type Detail = { title: string; value: unknown };
type Change = { title: string; before: unknown; after: unknown };

const labels: Record<string, string> = {
  id: "ID",
  entrantA: "Side A",
  entrantB: "Side B",
  civsA: "Civilizations A",
  civsB: "Civilizations B",
  profileUrl: "Profile",
  avatarUrl: "Photo",
  bestOf: "Best of",
  logoUrl: "Logo",
  aoeEloUrl: "AoE Tournament Elo",
  amountUsd: "USD",
  vod: "Watch",
  winner: "Winner",
  roundId: "Round ID",
  nextMatchId: "Next match",
};
export function readable(key: string) {
  return (
    labels[key] ?? key.replace(/[A-Z]/g, (l) => " " + l.toLowerCase()).replace(/^./, (l) => l.toUpperCase())
  );
}

export function valueText(value: unknown, indent = ""): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === undefined) return "Not set";
  if (value === null || value === "") return "Empty";
  if (Array.isArray(value)) {
    if (!value.length) return "None";
    if (value.every((v) => typeof v === "string")) return value.join(", ");
    return value.map((v, i) => indent + (i + 1) + ".\n" + valueText(v, indent + "  ")).join("\n");
  }
  if (typeof value === "object") {
    const rows = Object.entries(value).filter(([, v]) => v !== undefined);
    return (
      rows
        .map(([k, v]) => {
          const nested =
            !!v && typeof v === "object" && (!Array.isArray(v) || v.some((i) => typeof i !== "string"));
          return indent + readable(k) + (nested ? "\n" : " · ") + valueText(v, indent + "  ");
        })
        .join("\n") || "None"
    );
  }
  return String(value);
}

function entries(data: TournamentInput, field: Field) {
  const values = new Map<string, Detail>();
  const add = (id: string, title: string, value: unknown) => {
    // Preserve duplicate legacy identifiers when preparing a comparison.
    let key = id;
    for (let n = 2; values.has(key); n++) key = id + "/" + n;
    values.set(key, { title, value });
  };
  if (field === "bracket") {
    data.bracket.forEach(({ matches, ...round }, index) => {
      add("round:" + round.id, round.title, { position: index + 1, ...round });
      matches.forEach((match, i) =>
        add("match:" + match.id, round.title + " · " + match.id, { position: i + 1, ...match }),
      );
    });
  } else if (field === "links") {
    for (const [k, v] of Object.entries(data.links)) if (v !== undefined) add(k, readable(k), v);
  } else if (field === "participants") {
    data.participants.forEach((p, i) => add(p.id, p.name, { position: i + 1, ...p }));
  } else if (field === "schedule") {
    data.schedule.forEach((slot, i) => add(slot.id, slot.title, { position: i + 1, ...slot }));
  } else if (field === "mapPool") {
    data.mapPool.forEach((item, i) => add(String(i), item.name, item));
  } else if (field === "prizeDistribution") {
    data.prizeDistribution.forEach((row, i) => add(String(i), row.placement, row));
  } else if (Array.isArray(data[field])) {
    data[field].forEach((value, i) => add(String(i), "Item " + (i + 1), value));
  } else add(String(field), "", data[field]);
  return values;
}

// List just the rows that changed. Preserve structural edits like a renamed
// round, reordered seeds, changed advancement links or an updated stream URL.
export function compareRows(field: Field, base: TournamentInput, draft: TournamentInput): Change[] {
  const left = entries(base, field),
    right = entries(draft, field);
  const changes: Change[] = [];
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    const a = left.get(key),
      b = right.get(key);
    if (same(a?.value, b?.value)) continue;
    let before = a?.value,
      after = b?.value;
    let title = b?.title ?? a?.title ?? "";
    if (!a) title = "Added · " + title;
    if (!b) title = "Removed · " + title;
    if (before && after && typeof before === "object" && typeof after === "object") {
      const l = before as Record<string, unknown>,
        r = after as Record<string, unknown>;
      const fields = [...new Set([...Object.keys(l), ...Object.keys(r)])].filter((k) => !same(l[k], r[k]));
      before = Object.fromEntries(fields.map((k) => [k, l[k]]));
      after = Object.fromEntries(fields.map((k) => [k, r[k]]));
    }
    changes.push({ title, before, after });
  }
  return changes.length ? changes : [{ title: "", before: base[field], after: draft[field] }];
}
