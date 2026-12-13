import { describe, expect, it } from "vitest";
import { playerHistory } from "@/db/player-record";
import { localIndex } from "../aoe2/local";
import { directoryData } from "../player-directory";
import { enrichTournamentEntrants } from "../tournament-enrichment";
import { asEntrant } from "../registration";
import { tournamentInputSchema, type PlayerRecord, type TournamentRecord } from "../types";
import { emptySetup, quickDraft } from "./quick-start";

const createdAt = "2026-10-12T14:00:00Z";
const player: PlayerRecord = {
  slug: "hera",
  name: "Hera",
  game: "aoe2",
  team: "Vitality",
  country: "CA",
  countryName: "Canada",
  region: "North America",
  avatarUrl: "/players/hera.jpg",
  bio: "Canadian player",
  achievements: [],
  links: {},
  createdAt,
  updatedAt: createdAt,
};
function event(): TournamentRecord {
  const { draft } = quickDraft(
    {
      ...emptySetup,
      name: "Valley Cup",
      host: "Rivers",
      day: "2026-09-10",
      entries: "roster",
      roster: "Hera\nTheViper",
    },
    Date.parse(createdAt),
  );
  const game = draft.bracket[0].matches[0];
  game.status = "completed";
  game.entrantA.score = 3;
  game.entrantB.score = 1;
  game.entrantA.winner = true;
  return {
    ...tournamentInputSchema.parse(draft),
    id: "local",
    computedTier: "A",
    tierScore: 0,
    createdAt,
    updatedAt: createdAt,
  };
}

describe("event-only identities", () => {
  it("keeps a handle match on the tournament page and out of career records", () => {
    const t = event();
    expect(t.participants.every((p) => p.eventOnly)).toBe(true);
    const index = localIndex([t]);
    expect(index.events[0].entrants).toEqual([]);
    expect(index.matches).toEqual([]);
    expect(index.other).toHaveLength(1);
    expect(index.other?.[0].left).toEqual({
      id: undefined,
      name: "Hera",
      href: index.events[0].href + "#participants",
    });
    const enriched = enrichTournamentEntrants(t, [player]);
    expect(enriched.participants[0].team).toBeUndefined();
    expect(enriched.participants[0].country).toBeUndefined();
    expect(enriched.participants[0].avatarUrl).toBeUndefined();
    expect(enriched.bracket[0].matches[0].entrantA.country).toBeUndefined();
    expect(playerHistory(player, [t])).toEqual([]);
    expect(directoryData([player], [t]).players[0].tournamentCount).toBe(0);
  });

  it("honors a deliberate link and leaves the other side separate", () => {
    const t = event();
    t.participants[0].profileUrl = "/games/aoe2/players/28";
    expect(tournamentInputSchema.safeParse(t).success).toBe(false);
    delete t.participants[0].eventOnly;
    const index = localIndex([t]);
    expect(index.events[0].entrants).toEqual([28]);
    expect(index.matches).toHaveLength(0);
    expect(index.other?.[0].left.id).toBe(28);
    expect(index.other?.[0].right.id).toBeUndefined();
    expect(playerHistory(player, [t])).toHaveLength(1);
    expect(directoryData([player], [t]).players[0].tournamentCount).toBe(1);
  });

  it("keeps individual and team signups separate, including ranked teammates", () => {
    const solo = asEntrant({ game: "aoe2", players: [{ name: "Hera" }] }, "solo");
    expect(solo.eventOnly).toBe(true);
    const team = asEntrant(
      { game: "aoe2", team: "Night", players: [{ name: "Hera" }, { name: "Yo", profile: 123 }] },
      "team",
    );
    expect(team.members?.[0].eventOnly).toBe(true);
    expect(team.members?.[1].eventOnly).toBeUndefined();
    expect(team.members?.[1].profileUrl).toContain("profile=123");
    const t = { ...event(), teamSize: 2, participants: [team], bracket: [] };
    expect(localIndex([t]).events[0].entrants).toEqual([]);
    expect(playerHistory(player, [t])).toEqual([]);
  });
});
