import type { GameSlug, Participant, TournamentInput } from "./types";
import { playerKey, rankedId } from "./aoe2/identity";
import { isTeam, lineupProblem } from "./lineups";

export const entryHeader = "X-OpenBracket-Entry-Key";
export const signupPath = (slug: string) => "/api/v1/tournaments/" + slug + "/registrations";
export type EntryStatus = "pending" | "withdrawn" | "accepted" | "declined";
export type Applicant = { name: string; country?: string; profile?: number };
export type Application = { game: GameSlug; team?: string; players: Applicant[] };
export type Entry = { id: string; createdAt: string; application: Application };
export type EntryList = { stamp: string; items: Entry[]; pending: number };
export type EntryReceipt = { id: string; status: EntryStatus; createdAt: string; decidedAt?: string | null };
type Event = Pick<
  TournamentInput,
  "registration" | "participantCount" | "participants" | "teamSize" | "status" | "game" | "endDate"
>;

export function registrationDeadline(t: Event) {
  return t.registration &&
    t.status !== "cancelled" &&
    t.status !== "completed" &&
    t.participants.length < t.participantCount
    ? t.registration.deadline
    : undefined;
}

export function registrationState(event: Event, now: number) {
  const signup = event.registration;
  if (!signup) return "off";
  if (
    event.status === "cancelled" ||
    event.status === "completed" ||
    !(Date.parse(signup.deadline) > now) ||
    event.endDate < new Date(now).toISOString().slice(0, 10)
  )
    return "closed";
  return event.participants.length >= event.participantCount ? "full" : "open";
}

function profile({ name, country, profile }: Applicant, team: boolean, game: GameSlug) {
  return {
    ...(game === "aoe2" && !profile && { eventOnly: true as const }),
    name,
    country,
    profileUrl: profile
      ? "/games/aoe2/ladder?mode=" + (team ? "rm_team" : "rm_1v1") + "&profile=" + profile
      : undefined,
  };
}

export function asEntrant(application: Application, id: string): Participant {
  const { team, players } = application;
  return team
    ? {
        id,
        name: team,
        confirmed: true,
        members: players.map((p, i) => ({
          ...profile(p, true, application.game),
          role: i ? "player" : "captain",
        })),
      }
    : { id, ...profile(players[0], false, application.game), confirmed: true };
}

// Re-check each application against the latest event. A new teammate, a
// smaller field or a changed game can invalidate a previously valid entry.
export function registrationConflict(event: Event, entries: Application[]) {
  if (event.status === "completed" || event.status === "cancelled") return "This tournament is closed.";
  if (event.participants.length + entries.length > event.participantCount)
    return "There aren’t enough places left in the field.";
  const names = new Set(event.participants.map((p) => playerKey(p.name, event.game)));
  const ids = new Set(event.participants.map((p) => rankedId(p.profileUrl)).filter(Boolean));
  const applicants: Participant[] = [];
  for (const application of entries) {
    if (
      application.game !== event.game ||
      !!application.team !== isTeam(event) ||
      application.players.length !== (event.teamSize ?? 1)
    )
      return "Check the game and number of players per side.";
    if (event.game !== "aoe2" && application.players.some((p) => p.profile))
      return "DE profile IDs are only for Age of Empires II.";
    const entrant = asEntrant(application, "pending");
    const name = playerKey(entrant.name, event.game);
    const id = rankedId(entrant.profileUrl);
    if (names.has(name) || (id && ids.has(id))) return "That entrant or profile is already on the roster.";
    names.add(name);
    if (id) ids.add(id);
    applicants.push(entrant);
  }
  return lineupProblem({ ...event, participants: [...event.participants, ...applicants] });
}
