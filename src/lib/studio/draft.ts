import { z } from "zod";
import { isTeam, starters } from "../lineups";
import type { Listing } from "@/lib/aoe2/listings";
import { EO } from "@/lib/aoe2/calendar";
import type { Competition, Competitor } from "@/lib/aoe2/catalog";
import { archiveProfile, identities, playerKey, rankedId, slugifyName } from "@/lib/aoe2/identity";
import { safeMediaUrl } from "@/lib/svg";
import {
  tournamentInputSchema,
  type TournamentInput,
  type TournamentRecord,
  type Participant,
  type GameSlug,
} from "../types";
import { hasBroadcast, matchTimingProblem } from "../broadcast";
import { scoreProblem } from "./bracket";
import type { Field } from "./changes";

export const steps = ["Basics", "Format & prizes", "Participants", "Schedule", "Bracket", "Publish"] as const;
export type Step = 0 | 1 | 2 | 3 | 4 | 5;
export type Problem = { step: Step; field: Field; text: string; optional?: boolean };
export type Update = (patch: Partial<TournamentInput>, group?: string) => void;

export const fieldLabels: Partial<Record<Field, string>> = {
  slug: "Page address",
  name: "Tournament name",
  startDate: "Start date",
  endDate: "End date",
  organizerSlug: "Organizer address",
  organizers: "Organizers",
  isLan: "LAN event",
  logoSvg: "SVG logo",
  logoUrl: "Logo URL",
  prizePoolUsd: "Prize pool",
  topRankedCount: "Top-ranked entrants",
  participantCount: "Field size",
  teamSize: "Players per side",
  crowdfundingGoalUsd: "Funding goal",
  prizeDistribution: "Prize distribution",
  mapPool: "Map pool",
  matchRules: "Lobby & draft rules",
  qualificationModel: "Qualification",
  links: "Links",
  summary: "Summary",
  bracket: "Bracket & scores",
};

export function labelFor(field: Field) {
  return fieldLabels[field] ?? field.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}

export function fieldStep(field: Field): Step {
  if (field === "participants") return 2;
  if (field === "schedule") return 3;
  if (field === "bracket") return 4;
  if (
    [
      "format",
      "teamSize",
      "registration",
      "matchRules",
      "qualificationModel",
      "participantCount",
      "topRankedCount",
      "prizePoolUsd",
      "crowdfundingEnabled",
      "crowdfundingGoalUsd",
      "mapPool",
      "prizeDistribution",
      "specialRules",
    ].includes(field)
  )
    return 1;
  return 0;
}

export function blank(game: GameSlug = "aoe2"): TournamentInput {
  return {
    slug: "",
    name: "",
    game,
    summary: "",
    location: "Online",
    isLan: false,
    organizerSlug: "",
    organizers: [],
    casters: [],
    admins: [],
    startDate: "",
    endDate: "",
    status: "upcoming",
    format: "single-elimination",
    qualificationModel: "open-qualifier",
    participantCount: 16,
    topRankedCount: 0,
    prizePoolUsd: 0,
    crowdfundingEnabled: false,
    participants: [],
    bracket: [],
    schedule: [],
    mapPool: [],
    prizeDistribution: [],
    specialRules: [],
    links: {},
    verifiedOrganizer: false,
  };
}

// Editing an existing event must not turn response metadata into writable fields.
export function inputOf(record: TournamentInput | TournamentRecord): TournamentInput {
  return Object.fromEntries(
    Object.keys(tournamentInputSchema.shape).map((key) => [key, record[key as Field]]),
  ) as TournamentInput;
}

export function address(value: string) {
  return slugifyName(value).slice(0, 96).replace(/-$/, "");
}

export function forNextEdition(source: TournamentInput): TournamentInput {
  const {
    game,
    location,
    isLan,
    organizers,
    organizerSlug,
    format,
    qualificationModel,
    participantCount,
    mapPool,
    specialRules,
    accentColor,
  } = source;
  const { website, twitch, youtube, discord } = source.links;
  return {
    ...blank(game),
    location,
    isLan,
    organizers,
    organizerSlug,
    format,
    qualificationModel,
    participantCount,
    teamSize: source.teamSize,
    matchRules: source.matchRules,
    mapPool,
    specialRules,
    accentColor,
    links: { website, twitch, youtube, discord },
  };
}

