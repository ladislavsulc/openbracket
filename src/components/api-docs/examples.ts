export const BASE = "https://openbrackets.org";
export type Method = "GET" | "POST" | "PATCH" | "DELETE";
export interface Endpoint {
  method: Method;
  path: string;
  section: string;
  description: string;
  curl: string;
  access: string;
}

const v = (name: string) => "$" + "{" + name + ":?Set " + name + " first}";
const edit = "X-OpenBracket-Edit-Key: " + v("EVENT_KEY");
const reviewer = "Authorization: Bearer " + v("OPENBRACKET_EDITOR_KEY");
const entry = "X-OpenBracket-Entry-Key: " + v("ENTRY_KEY");
const scorer = "X-OpenBracket-Score-Key: " + v("SCORE_KEY");
const version = 'If-Match: \\"' + v("STAMP") + '\\"';
const sample = "spring-cup-2027";
const path = "/tournaments/{slug}";
const registrations = path + "/registrations";
const suggestions = path + "/suggestions";
const profile = "/contributions/players";

export const springCup = {
  slug: sample,
  name: "Spring Cup 2027",
  game: "aoe2",
  actor: "Spring Cup Team",
  summary: "A spring tournament with a field of 16 players.",
  organizerSlug: "spring-club",
  organizers: ["Spring Club"],
  startDate: "2027-03-05",
  endDate: "2027-03-07",
  participantCount: 16,
  prizePoolUsd: 500,
  qualificationModel: "open-qualifier",
  registration: { mode: "openbracket", deadline: "2027-02-28T17:00:00Z" },
};
function request(
  section: string,
  method: Method,
  route: string,
  description: string,
  opts: {
    url?: string;
    headers?: string[];
    data?: object | string;
    access?: string;
    file?: string;
  } = {},
): Endpoint {
  const local =
    !!opts.access || (method !== "GET" && !["/import/liquipedia", "/rules/evaluate"].includes(route));
  const target = local ? v("OPENBRACKET_ORIGIN") : BASE;
  const url = opts.url || route.replace("{slug}", sample);
  const lines = [
    "curl -fsS " + (method === "GET" ? "" : "-X " + method + " ") + '"' + target + "/api/v1" + url + '"',
    ...(opts.headers ?? []).map((h) => '-H "' + h + '"'),
  ];
  if (opts.data)
    lines.push(
      '-H "Content-Type: application/json"',
      typeof opts.data === "string" ? opts.data : "--data '" + JSON.stringify(opts.data) + "'",
    );
  if (opts.file) lines.push("-o " + opts.file);
  return {
    method,
    section,
    path: "/api/v1" + route,
    description,
    access: opts.access ?? "Public",
    curl: lines.join(" \\\n  "),
  };
}
const get = (section: string, path: string, description: string, url?: string, file?: string) =>
  request(section, "GET", path, description, { url, file });
const bodyFile = (name: string) => '--data-binary "@' + name + '.json"';
const cup = "/tournaments/king-of-europe-2027";
export const readVersion =
  'STAMP=$(curl -fsS "' +
  v("OPENBRACKET_ORIGIN") +
  "/api/v1/tournaments/" +
  sample +
  '?editing=1" | jq -er .tournament.updatedAt)';
