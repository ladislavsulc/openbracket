import { playerKey, rankedId } from "./aoe2/identity";
import type { Participant, TeamMember, TournamentInput } from "./types";

export const maxLineup = 16;
export type Field = Pick<TournamentInput, "game" | "teamSize" | "participants">;

export const isTeam = (event: Pick<Field, "teamSize">) => (event.teamSize ?? 1) > 1;
export const versus = (size: number) => size + "v" + size;
export const starters = (members: readonly TeamMember[]) =>
  members.filter((p) => p.role !== "substitute").length;
export function individuals(event: Field): Participant[] {
  return isTeam(event)
    ? event.participants.flatMap((team) =>
        (team.members ?? []).map((p, i) => ({
          ...p,
          id: team.id + ":" + i,
          team: team.name,
          region: team.region,
          confirmed: team.confirmed,
        })),
      )
    : event.participants;
}

export function asMember(
  person: Pick<Participant, "name" | "profileUrl" | "country" | "eventOnly">,
  members: TeamMember[],
  size: number,
): TeamMember {
  return {
    ...(person.eventOnly && { eventOnly: true }),
    name: person.name.trim(),
    country: person.country || undefined,
    profileUrl: person.profileUrl || undefined,
    role: starters(members) < size ? "player" : "substitute",
  };
}

// A roster can be incomplete while registration is open. An identity can
// represent only one team in an event, even with a new alias or ladder mode.
export function lineupProblem({ game, teamSize = 1, participants }: Field): string | undefined {
  const identities = new Map<string, string>();
  for (const team of participants) {
    const members = team.members ?? [];
    const label = team.name.trim() || "This team";
    if (team.eventOnly && team.profileUrl)
      return "Unlink the public profile before keeping a name exclusive to this event.";
    if (teamSize === 1 && members.length) return "Choose a team size before adding a lineup.";
    if (teamSize === 1) continue;
    if (rankedId(team.profileUrl) || team.profileUrl?.startsWith("/games/aoe2/players/"))
      return label + " is linked to a player. Add that player to the lineup instead.";
    if (members.length > maxLineup)
      return label + " exceeds the limit of " + maxLineup + " players including substitutes.";
    if (starters(members) > teamSize)
      return label + " has too many starters for " + versus(teamSize) + ". Mark extras as substitutes.";
    if (members.filter((m) => m.role === "captain").length > 1) return label + " has more than one captain.";
    for (const member of members) {
      if (member.eventOnly && member.profileUrl)
        return "An event-only player cannot have a public profile link.";
      const clean = playerKey(member.name, game);
      if (!clean) return "Enter a name for each member of " + label + ".";
      const keys = ["player:" + clean];
      const id = rankedId(member.profileUrl);
      if (id) keys.push("de:" + id);
      else if (member.profileUrl) keys.push("profile:" + member.profileUrl);
      for (const k of keys) {
        const previous = identities.get(k);
        if (previous) return member.name + " is already listed on " + previous + ".";
        identities.set(k, label);
      }
    }
  }
}

export function ordinal(place: number) {
  const ending = place % 100;
  const suffix = ending >= 11 && ending <= 13 ? "th" : (["th", "st", "nd", "rd"][place % 10] ?? "th");
  return place + suffix;
}
