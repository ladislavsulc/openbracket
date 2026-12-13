import teamEvents from "../../src/content/aoe2/team-events.json" with { type: "json" };
import { confirmed } from "./confirmed.mjs";

// Only the individual portion is rated. Its winners cannot receive a team title.
const teamEventsById = new Set(teamEvents.flatMap((event) => (event.archive ? [event.archive] : [])));

// A stage label such as "LB Final", "Group A | Final" or "Semifinal" is
// insufficient evidence for the winner of the entire competition.
const final =
  /^(?:(?:Playoffs|Final Stage|Grand Finals|Double-elimination Stage|Top (?:8|16|32|64|128)) \| )?(?:grand )?final(?:s|e)?$/i;

export function placements(sheet, end) {
  // Saiyanhood also has 2v2 play, but no verified team table here yet.
  // https://www.youtube.com/watch?v=PTkXviHJHW8
  if (sheet.id === 102 || teamEventsById.has(sheet.id)) return { podium: [], placement: "team" };
  const proof = confirmed.get(sheet.id);
  const reported = sheet.reported ?? sheet.podium;
  const [first, second] = reported;
  const uncertain = { podium: [], placement: "conflict" };
  const standings = first ? { podium: reported, placement: "published" } : { podium: [], placement: null };
  if (first && first === second) return uncertain;
  const finals = sheet.rows.filter((row) => final.test(row[1]));
  if (finals.length !== 1) return proof ? uncertain : standings;
  const [day, , , a, b, scoreA, scoreB, winner, , , , , decision] = finals[0];
  if (!winner) return proof ? uncertain : standings;
  const other = winner === a ? b : a;
  if (proof) {
    // The result table may represent a handicap final with the actual games
    // played, while an organizer also counts a starting advantage.
    // A verified event end is only a cutoff for accepting an undated
    // championship. Never write that day back as the date of the match.
    const datedGroupsOnly = sheet.rows.every(
      (row) => !row[0] || (proof.groupDay && row[1] === "Group Stage" && row[0] === proof.groupDay),
    );
    const effectiveDay = day ?? (proof.allowUndated && datedGroupsOnly ? proof.day : null);
    const scores = winner === a ? [scoreA, scoreB] : [scoreB, scoreA];
    if (
      effectiveDay !== proof.day ||
      proof.score?.some((n, i) => n !== scores[i]) ||
      winner !== proof.winner ||
      other !== proof.runner ||
      effectiveDay > sheet.checked.slice(0, 10) ||
      sheet.rows.some((row) => row[0] > effectiveDay) ||
      decision === "other" ||
      (winner === a ? scoreA <= scoreB : scoreB <= scoreA)
    )
      return uncertain;
    const { source, url, checked } = proof;
    return {
      podium: [winner, other],
      placement: "reviewed",
      evidence: {
        source,
        url,
        checked,
        day: effectiveDay,
        ...(proof.end && { end: proof.end }),
        ...(proof.note && { note: proof.note }),
      },
    };
  }
  if ((first && first !== winner) || (second && second !== other)) return uncertain;
  if (first) return standings;
  // Only surface a sole, settled championship series once the event has
  // closed. Keep its provenance distinct from explicitly published placings.
  if (
    !day ||
    end > sheet.checked.slice(0, 10) ||
    sheet.rows.some((row) => row[0] > day) ||
    decision === "other" ||
    (!decision && (winner === a ? scoreA <= scoreB : scoreB <= scoreA))
  )
    return { podium: [], placement: null };
  return { podium: [winner, other], placement: "final" };
}