export const endpoints: Endpoint[] = [
  get(
    "AoE2",
    "/aoe2/catalog",
    "Tournament players, events, announcements, series, countries, civilizations and version dates. Save the dated snapshot before joining IDs.",
    undefined,
    "catalog.json",
  ),
  get(
    "AoE2",
    "/aoe2/series",
    "Results and weekly ratings. Join events by id. Read each score row using the columns array. A single pairing may appear several times.",
    undefined,
    "results.json",
  ),
  get(
    "AoE2",
    "/aoe2/local",
    "OpenBracket events and community profiles. Team and unlinked results are in other.",
  ),
  get(
    "AoE2",
    "/aoe2/calendar.ics",
    "Combined calendar for subscribers. Includes announced dates and scheduled broadcasts.",
    undefined,
    "aoe2.ics",
  ),
  get(
    "AoE2",
    "/aoe2/feed/{name}",
    "Optional updates for players, tournaments or scores. Keep the saved snapshot on a 204 or failed refresh.",
    "/aoe2/feed/scores?event=918",
  ),
  get(
    "Tournaments",
    "/tournaments",
    "OpenBracket tournament records with tier and visibility. Filter by game, tier, status or q.",
    "/tournaments?game=aoe2&tier=S",
  ),
  request(
    "Tournaments",
    "POST",
    "/tournaments",
    "Publish a page. Supply a unique edit key to protect it and keep the key for future changes. This example enables registration.",
    { headers: [edit], data: springCup, access: "New key" },
  ),
  request(
    "Tournaments",
    "GET",
    path,
    "Read a page with stream links and public revisions. Add ?editing=1 for the raw record, access type and version.",
    { url: cup, headers: ["Accept: text/markdown"] },
  ),
  request(
    "Tournaments",
    "PATCH",
    path,
    "Update only supplied fields. Arrays replace whole arrays. Use the stamp you reviewed. If a 412 comes back, compare both versions before retrying.",
    {
      headers: [edit, version],
      data: { prizePoolUsd: 1200, actor: "Spring Cup Team", editSummary: "Confirmed prize pool" },
      access: "Owner or reviewer",
    },
  ),
  request(
    "Tournaments",
    "DELETE",
    path,
    "Remove a page, its private entries and its saved versions. Verified events require reviewer access.",
    { headers: [edit, version], access: "Owner or reviewer" },
  ),
  get(
    "Tournaments",
    path + "/ical",
    "Subscribe to one event and its match calendar.",
    cup + "/ical",
    "event.ics",
  ),
  get(
    "Tournaments",
    path + "/export",
    "Export an event as JSON, YAML, Markdown or iCalendar.",
    cup + "/export?format=yaml",
    "event.yaml",
  ),
  get(
    "Tournaments",
    "/calendar.ics",
    "OpenBracket calendar. Apply optional game and tier filters.",
    "/calendar.ics?game=aoe2",
    "calendar.ics",
  ),
  get(
    "Tournaments",
    "/revisions",
    "Public edit log with credit, summary and timestamps.",
    "/revisions?slug=king-of-europe-2027&limit=20",
  ),
  request(
    "Tournaments",
    "GET",
    path + "/access",
    "Verify an owner or reviewer key. Returns the current version and number of active scorekeeper keys.",
    { headers: [edit], access: "Owner or reviewer" },
  ),
  request(
    "Tournaments",
    "PATCH",
    path + "/access",
    "Back up a fresh key first. Send EditAccessRequest with stamp and revokeScorekeepers=true. Only reviewers can assign an unowned event.",
    {
      headers: [edit, "X-OpenBracket-New-Edit-Key: " + v("NEW_EVENT_KEY")],
      data: bodyFile("change-access"),
      access: "Owner or reviewer",
    },
  ),
  request(
    "Tournaments",
    "GET",
    path + "/versions",
    "Read the 20 most recent saved versions. Use ?id= to inspect one before deciding whether to restore it.",
    { headers: [edit], access: "Owner or reviewer" },
  ),
  get(
    "Directory",
    "/players",
    "Stored and community player profiles. Filter by game, region or q. The tournament ratings directory is in /aoe2/catalog.",
    "/players?game=aoe2&region=Europe",
  ),
  get(
    "Directory",
    "/players/{slug}",
    "Read a player profile and appearances as JSON or Markdown.",
    "/players/theviper?format=markdown",
  ),
  request(
    "Directory",
    "POST",
    "/players",
    "Create or replace a stored profile using the PlayerInput schema. Community editors can use the proposals endpoint.",
    { headers: [reviewer], access: "Reviewer", data: bodyFile("player") },
  ),
  get("Directory", "/maps", "Search map names and game pools.", "/maps?game=aoe2&q=Arabia"),
  get(
    "Directory",
    "/maps/{slug}",
    "Map details and tournament appearances. Use ?format=markdown for text.",
    "/maps/arabia",
  ),
  get("Directory", "/games", "Games, tier benchmarks, homepage windows and event counts."),
  get("Directory", "/organizers", "Verified organizers and public tournament summaries."),
  request(
    "Live scoring",
    "GET",
    path + "/scorekeepers",
    "List active grants and their expiry. Secret values are shown only on issue.",
    { headers: [edit], access: "Owner or reviewer" },
  ),
  request(
    "Live scoring",
    "POST",
    path + "/scorekeepers",
    "Issue a scorekeeper key for one pairing, or omit matchId for all matches. ScorekeeperRequest accepts a public label, current stamp and 1 to 72 hours.",
    { headers: [edit], data: bodyFile("scorekeeper"), access: "Owner or reviewer" },
  ),
  request(
    "Live scoring",
    "DELETE",
    path + "/scorekeepers",
    "Revoke a key by grant ID. This takes effect before another score can be committed.",
    { headers: [edit], data: bodyFile("revoke"), access: "Owner or reviewer" },
  ),
  request(
    "Live scoring",
    "GET",
    path + "/scores",
    "Read the match IDs, your scope and the current tournament.updatedAt stamp.",
    { headers: [scorer], access: "Scorekeeper or owner" },
  ),
  request(
    "Live scoring",
    "POST",
    path + "/scores",
    "Send a ScoreRequest with both scores, status, matchId, stamp and any complete game log. On HTTP 412, reload the draw. Use Studio for corrections after a series ends.",
    { headers: [scorer], data: bodyFile("score"), access: "Scorekeeper or owner" },
  ),
  request(
    "Entries",
    "POST",
    registrations,
    "Apply for an open event with consent to publish the roster after approval. Use a distinct entry key and the RegistrationRequest schema.",
    { headers: [entry], data: bodyFile("entry"), access: "Entry key" },
  ),
  request(
    "Entries",
    "GET",
    registrations,
    "Read your application receipt. Hosts can use the edit key alone to read pending entries in pages of 50.",
    { headers: [entry], access: "Entry key or owner" },
  ),
  request(
    "Entries",
    "DELETE",
    registrations,
    "Withdraw your pending application. The roster will only include accepted entries.",
    { headers: [entry], access: "Entry key" },
  ),
  request(
    "Entries",
    "PATCH",
    registrations,
    "Review up to 32 entries at a time. RegistrationDecision requires an explicit publish flag for approvals.",
    { headers: [edit], data: bodyFile("decision"), access: "Owner or reviewer" },
  ),
  get(
    "Review",
    profile,
    "Read the stored profile for an edit. A new profile starts with a null stamp.",
    profile + "?slug=theviper",
  ),
  request(
    "Review",
    "POST",
    profile,
    "Suggest a player or submit an edit. Use ProfileProposal with a public HTTPS source and the current stamp.",
    { data: bodyFile("profile-proposal") },
  ),
  request(
    "Review",
    "GET",
    "/contributions/pages",
    "Read the published note and version for a page. Omit page for the 30 most recent updates.",
    { url: "/contributions/pages?page=%2Fmaps%2Farabia" },
  ),
  request(
    "Review",
    "POST",
    "/contributions/pages",
    "Submit a PageProposal with the current version. Removing a note requires a null note and supporting evidence.",
    { data: bodyFile("page-proposal") },
  ),
  request(
    "Review",
    "POST",
    "/corrections",
    "Report a missing event or propose a correction backed by an HTTPS source. Keep the returned receipt.",
    { data: bodyFile("correction") },
  ),
  request(
    "Review",
    "GET",
    "/corrections",
    "Check a receipt. Reviewers can omit the receipt and use a bearer credential with kind, category, q and limit. Pass the next cursor as after until next is null.",
    { url: "/corrections?receipt=" + v("RECEIPT"), access: "Receipt or reviewer" },
  ),
  request(
    "Review",
    "PATCH",
    "/corrections",
    "Resolve or decline a report with CorrectionDecision. Profile approval must include publishProfile. Page notes require publishNote.",
    { headers: [reviewer], data: bodyFile("review"), access: "Reviewer" },
  ),
  request(
    "Review",
    "POST",
    suggestions,
    "Submit a TournamentSuggestion with a timestamp, source, summary and exact changed fields.",
    { data: bodyFile("suggestion") },
  ),
  request(
    "Review",
    "GET",
    suggestions,
    "List pending changes. Append ?id= to compare a specific submission against the current event.",
    { headers: [edit], access: "Owner or reviewer" },
  ),
  request(
    "Review",
    "PATCH",
    suggestions,
    "Approve or decline a suggested edit using SuggestionDecision. A stale submission cannot replace a newer version.",
    { headers: [edit], data: bodyFile("decision"), access: "Owner or reviewer" },
  ),
  request("Tools", "POST", "/rules/evaluate", "Preview the tier and homepage visibility without publishing.", {
    data: {
      game: "aoe2",
      startDate: "2027-03-05",
      endDate: "2027-03-07",
      participantCount: 16,
      prizePoolUsd: 500,
    },
  }),
  request(
    "Tools",
    "POST",
    "/import/liquipedia",
    "Convert wikitext you have permission to reuse into a draft. Review the parsed fields before publication.",
    { data: { wikitext: "{{Infobox league|name=Spring Cup|game=Age of Empires II}}", gameFallback: "aoe2" } },
  ),
  get("Webhooks", "/webhooks", "List subscriptions. Only the origin is public. URL paths are masked."),
  request(
    "Webhooks",
    "POST",
    "/webhooks",
    "Register an HTTPS endpoint using WebhookRegisterRequest. Keep the one-time managementKey for removal.",
    { data: bodyFile("subscription") },
  ),
  request(
    "Webhooks",
    "DELETE",
    "/webhooks/{id}",
    "Stop delivery using the management key saved at registration.",
    {
      url: "/webhooks/" + v("HOOK_ID"),
      headers: ["X-OpenBracket-Edit-Key: " + v("HOOK_KEY")],
      access: "Subscription key",
    },
  ),
  get(
    "Tools",
    "/openapi.json",
    "Download the OpenAPI 3.1 contract with request bodies and permissions.",
    undefined,
    "openapi.json",
  ),
];