export function asEntrant(p: Competitor, seed?: string): Participant {
  const identity = identities[p.id];
  return {
    id: "elo-" + p.id,
    name: p.name,
    seed,
    team: p.team ?? undefined,
    country: p.country ?? identity?.country,
    confirmed: true,
    profileUrl: p.sourceOnly ? undefined : archiveProfile(p.id),
  };
}

export function fromArchive(event: Competition, players: Competitor[], today: string): TournamentInput {
  const byId = new Map(players.map((p) => [p.id, p]));
  // A payout table cannot tell us who entered the rest of the competition.
  const participants = (event.placement === "standings" ? [] : event.roster).flatMap((id) => {
    const p = byId.get(id);
    return p ? [{ ...asEntrant(p), team: undefined, confirmed: false }] : [];
  });
  return {
    ...blank(),
    slug: address(event.name),
    name: event.name,
    startDate: event.start,
    endDate: event.end,
    // Only an organizer can mark a broadcast live. Dates alone cannot.
    status: event.end < today ? "completed" : "upcoming",
    prizePoolUsd: event.prize ?? 0,
    participants,
    participantCount: participants.length > 1 ? participants.length : 16,
    links: { aoeEloUrl: EO + event.path },
  };
}

export function fromListing(item: Listing, today: string): TournamentInput {
  const hosts = item.host?.split(", ").filter(Boolean) ?? [];
  const endDate = item.end.length === 10 ? item.end : "";
  return {
    ...blank(),
    slug: item.native ?? item.slug,
    name: item.name,
    startDate: item.start,
    endDate,
    organizers: hosts,
    organizerSlug: address(hosts[0] ?? ""),
    location: item.location ?? "",
    isLan: Boolean(item.format?.includes("LAN")),
    format: item.format?.includes("Groups")
      ? "groups-playoffs"
      : item.format?.includes("round robin")
        ? "round-robin"
        : "single-elimination",
    teamSize: (item.size ?? 1) > 1 ? item.size : undefined,
    participantCount: item.field ?? 16,
    prizePoolUsd: item.prize ?? 0,
    status: item.end < today.slice(0, item.end.length) ? "completed" : "upcoming",
    schedule: item.time
      ? [
          {
            id: "opening",
            title: item.name,
            dayLabel: item.start,
            startsAt: item.start + "T" + item.time + ":00Z",
          },
        ]
      : [],
    links: { website: item.source },
  };
}

// In-progress files may have blank dates, rows, etc. Validate their structure
// separately from publish rules. Never trust a draft to assert verification.
const loose = z.string().max(4096);
const shape = tournamentInputSchema.shape;
export const draftSchema = z.object({
  ...shape,
  name: loose,
  slug: loose,
  summary: loose,
  shortName: loose.optional(),
  location: loose,
  organizerSlug: loose,
  gameVersion: loose.optional(),
  organizers: z.array(loose).max(256),
  admins: z.array(loose).max(256),
  casters: z.array(loose).max(256),
  startDate: loose,
  endDate: loose,
  logoSvg: z.string().max(200000).optional(),
  logoUrl: loose.optional(),
  participantCount: z.number(),
  topRankedCount: z.number(),
  prizePoolUsd: z.number(),
  crowdfundingGoalUsd: z.number().optional(),
  participants: z.array(shape.participants.removeDefault().element.extend({ name: loose })).max(512),
  bracket: z.array(shape.bracket.removeDefault().element.extend({ title: loose })).max(32),
  schedule: z
    .array(shape.schedule.removeDefault().element.extend({ title: loose, dayLabel: loose, startsAt: loose }))
    .max(256),
  mapPool: z.array(shape.mapPool.removeDefault().element.extend({ name: loose })).max(64),
  prizeDistribution: z
    .array(
      shape.prizeDistribution.removeDefault().element.extend({
        placement: loose,
        players: z.number(),
        amountUsd: z.number(),
        sharePercent: z.number().optional(),
      }),
    )
    .max(64),
  specialRules: z.array(loose).max(256),
  registration: z
    .discriminatedUnion("mode", [
      z.object({ mode: z.literal("openbracket"), deadline: loose, instructions: loose.optional() }),
      z.object({ mode: z.literal("external"), deadline: loose, instructions: loose.optional(), url: loose }),
    ])
    .optional(),
  links: z.object({ ...shape.links.removeDefault().shape, aoeEloUrl: loose.optional() }),
});

