import { replaceAccessRequest } from "../studio/access-request";
import { createPassRequest, revokePassRequest, scoreRequest } from "../studio/score-request";
import { z } from "zod";
import {
  bracketEntrantSchema,
  bracketMatchSchema,
  bracketRoundSchema,
  externalLinksSchema,
  mapPoolItemSchema,
  participantSchema,
  playerInputSchema,
  playerLinksSchema,
  prizeRowSchema,
  registrationSchema,
  matchRulesSchema,
  scheduleSlotSchema,
  seriesGameSchema,
  teamMemberSchema,
  tournamentInputSchema,
} from "../types";
import { correctionDecision, correctionSchema } from "../corrections";
import { pageNoteSchema, pageProposalSchema } from "../page-note";
import { proposalSchema } from "../profile-contribution";
import { applicationSchema, entrySchema, registrationDecision } from "../registration-request";
import { createBodySchema, patchBodySchema, suggestionDecision, suggestionSchema } from "../studio/patch";

// Run in the release tooling and tests only. OpenNext serves the serialized
// result without compiling a Zod registry on every cold request.
export function requestSchemas() {
  const sources = {
    TeamMember: teamMemberSchema,
    Participant: participantSchema,
    SeriesGame: seriesGameSchema,
    Entrant: bracketEntrantSchema,
    BracketMatch: bracketMatchSchema,
    BracketRound: bracketRoundSchema,
    ScheduleSlot: scheduleSlotSchema,
    MapPoolItem: mapPoolItemSchema,
    PrizeDistributionRow: prizeRowSchema,
    ExternalLinks: externalLinksSchema,
    Registration: registrationSchema,
    MatchRules: matchRulesSchema,
    TournamentInput: tournamentInputSchema,
    TournamentCreateRequest: createBodySchema,
    TournamentPatchRequest: patchBodySchema,
    PlayerLinks: playerLinksSchema,
    PlayerInput: playerInputSchema,
    ProfileProposal: proposalSchema,
    PageNote: pageNoteSchema,
    PageProposal: pageProposalSchema,
    Correction: correctionSchema,
    CorrectionDecision: correctionDecision,
    Application: applicationSchema,
    RegistrationRequest: entrySchema,
    RegistrationDecision: registrationDecision,
    EditAccessRequest: replaceAccessRequest,
    ScorekeeperRequest: createPassRequest,
    ScorekeeperRevoke: revokePassRequest,
    ScoreRequest: scoreRequest,
    TournamentSuggestion: suggestionSchema,
    SuggestionDecision: suggestionDecision,
  };
  const registry = z.registry<{ id: string }>();
  for (const [id, schema] of Object.entries(sources)) registry.add(schema, { id });
  const result = z.toJSONSchema(registry, {
    target: "draft-2020-12",
    io: "input",
    uri: (name) => "#/components/schemas/" + name,
  });
  const descriptions: Record<string, string> = {
    TournamentInput:
      "Use calendar dates. The end must be on or after the start. Logos accept safe inline SVG shapes only. Only reviewers can verify an organizer.",
    TournamentCreateRequest:
      "Use a new private edit key with this request. The actor is recorded in the public revision log.",
    TournamentPatchRequest:
      "Send changed fields only. Arrays replace whole arrays. Omission preserves a value. Null clears a nullable property. Page slugs are permanent.",
    Entrant: "The optional from object links this slot to an earlier match winner or loser.",
    BracketMatch:
      "Scheduled broadcasts need a UTC scheduledAt timestamp and broadcastMinutes. Use playedOn for results known only to the day. The game log must agree with the score.",
    TeamMember: "Use an internal AoE2 tournament profile or ladder link. Substitutes do not count as starters.",
    Registration:
      "Open or mixed fields only. Deadline is UTC and must fall on or before the last tournament day. External forms require HTTPS.",
    EditAccessRequest:
      "Use the current event stamp and explicitly revoke outstanding scorekeeper keys. Supply the new key in the X-OpenBracket-New-Edit-Key header.",
    PageNote: "Plain text and one to four public HTTPS sources. Use spoilers=true for results.",
    PageProposal:
      "Use the canonical path and latest version. Supply a null note and private HTTPS evidence to propose a removal. The reason is private.",
    Correction: "Cite a public HTTPS source without credentials.",
    ProfileProposal:
      "Include a public HTTPS source. Use the existing updatedAt as stamp or null for a new page. DE and tournament IDs are independent.",
    Application:
      "Provide one public handle per starter. Omit contact details. A profile identifies an AoE2 DE account.",
    TournamentSuggestion:
      "Send the current updatedAt as stamp, evidence as a public HTTPS URL and at least one changed field.",
  };
  return Object.fromEntries(
    Object.entries(result.schemas).map(([name, value]) => {
      const { $schema: _schema, $id: _id, ...body } = value;
      return [name, descriptions[name] ? { ...body, description: descriptions[name] } : body];
    }),
  );
}
