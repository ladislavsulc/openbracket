import { distinctStage } from "../../src/lib/aoe2/score-policy.mjs";

// A tournament can include qualifiers or postponed matches. Only quarantine
// dates far outside the listed window. The original values must survive an
// offline rebuild, even if the cached source HTML has already been removed.
const quarter = 90 * 86_400_000;
const unparsedRound = /(?:^|\s*\|\s*)![a-z0-9!]+$/i;

export function verifySeriesFields(sheet, start, end) {
  const prior = new Map((sheet.heldFields ?? []).map((item) => [item.row, item]));
  const heldFields = [];
  const earliest = Date.parse(start) - quarter;
  const latest = Date.parse(end) + quarter;
  for (const [i, row] of sheet.rows.entries()) {
    const saved = prior.get(i);
    const date = saved?.date ?? row[0];
    const stage = saved?.stage ?? row[1];
    let held = { row: i };
    row[0] = date;
    row[1] = distinctStage(stage);
    if (date && (Date.parse(date) < earliest || Date.parse(date) > latest)) {
      held.date = date;
      row[0] = null;
    }
    if (stage && unparsedRound.test(stage)) {
      held.stage = stage;
      row[1] = stage.replace(unparsedRound, "").trim() || null;
    }
    if (held.date || held.stage) heldFields.push(held);
  }
  if (heldFields.length) sheet.heldFields = heldFields;
  else delete sheet.heldFields;
}
// Keep the source ID for audits. Hide a checked empty record only while its
// identity and dates still agree and it still has no entrants or matches.
const emptyRecords = new Map([
  [774, ["T90 Titans League 4: Platinum League", "2024-12-10", "2024-12-10", 780]],
  [11, ["NAC 2 LAN", "2018-02-09", "2018-02-18", 58]],
  [511, ["Reuse", "2022-12-14", "2023-01-24"]],
]);
export function inspectEmptyRecord(event, sheet) {
  if (!sheet || sheet.rows.length || event.roster.length || event.series !== 0 || sheet.podium.some(Boolean))
    return event;
  const entry = emptyRecords.get(event.id);
  if (entry && entry[0] === event.name && entry[1] === event.start && entry[2] === event.end)
    return { ...event, emptyRecord: { target: entry[3], checked: "2026-12-13" } };
  if (
    event.id === 735 &&
    event.name === "Rusaoc Cup 139: Hideout" &&
    event.start === "2024-08-11" &&
    event.end === event.start &&
    event.prize === 113
  ) {
    // A published payout table establishes four placements, not a full
    // bracket or field size. Do not assign map scores or rating changes.
    const podium = [1259, 1317, 245, 606];
    return {
      ...event,
      placement: "standings",
      podium,
      roster: [...podium].sort((a, b) => a - b),
      evidence: {
        checked: "2026-12-13",
        source: "Esports Earnings",
        day: event.start,
        url: "https://www.esportsearnings.com/tournaments/69513-rusaoc-cup-139",
        note: "The prize listing identifies four finishers. The Elo table has no results. Other participants and individual scores are unknown.",
      },
    };
  }
  return event;
}