export function readDraft(text: string): TournamentInput {
  if (text.length > 1500000) throw Error("Choose a draft smaller than 1.5 MB.");
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error("Choose a valid OpenBracket JSON file.");
  }
  const input = data?.tournament ?? data;
  if (!input || typeof input.name !== "string" || typeof input.game !== "string") {
    throw Error("This file needs an OpenBracket tournament or draft.");
  }
  const checked = draftSchema.safeParse({ ...blank(), ...input, verifiedOrganizer: false });
  if (!checked.success) {
    const error = checked.error.issues[0];
    throw Error("Check “" + error.path.join(".") + "” in the file. " + error.message);
  }
  return checked.data;
}

export function exportDraft(input: TournamentInput) {
  return JSON.stringify(
    {
      openbracket: { schemaVersion: 1, draft: true },
      tournament: { ...inputOf(input), verifiedOrganizer: false },
    },
    null,
    2,
  );
}

export function normalized(input: TournamentInput): TournamentInput {
  const names = (values: string[]) => values.map((v) => v.trim()).filter(Boolean);
  return {
    ...input,
    name: input.name.trim(),
    summary: input.summary.trim(),
    organizers: names(input.organizers),
    organizerSlug: input.organizerSlug || address(input.organizers[0] ?? ""),
    location: input.location.trim() || (input.isLan ? "" : "Online"),
    admins: names(input.admins),
    casters: names(input.casters),
    participants: input.participants.map((p) => ({ ...p, name: p.name.trim() })),
    registration: input.registration && {
      ...input.registration,
      instructions: input.registration.instructions?.trim() || undefined,
      ...(input.registration.mode === "external" && { url: input.registration.url.trim() }),
    },
    links: Object.fromEntries(
      Object.entries(input.links)
        .filter(([, value]) => value?.trim())
        .map(([k, v]) => [k, v?.trim()]),
    ),
    shortName: input.shortName?.trim() || undefined,
    gameVersion: input.gameVersion?.trim() || undefined,
    logoSvg: input.logoSvg?.trim() || undefined,
    logoUrl: input.logoUrl?.trim() || undefined,
    accentColor: input.accentColor?.trim() || undefined,
    specialRules: names(input.specialRules),
  };
}

export function totalPrize(draft: TournamentInput) {
  return draft.prizeDistribution.reduce((total, row) => total + row.amountUsd * row.players, 0);
}

