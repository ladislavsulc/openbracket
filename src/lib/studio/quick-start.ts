import { z } from "zod";
import { initialRules } from "../aoe2/match-rules";
import { asPoolItem, readMapPool } from "../aoe2/map-pool";
import type { TournamentInput } from "../types";
import { buildDraw, defaults } from "./bracket";
import { address, blank, check } from "./draft";
import { draftIntro, formatEstimate, recommendedGroups } from "./format-guide";
import { previewRoster, previewTeams } from "./roster";
import { dayLabel, utcTime } from "./schedule";

export const quickFormats = [
  ["single-elimination", "Knockout"],
  ["round-robin", "Round robin"],
  ["groups-playoffs", "Groups + playoffs"],
  ["double-elimination", "Double elimination"],
  ["swiss-playoffs", "Swiss + playoffs"],
] as const;
export const quickPools = {
  mixed: ["Mixed", "arabia,arena,nomad,hideout,four-lakes,african-clearing,runestones"],
  land: ["Land", "arabia,gold-rush,acropolis,arena,runestones,hideout,fortress"],
  team: ["Team favorites", "arabia,arena,black-forest,nomad,hideout,four-lakes,gold-rush"],
  later: ["Decide later", ""],
} as const;

// Only this small, non-secret form can move from a tab into a private draft.
// Never restore credentials, permission flags or a prebuilt bracket from it.
export const setupSchema = z
  .object({
    name: z.string().max(140),
    host: z.string().max(120),
    slug: z.string().max(96),
    hostSlug: z.string().max(96),
    day: z.string().max(10),
    end: z.string().max(10),
    opening: z.string().max(5),
    deadline: z.string().max(16),
    count: z.number().int().min(0).max(9999),
    team: z.enum(["1", "2", "3", "4"]),
    format: z.enum(quickFormats.map((f) => f[0])),
    pool: z.enum(["mixed", "land", "team", "later"]),
    entries: z.enum(["later", "signup", "roster"]),
    roster: z.string().max(60000),
  })
  .strict();
export type QuickSetup = z.infer<typeof setupSchema>;
export const emptySetup: QuickSetup = {
  name: "",
  host: "",
  slug: "",
  hostSlug: "",
  day: "",
  end: "",
  opening: "",
  deadline: "",
  count: 16,
  team: "1",
  format: "single-elimination",
  pool: "mixed",
  entries: "later",
  roster: "",
};

export function quickDraft(setup: QuickSetup, now: number) {
  const size = Number(setup.team);
  const event: TournamentInput = {
    ...blank(),
    name: setup.name.trim(),
    slug: setup.slug.trim() || address(setup.name),
    organizerSlug: setup.hostSlug.trim() || address(setup.host),
    organizers: [setup.host.trim()],
    format: setup.format,
    teamSize: size > 1 ? size : undefined,
    participantCount: setup.count,
    qualificationModel: setup.entries === "signup" ? "open-qualifier" : "invitational",
    startDate: setup.day,
    endDate: setup.end || setup.day,
  };
  const errors: Partial<Record<keyof QuickSetup | "other", string>> = {};
  if (event.endDate && event.endDate < new Date(now).toISOString().slice(0, 10)) event.status = "completed";
  if (!event.name || event.name.length < 2)
    errors.name = "Enter a tournament name with at least two characters.";
  else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(event.slug) || event.slug.length < 2)
    errors.slug = "Choose an address using lowercase letters, numbers and single hyphens.";
  if (!event.organizers[0]) errors.host = "Name the organizer or club.";
  else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(event.organizerSlug))
    errors.hostSlug = "Choose an organizer address.";
  if (!setup.day) errors.day = "Choose the first day.";
  if (setup.end && setup.end < setup.day) errors.end = "The end date must be on or after the first day.";
  if (setup.opening && setup.day) {
    try {
      const startsAt = utcTime(setup.day + "T" + setup.opening);
      event.schedule = [{ id: "opening", title: "Tournament starts", dayLabel: dayLabel(startsAt), startsAt }];
    } catch {
      errors.opening = "Use a valid time in UTC.";
    }
  }
  if (setup.entries === "signup") {
    try {
      const deadline = utcTime(setup.deadline);
      if (!deadline || Date.parse(deadline) <= now) errors.deadline = "Choose a future closing time.";
      else if (
        (event.schedule[0] && Date.parse(deadline) > Date.parse(event.schedule[0].startsAt)) ||
        (event.startDate && deadline.slice(0, 10) > event.startDate)
      )
        errors.deadline = "Close sign-ups by the start of play.";
      else event.registration = { mode: "openbracket", deadline };
    } catch {
      errors.deadline = "Use a valid date and time in UTC.";
    }
  }
  if (setup.entries === "roster") {
    // Match pasted names to the user-provided seed only. Linking a public
    // profile requires a separate identity check in the Participants step.
    const preview =
      size > 1
        ? previewTeams(setup.roster, [], "aoe2", size, new Map())
        : previewRoster(setup.roster, [], "aoe2", new Map());
    if (preview.duplicates.length) errors.roster = "Check the repeated name “" + preview.duplicates[0] + "”.";
    else if (preview.problems.length) errors.roster = preview.problems[0];
    else if (preview.pending.length < 2)
      errors.roster = "Add at least two " + (size > 1 ? "teams." : "players.");
    event.participants = preview.pending.map((p, i) => ({ ...p, id: "entry-" + (i + 1) }));
    event.participantCount = event.participants.length;
  }
  const estimate = formatEstimate(event.format, event.participantCount, 1, 60);
  if (typeof estimate === "string") {
    const field = setup.entries === "roster" ? "roster" : "count";
    errors[field] ??= estimate;
  } else if (setup.entries === "roster" && !errors.roster) {
    try {
      event.bracket = buildDraw(event.participants, event.format, {
        ...defaults,
        groups: recommendedGroups(event.participantCount),
      });
    } catch (e) {
      errors.roster = e instanceof Error ? e.message : "Check the entrant names and format.";
    }
  }
  if (setup.pool !== "later") {
    event.mapPool = readMapPool(quickPools[setup.pool][1]).map(asPoolItem);
    event.matchRules = {
      ...initialRules,
      maps: "Draft",
      mapBans: 1,
      civilizations: "No repeats per player",
      games: defaults.bestOf,
      transfers: size > 1 ? "Allowed" : "See event rules",
    };
  }
  event.summary = draftIntro(event);
  const report = check(event);
  if (!Object.keys(errors).length && report.errors.length) errors.other = report.errors[0].text;
  return { draft: report.draft, estimate: typeof estimate === "string" ? undefined : estimate, errors };
}