const messages: Partial<Record<Field, string>> = {
  name: "Give your tournament a name of at least two characters.",
  slug: "Use 2–96 lowercase letters, numbers and single hyphens for the page address.",
  summary: "Write a summary of 10 to 1,000 characters.",
  startDate: "Choose a start date.",
  endDate: "Choose an end date on or after the start date.",
  organizers: "List at least one organizer.",
  organizerSlug: "Set a short organizer address in more options.",
  participantCount: "Choose a field of 2 to 512 entrants.",
  logoSvg: "Use a plain SVG without scripts or external assets.",
};
const linkOk = (value: string) => {
  try {
    const u = new URL(value);
    return ["http:", "https:"].includes(u.protocol) && !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
};

export function check(input: TournamentInput) {
  const draft = normalized(input);
  const errors: Problem[] = [];
  function add(field: Field, text: string, optional = false) {
    errors.push({ step: fieldStep(field), field, text, optional });
  }
  const result = tournamentInputSchema.safeParse(draft);
  const seen = new Set<string>();
  if (!result.success)
    for (const issue of result.error.issues) {
      const key = issue.path[0] as Field;
      if (seen.has(key)) continue;
      seen.add(key);
      if (key === "organizerSlug" && !draft.organizers.length) continue;
      if (key === "slug" && !draft.name) continue;
      const row = typeof issue.path[1] === "number" ? " · row " + (issue.path[1] + 1) : "";
      add(key, messages[key] || labelFor(key) + row + " — " + issue.message);
    }
  if (draft.logoUrl && !safeMediaUrl(draft.logoUrl))
    add("logoUrl", "Use a valid image URL or a local image path.");
  if (draft.accentColor && !/^#[\da-f]{6}$/i.test(draft.accentColor))
    add("accentColor", "Choose a six-digit hex color.");
  if (draft.isLan && !draft.location) add("location", "Add the venue or city for this LAN.");
  if (draft.topRankedCount > draft.participantCount)
    add("topRankedCount", "Top-ranked entrants cannot exceed the field size.");
  for (const [k, v] of Object.entries(draft.links)) {
    if (v && k !== "matcherinoId" && !(k === "twitch" && /^[\w]{3,25}$/.test(v)) && !linkOk(v))
      add("links", "Check the " + k + " link. Include https:// and the full address.");
  }
  if (draft.participants.length > draft.participantCount)
    add("participantCount", "Increase the field size to fit all participants.");
  const participants = new Set<string>(),
    ids = new Set<string>(),
    profiles = new Set<string>();
  for (const p of draft.participants) {
    const key = playerKey(p.name, draft.game);
    const linked =
      draft.game === "aoe2"
        ? p.profileUrl?.startsWith("/games/aoe2/players/")
          ? p.profileUrl
          : rankedId(p.profileUrl)
            ? "de:" + rankedId(p.profileUrl)
            : null
        : null;
    if (key && (participants.has(key) || ids.has(p.id) || (linked && profiles.has(linked)))) {
      add("participants", p.name + " appears more than once.");
      break;
    }
    participants.add(key);
    ids.add(p.id);
    if (linked) profiles.add(linked);
  }
  const stages = new Set<string>();
  for (const [i, item] of draft.schedule.entries()) {
    if (
      !Number.isFinite(Date.parse(item.startsAt)) ||
      !item.title.trim() ||
      !item.dayLabel.trim() ||
      stages.has(item.id) ||
      (item.endsAt && !(Date.parse(item.endsAt) > Date.parse(item.startsAt)))
    ) {
      if (!seen.has("schedule"))
        add("schedule", `Check slot ${i + 1}. Add a title, date and time, with an end after the start.`);
      break;
    }
    stages.add(item.id);
    if (
      draft.startDate &&
      draft.endDate &&
      (item.startsAt.slice(0, 10) < draft.startDate || item.startsAt.slice(0, 10) > draft.endDate)
    ) {
      if (!errors.some((e) => e.field === "schedule" && e.optional))
        add("schedule", "A schedule entry is outside the tournament dates.", true);
    }
  }
  const matches = new Set<string>();
  outer: for (const round of draft.bracket) {
    for (const m of round.matches) {
      const problem =
        scoreProblem(m) ??
        matchTimingProblem(m) ??
        (matches.has(m.id) || m.roundId !== round.id ? "Check match IDs." : undefined);
      if (problem) {
        add("bracket", round.title + " · " + m.id + " — " + problem);
        break outer;
      }
      matches.add(m.id);
    }
  }
  if (draft.prizeDistribution.length && Math.abs(totalPrize(draft) - draft.prizePoolUsd) > 0.01)
    add("prizeDistribution", "The payouts and advertised prize pool differ.", true);
  if (isTeam(draft)) {
    const incomplete = draft.participants.filter((p) => starters(p.members ?? []) < draft.teamSize!);
    if (incomplete.length)
      add(
        "participants",
        incomplete.length === 1
          ? incomplete[0].name + " has an open lineup. You can add the remaining players after publishing."
          : incomplete.length + " lineups are open. You can add players after publishing.",
        true,
      );
  }
  const unconfirmed = draft.participants.filter((p) => !p.confirmed).length;
  if (unconfirmed)
    add(
      "participants",
      unconfirmed +
        (unconfirmed === 1 ? " entrant is" : " entrants are") +
        " still unconfirmed. Verify invitations before drawing the bracket.",
      true,
    );
  if (!draft.participants.length) add("participants", "Announce the roster when registration closes.", true);
  if (!hasBroadcast(draft)) add("schedule", "Add broadcast times so fans can plan ahead.", true);
  if (!draft.bracket.length) add("bracket", "You can publish the draw later.", true);
  return { draft, errors: errors.filter((e) => !e.optional), suggestions: errors.filter((e) => e.optional) };
}
