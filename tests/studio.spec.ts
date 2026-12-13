import { test, expect, type Page, type Request } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { TournamentRecord } from "../src/lib/types";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const input = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const faults = new Map<Page, string[]>();

test.beforeEach(async ({ page }) => {
  // Keep the upstream hourly budget independent from local browser QA.
  await page.context().route("**/api/v1/aoe2/feed/*", (route) => route.fulfill({ status: 204 }));
  const errors: string[] = [];
  faults.set(page, errors);
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|status of 4\d\d/.test(m.text()))
      errors.push(m.text().slice(0, 200));
  });
});

test.afterEach(async ({ page }) => {
  expect(faults.get(page)).toEqual([]);
  faults.delete(page);
});

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function next(page: Page, name: string) {
  await button(page, "Continue").click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await noOverflow(page);
}

async function basics(page: Page, name: string) {
  await page.goto("/studio?new=1");
  await input(page, "Tournament name").fill(name);
  await input(page, "Organizer").fill("River Club");
  await input(page, "Start date").fill("2027-05-01");
  await expect(input(page, "End date")).toHaveValue("2027-05-01");
  await input(page, "Summary").fill("A weekend of open matches on Arabia.");
}

test("an organizer can create, restore, seed, preview, publish and edit a private event", async ({
  page,
  request,
}, info) => {
  const name = "River Cup " + info.project.name;
  const slug = "river-cup-" + info.project.name;
  await basics(page, name);
  await expect(page.getByText("Saved on this device", { exact: true })).toBeVisible();
  await page.reload();
  await expect(input(page, "Tournament name")).toHaveValue(name);
  await noOverflow(page);
  await next(page, "Format & prizes");
  await input(page, "Field size").fill("4");
  await input(page, "Total prize pool (USD)").fill("1000");
  await button(page, "Split 50 / 30 / 20%").click();
  await expect(page.getByText("$1,000 of $1,000 allocated")).toBeVisible();
  await button(page, "Arabia").click();
  await next(page, "Participants");
  const find = page.getByRole("combobox", { name: "Add from the AoE2 directory" });
  await find.fill("  ");
  await find.press("Enter");
  await expect(find).toHaveValue("  ");
  await expect(button(page, "Edit Hera")).toHaveCount(0);
  await find.fill("Hera");
  await find.press("Enter");
  await expect(button(page, "Edit Hera")).toBeVisible();
  await button(page, "Paste list").click();
  await input(page, "Match unique tournament names and aliases").check();
  await input(page, "One player or team per line").fill("Yo, CN, 2\nMr_Yo\nLiereyy, AT, 3\nTheViper, NO, 4");
  await expect(page.getByText(/3 to add · 3 linked · 1 duplicates skipped/)).toBeVisible();
  await button(page, "Add 3 entrants").click();
  await expect(button(page, "Edit TheViper")).toBeVisible();
  await button(page, "Undo").click();
  await expect(button(page, "Edit TheViper")).toHaveCount(0);
  await button(page, "Redo").click();
  await next(page, "Schedule");
  await button(page, "Add schedule slot").click();
  await input(page, "Title").fill("Semifinals");
  await input(page, "Starts").fill("2027-05-01T14:30");
  await button(page, "Europe/Prague").click();
  await expect(input(page, "Starts")).toHaveValue("2027-05-01T16:30");
  await next(page, "Bracket & scores");
  await button(page, "Generate draw").click();
  await expect(button(page, "Finish match R1-1")).toBeDisabled();
  await button(page, "Add game to Hera in R1-1").click();
  await button(page, "Add game to Hera in R1-1").click();
  await button(page, "Finish match R1-1").click();
  await button(page, "Next round").click();
  await expect(input(page, "Score for Hera in R2-1")).toBeVisible();
  await noOverflow(page);
  await button(page, "Preview").click();
  await expect(page.getByRole("dialog").getByRole("heading", { name })).toBeVisible();
  await page.getByRole("tab", { name: "Schedule" }).click();
  await expect(
    page.getByRole("tabpanel", { name: "Schedule" }).getByText("Semifinals", { exact: true }),
  ).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button(page, "Review & publish").click();
  await expect(button(page, "Publish tournament")).toBeEnabled();
  await input(page, "Public edit credit").fill("River Club");
  await button(page, "Publish tournament").click();
  await expect(page.getByRole("heading", { name: "Tournament published" })).toBeVisible();
  const key = await input(page, "Private edit key").inputValue();
  expect(key.length).toBe(64);
  const api = "/api/v1/tournaments/" + slug;
  const read = await request.get(api);
  expect((await read.text()).includes(key)).toBe(false);
  const record: TournamentRecord = await read.json();
  expect(record.participants).toHaveLength(4);
  expect(record.participants[0].profileUrl).toBe("/games/aoe2/players/28");
  expect(record.bracket[1].matches[0].entrantA.label).toBe("Hera");
  expect(record.schedule[0].startsAt).toBe("2027-05-01T14:30:00Z");
  expect((await request.patch(api, { data: { name: "Anonymous edit" } })).status()).toBe(403);
  await page.getByRole("link", { name: "Edit tournament", exact: true }).click();
  await expect(input(page, "Tournament name")).toHaveValue(name);
  await input(page, "Summary").fill("Revised event summary with updated qualification details.");
  await button(page, "Review & publish").click();
  await expect(page.getByRole("heading", { name: "1 change" })).toBeVisible();
  await button(page, "Publish changes").click();
  await expect(page.getByRole("heading", { name: "Changes published" })).toBeVisible();
  await page.getByRole("link", { name: "View tournament" }).click();
  await expect(page.getByText(/^Revised event summary/)).toBeVisible();
  await noOverflow(page);
  await page.getByRole("tab", { name: "Audit Log", exact: false }).click();
  await expect(page.getByText("Updated Summary.")).toBeVisible();
  await page.getByRole("link", { name: "New edition" }).click();
  await expect(input(page, "Organizer")).toHaveValue("River Club");
  await expect(input(page, "Tournament name")).toHaveValue("");
  await expect(input(page, "Start date")).toHaveValue("");
});

test("incomplete drafts are exportable, repairable and never published by accident", async ({ page }) => {
  await page.goto("/studio?new=1");
  await input(page, "Tournament name").fill("Draft Tournament");
  await button(page, "Review & publish").click();
  await expect(button(page, "Publish tournament")).toBeDisabled();
  await button(page, "List at least one organizer.").click();
  await expect(input(page, "Organizer")).toBeFocused();
  if (page.viewportSize()!.width < 961) await button(page, "Step 1 of 6 · Basics").click();
  const pending = page.waitForEvent("download");
  await button(page, "Download draft").click();
  const contents = JSON.parse(await readFile(await (await pending).path(), "utf8"));
  expect(contents.tournament.name).toBe("Draft Tournament");
  expect(contents.tournament.organizers).toEqual([]);
  expect(contents.tournament.verifiedOrganizer).toBe(false);
  await button(page, "Drafts & imports").click();
  await expect(page.getByRole("dialog", { name: "Drafts on this device" })).toBeVisible();
  await page.getByRole("link", { name: "Start new" }).click();
  if (page.viewportSize()!.width < 961) await button(page, "Step 1 of 6 · Basics").click();
  await button(page, "Drafts & imports").click();
  await page.locator('input[accept=".json,application/json"]').setInputFiles({
    name: "example.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(contents)),
  });
  await expect(input(page, "Tournament name")).toHaveValue("Draft Tournament");
});

test("source-backed rosters remain unconfirmed until reviewed", async ({ page }) => {
  await page.goto("/studio?from=elo&id=915");
  await expect(input(page, "Tournament name")).toHaveValue(/Garrison/i);
  await expect(page.getByRole("status").filter({ hasText: "Imported from" })).toBeVisible();
  await next(page, "Format & prizes");
  await next(page, "Participants");
  await expect(page.getByText(/0 confirmed/)).toBeVisible();
  await expect(button(page, "Edit Hera")).toBeVisible();
  await button(page, "Review & publish").click();
  await expect(button(page, "Publish tournament")).toBeDisabled();
});

test("a stale editor must review competing changes before the server will accept a save", async ({
  page,
  request,
}, info) => {
  const slug = "concurrent-cup-" + info.project.name;
  const api = "/api/v1/tournaments/" + slug;
  const response = await request.post("/api/v1/tournaments", {
    data: {
      name: "Concurrent Cup",
      slug,
      summary: "First version of our tournament.",
      game: "aoe2",
      organizers: ["Club"],
      organizerSlug: "club",
      startDate: "2027-03-05",
      endDate: "2027-03-07",
    },
  });
  expect(response.status()).toBe(201);
  await page.goto("/studio/" + slug);
  await input(page, "Summary").fill("My local version of the description.");
  expect(
    (await request.patch(api, { data: { summary: "New published version.", prizePoolUsd: 500 } })).ok(),
  ).toBe(true);
  await button(page, "Review & publish").click();
  await button(page, "Publish changes").click();
  await expect(page.getByText("Someone published a newer version.")).toBeVisible();
  await expect(button(page, "Merge into draft")).toBeDisabled();
  await page.getByLabel("Keep mine").check();
  await button(page, "Merge into draft").click();
  await button(page, "Publish changes").click();
  await expect(page.getByRole("heading", { name: "Changes published" })).toBeVisible();
  const published = await (await request.get(api)).json();
  expect(published.summary).toBe("My local version of the description.");
  expect(published.prizePoolUsd).toBe(500);
  expect(published.revisions).toHaveLength(3);
});

test("suggestions require evidence and a reviewer can resolve an item privately", async ({
  page,
  request,
}, info) => {
  await page.goto("/games/aoe2/coverage?player=28#suggest");
  await expect(page.getByLabel("Page or name")).toHaveValue("Hera (Elo ID 28)");
  await page.getByLabel("What needs to change?").fill("Confirm the date of the opening match.");
  await page.getByLabel("Evidence link").fill("http://example.org/tournament");
  await button(page, "Submit for review").click();
  await expect(page.getByText(/Include a public HTTPS source/)).toBeVisible();
  await page.getByLabel("Evidence link").fill("https://example.org/tournament/" + info.project.name);
  await button(page, "Submit for review").click();
  await expect(page.getByText("Correction received")).toBeVisible();
  expect((await request.get("/api/v1/corrections")).status()).toBe(403);
  await page.goto("/studio/review");
  await page.getByLabel("Editor key").fill(process.env.OPENBRACKET_EDITOR_KEY!);
  await button(page, "Open inbox").click();
  await expect(page.getByText("Hera (Elo ID 28)")).toBeVisible();
  await button(page, "Mark resolved").click();
  await expect(page.getByText("No pending corrections")).toBeVisible();
});

test("a saved draft changed in another tab cannot silently overwrite the newer copy", async ({
  page,
  context,
}) => {
  await basics(page, "Two Tab Cup");
  await expect(page.getByText("Saved on this device", { exact: true })).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(input(other, "Tournament name")).toHaveValue("Two Tab Cup");
  await input(page, "Tournament name").fill("Edited Cup");
  await expect(other.getByText("Another tab is editing")).toBeVisible();
  await input(other, "Tournament name").fill("Competing Cup");
  await button(other, "Review & publish").click();
  await expect(button(other, "Publish tournament")).toBeDisabled();
  await button(other, "Save a copy").click();
  await expect(other.getByText("Saved on this device", { exact: true })).toBeVisible();
  await page.reload();
  await expect(input(page, "Tournament name")).toHaveValue("Edited Cup");
  expect(page.url()).not.toBe(other.url());
  await other.close();
});

test("an interrupted publish recovers after reload without another revision or a lost key", async ({
  page,
  request,
}, info) => {
  const name = "Recovery Cup " + info.project.name;
  const slug = "recovery-cup-" + info.project.name;
  await basics(page, name);
  await button(page, "Review & publish").click();
  await input(page, "Public edit credit").fill("River Club");
  await button(page, "Back to basics").click();
  await button(page, "Review & publish").click();
  await expect(input(page, "Public edit credit")).toHaveValue("River Club");
  let first = "";
  await page.route(
    "**/api/v1/tournaments",
    async (route) => {
      first = route.request().headers()["x-openbracket-edit-key"];
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      // Keep the database insert and simulate a truncated HTTP response.
      await route.fulfill({ status: 201, body: "{", contentType: "application/json" });
    },
    { times: 1 },
  );
  await button(page, "Publish tournament").click();
  await expect(page.getByText(/Couldn’t save this tournament/)).toBeVisible();
  expect(first).toHaveLength(64);
  expect(page.url()).not.toContain(first);
  expect(
    await page.evaluate(() =>
      JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith("openbracket:studio:"))),
    ),
  ).not.toContain(first);
  await page.reload();
  await expect(input(page, "Public edit credit")).toHaveValue("River Club");
  await button(page, "Publish tournament").click();
  await expect(page.getByRole("heading", { name: "Tournament published" })).toBeVisible();
  expect((await input(page, "Private edit key").inputValue()) === first).toBe(true);
  const api = "/api/v1/tournaments/" + slug;
  const data = await (await request.get(api)).json();
  expect(data.revisions).toHaveLength(1);
  expect(data.revisions[0].actor).toBe("River Club");
  expect(
    (
      await request.patch(api, { data: { name: name + " II" }, headers: { "X-OpenBracket-Edit-Key": first } })
    ).status(),
  ).toBe(200);
});

test("adding ranked accounts uses their DE profile ID and keeps confirmation manual", async ({
  page,
}, info) => {
  await basics(page, "Ladder Cup " + info.project.name);
  await next(page, "Format & prizes");
  await next(page, "Participants");
  await page.getByRole("button", { name: /Add from ranked ladders/ }).click();
  const dialog = page.getByRole("dialog", { name: "Add ranked players" });
  await dialog.getByLabel("Find a ranked player").fill("#199325");
  const row = dialog.getByRole("button", { name: /DE #199325/ });
  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Add 1 player" }).click();
  await expect(page.getByText("DE #199325", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Confirmed / })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: /Add from ranked ladders/ }).click();
  await dialog.getByLabel("Find a ranked player").fill("199325");
  await expect(row).toBeDisabled();
  await page.keyboard.press("Escape");
  await button(page, "Preview").click();
  await page.getByRole("tab", { name: /^Participants/ }).click();
  await expect(
    page.getByRole("dialog").locator('a[href="/games/aoe2/ladder?mode=rm_1v1&profile=199325"]'),
  ).toHaveCount(1);
  await noOverflow(page);
});

test("a team event links its real lineup and keeps team names out of singles", async ({
  page,
  request,
}, info) => {
  const name = "Pair Cup " + info.project.name;
  const slug = "pair-cup-" + info.project.name;
  await basics(page, name);
  await next(page, "Format & prizes");
  await input(page, "Players per side").selectOption("2");
  await input(page, "Field size").fill("2");
  await next(page, "Participants");
  await button(page, "Paste list").click();
  await input(page, "Match unique tournament names and aliases").check();
  await input(page, "One team per line").fill(
    "Team,Player 1,Player 2\nRed Paths,Hera,Yo\nBlue Paths,Mr_Yo,Ken",
  );
  await expect(page.getByRole("dialog", { name: "Paste teams" }).getByRole("alert")).toContainText(
    "already listed",
  );
  await expect(button(page, "Add 2 teams")).toBeDisabled();
  await input(page, "One team per line").fill("Red Paths,Hera,Yo\nBlue Paths,Maple,Sun");
  await expect(page.getByText(/2 to add · 2 linked/)).toBeVisible();
  await button(page, "Add 2 teams").click();
  await button(page, "Edit Red Paths").click();
  await input(page, "Role for Hera").selectOption("captain");
  await input(page, "Add a player to the lineup").fill("Liereyy");
  await page
    .getByRole("option", { name: /^Liereyy/ })
    .first()
    .click();
  await expect(input(page, "Role for Liereyy")).toHaveValue("substitute");
  await expect(input(page, "Role for Hera")).toHaveValue("captain");
  await noOverflow(page);
  await button(page, "Save team").click();
  await next(page, "Schedule");
  await next(page, "Bracket & scores");
  await button(page, "Generate draw").click();
  await button(page, "Add game to Red Paths in R1-1").click();
  await button(page, "Add game to Red Paths in R1-1").click();
  await expect(button(page, "Finish match R1-1")).toBeDisabled();
  await button(page, "Add game to Red Paths in R1-1").click();
  await button(page, "Finish match R1-1").click();
  await button(page, "Review & publish").click();
  await button(page, "Publish tournament").click();
  await expect(page.getByRole("heading", { name: "Tournament published" })).toBeVisible();
  await page.getByRole("link", { name: "View tournament" }).click();
  await page.getByRole("tab", { name: /^Teams/ }).click();
  await expect(page.getByRole("heading", { name: "2v2 lineups" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Hera", exact: true })).toHaveAttribute(
    "href",
    "/games/aoe2/players/28",
  );
  await expect(page.getByText("Captain", { exact: true })).toBeVisible();
  await expect(page.getByText("Substitute", { exact: true })).toBeVisible();
  await noOverflow(page);
  const event = await request.get("/api/v1/tournaments/" + slug);
  expect(await event.json()).toMatchObject({
    teamSize: 2,
    participants: [
      {
        name: "Red Paths",
        members: [{ name: "Hera", role: "captain" }, { name: "Yo" }, { name: "Liereyy", role: "substitute" }],
      },
      { name: "Blue Paths" },
    ],
  });
  expect((await request.get("/api/v1/players/red-paths")).status()).toBe(404);
  const local = await (await request.get("/api/v1/aoe2/local")).json();
  expect(local.events.find((e: { slug: string }) => e.slug === slug)).toMatchObject({
    size: 2,
    entrants: expect.arrayContaining([19, 28]),
  });
  expect(local.matches.some((m: { event: string }) => m.event.endsWith(slug))).toBe(false);
  expect(local.other.find((m: { event: string }) => m.event.endsWith(slug))).toMatchObject({
    left: { name: "Red Paths" },
    right: { name: "Blue Paths" },
  });
});

test("a team can be assembled by hand and from the team ladder", async ({ page }, info) => {
  await basics(page, "Season " + info.project.name);
  await next(page, "Format & prizes");
  await input(page, "Players per side").selectOption("2");
  await next(page, "Participants");
  await button(page, "Add team").click();
  await input(page, "Team name").fill("Home Team");
  await button(page, "Enter name").click();
  await input(page, "Player name").fill("AoE newcomer");
  await button(page, "Add player").click();
  await page.getByRole("button", { name: /Add from ranked ladders/ }).click();
  const lineup = page.getByRole("dialog", { name: "Add team" });
  const ladder = page.getByRole("dialog", { name: "Add ranked players" });
  await expect(ladder.getByLabel("Ranked ladder")).toHaveValue("rm_team");
  await page.keyboard.press("Escape");
  await expect(ladder).toHaveCount(0);
  await expect(lineup.getByLabel("Team name")).toHaveValue("Home Team");
  await lineup.getByRole("button", { name: /Add from ranked ladders/ }).click();
  await ladder
    .getByRole("button", { name: /DE #\d+/ })
    .first()
    .click();
  await ladder.getByRole("button", { name: "Add 1 player" }).click();
  await expect(lineup.getByText("2 / 2 starters · 0 subs")).toBeVisible();
  await expect(lineup.getByLabel("Confirmed team")).not.toBeChecked();
  await lineup.getByRole("button", { name: "Add team", exact: true }).click();
  await expect(page.getByText("1 of 1 starting lineups complete", { exact: false })).toBeVisible();
  await noOverflow(page);
});
test("a sourced player profile stays private through draft recovery and review, then reaches the directory", async ({
  page,
  request,
}, info) => {
  const name = "HarborScout " + info.project.name;
  const slug = "harborscout-" + info.project.name;
  await page.goto("/games/aoe2/players");
  await page.getByRole("link", { name: "Add player", exact: true }).click();
  await page.getByLabel("Player handle").fill("Mr Yo");
  await expect(page.getByRole("link", { name: /Elo ID 19$/ })).toBeVisible();
  await page.getByLabel("Player handle").fill(name);
  await expect(page.getByLabel("Player address")).toHaveValue(slug);
  await page.getByLabel("Country", { exact: true }).fill("Portugal");
  await page.getByLabel("Team", { exact: true }).fill("Lisbon Club");
  await page.getByLabel("Biography").fill("Plays in the Lisbon open league.");
  await page.reload();
  await expect(page.getByLabel("Biography")).toHaveValue("Plays in the Lisbon open league.");
  await page.getByLabel("Evidence link").fill("https://example.org/" + slug);
  await button(page, "Review changes").click();
  await expect(page.getByRole("heading", { name: "Review your changes" })).toBeVisible();
  await button(page, "Send for review").click();
  await expect(page.getByRole("heading", { name: "Player profile submitted" })).toBeVisible();
  const api = "/api/v1/players/" + slug;
  expect((await request.get(api)).status()).toBe(404);
  await page.getByRole("link", { name: "Check status" }).click();
  await expect(page.getByRole("heading", { name: "Awaiting review" })).toBeVisible();
  const url = page.url();
  await page.goto("/studio/review");
  await input(page, "Editor key").fill(process.env.OPENBRACKET_EDITOR_KEY!);
  await button(page, "Open inbox").click();
  const item = page.getByRole("article").filter({ hasText: name });
  await expect(item.getByRole("button", { name: "Approve and publish" })).toBeDisabled();
  await item.getByRole("checkbox").check();
  await item.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByText("Profile published.", { exact: false })).toBeVisible();
  await page.goto(url);
  await page.getByRole("link", { name: "View published profile" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(name);
  await expect(page.getByRole("link", { name: /Profile evidence/ })).toHaveAttribute(
    "href",
    "https://example.org/" + slug,
  );
  const profile = await (await request.get(api)).json();
  expect(profile.player).toMatchObject({ name, team: "Lisbon Club", country: "PT" });
  await page.goto("/games/aoe2/players?q=" + slug);
  await expect(page.locator('a[href="/players/' + slug + '"]').first()).toBeVisible();
});

test("profile edit links use the tournament ID, prefill current public fields and do not conceal an account collision", async ({
  page,
}) => {
  await page.goto("/games/aoe2/players/28");
  await page.getByRole("link", { name: "Suggest profile edit" }).click();
  await expect(page.getByLabel("Player handle")).toHaveValue("Hera");
  await expect(page.getByLabel("Country", { exact: true })).toHaveValue("CA");
  await expect(page.getByLabel("Biography")).not.toHaveValue("");
  await expect(page.getByLabel("Player address")).toHaveCount(0);
  await page.goto("/studio/players/new?profile=199325&name=Hera");
  await expect(page.getByLabel("DE profile ID")).toHaveValue("199325");
  await expect(page.getByLabel("Biography")).toHaveValue("");
  await expect(page.getByRole("link", { name: /Elo ID 28$/ })).toBeVisible();
});

test("per-game maps, civilizations and replay links calculate the score and open as a shared series", async ({
  page,
  request,
}, info) => {
  const name = "Game Log Cup " + info.project.name;
  await basics(page, name);
  await next(page, "Format & prizes");
  await input(page, "Field size").fill("4");
  await next(page, "Participants");
  await button(page, "Paste list").click();
  await input(page, "One player or team per line").fill("Hera\nYo\nLiereyy\nTheViper");
  await button(page, "Add 4 entrants").click();
  await next(page, "Schedule");
  await next(page, "Bracket & scores");
  await button(page, "Generate draw").click();
  await button(page, "Game log for R1-1").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Map for game 1").fill("Arabia");
  await dialog.getByLabel("Civilization A").selectOption("Britons");
  await dialog.getByLabel("Civilization B").selectOption("Mayans");
  await dialog.getByLabel("Duration (min:sec)").fill("31:06");
  await dialog.getByLabel("Game video").fill("https://example.org/cup#game-1");
  await button(page, "Hera won game 1").click();
  await button(page, "Add game").click();
  await dialog.getByLabel("Map for game 2").fill("Arena");
  await button(page, "Hera won game 2").click();
  await expect(button(page, "Add game")).toBeDisabled();
  await noOverflow(page);
  await button(page, "Save game log").click();
  await expect(dialog).toHaveCount(0);
  await expect(input(page, "Score for Hera in R1-1")).toHaveValue("2");
  await expect(input(page, "Score for Hera in R1-1")).toBeDisabled();
  await button(page, "Next round").click();
  await expect(input(page, "Score for Hera in R2-1")).toBeVisible();
  await button(page, "Review & publish").click();
  await input(page, "Public edit credit").fill("River Club");
  await button(page, "Publish tournament").click();
  await expect(page.getByRole("heading", { name: "Tournament published" })).toBeVisible();
  const api = "/api/v1/tournaments/game-log-cup-" + info.project.name;
  const event = await (await request.get(api)).json();
  expect(event.bracket[0].matches[0].games[0]).toMatchObject({
    map: "Arabia",
    winner: "A",
    civsA: ["Britons"],
    civsB: ["Mayans"],
    seconds: 1866,
  });
  await page.goto("/tournaments/game-log-cup-" + info.project.name + "#results/R1-1");
  const results = page.getByRole("tabpanel", { name: "Matches" });
  await expect(results.getByRole("link", { name: "Britons" })).toHaveAttribute(
    "href",
    "/games/aoe2/civilizations/britons",
  );
  await expect(results.getByRole("link", { name: "Watch", exact: true })).toHaveAttribute(
    "href",
    "https://example.org/cup#game-1",
  );
  await expect(results.getByText(/Game 1 · 31:06/)).toBeVisible();
  await noOverflow(page);
  await button(page, "Show all matches").click();
  await results.getByLabel("Filter matches").fill("britons hera");
  await expect(results.locator("summary")).toHaveCount(1);
});

test("series can be awarded after a forfeit without inventing a game score", async ({ page }) => {
  await basics(page, "Highlands");
  await next(page, "Format & prizes");
  await input(page, "Field size").fill("2");
  await next(page, "Participants");
  await button(page, "Paste list").click();
  await input(page, "One player or team per line").fill("Hera\nYo");
  await button(page, "Add 2 entrants").click();
  await next(page, "Schedule");
  await next(page, "Bracket & scores");
  await button(page, "Generate draw").click();
  await page.getByText("Entrants, time & notes").click();
  await button(page, "Record forfeit").click();
  await button(page, "Hera wins").click();
  await expect(page.getByText("Hera won · Forfeit")).toBeVisible();
  await expect(input(page, "Score for Hera in R1-1")).toHaveValue("");
  await button(page, "Remove ruling").click();
  await expect(button(page, "Finish match R1-1")).toBeDisabled();
});

test("reviewed source scores become an undoable draft without invented broadcast times", async ({ page }) => {
  await page.goto("/studio?from=elo&id=915");
  await next(page, "Format & prizes");
  await next(page, "Participants");
  await next(page, "Schedule");
  await next(page, "Bracket & scores");
  await button(page, "Review source scores").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Select all 14 available")).toBeVisible();
  await dialog.getByLabel("Select all 14 available").check();
  await button(page, "Apply 14 scores").click();
  await expect(page.getByText("14 / 14")).toBeVisible();
  await expect(page.getByText("Applied 14 scores to this draft.")).toBeVisible();
  await button(page, "Preview").click();
  await page.getByRole("tab", { name: "Matches" }).click();
  await expect(dialog.getByText(/Played Nov 29, 2026/).first()).toBeVisible();
  await dialog.getByLabel("Filter matches").fill("Grand Final");
  await expect(dialog.getByRole("tabpanel", { name: "Matches" }).locator("summary")).toHaveCount(1);
  await button(page, "Close dialog").click();
  await button(page, "Undo").click();
  await expect(button(page, "Generate draw")).toBeVisible();
  await button(page, "Redo").click();
  await expect(page.getByText("14 / 14")).toBeVisible();
});

test("an owner can inspect a previous version and restore it into an undoable draft", async ({
  page,
  request,
}, info) => {
  const slug = "history-" + info.project.name;
  const key = "bc".repeat(32);
  const api = "/api/v1/tournaments/" + slug;
  const headers = { "X-OpenBracket-Edit-Key": key };
  const data = {
    slug,
    name: "Edition one",
    organizerSlug: "rivers",
    organizers: ["Rivers"],
    summary: "First edition with players from two regions.",
    game: "aoe2",
    startDate: "2027-01-02",
    endDate: "2027-01-03",
  };
  expect((await request.post("/api/v1/tournaments", { data, headers })).status()).toBe(201);
  expect(
    (
      await request.patch(api, { data: { name: "Edition two", editSummary: "Rename the event" }, headers })
    ).status(),
  ).toBe(200);
  await page.goto("/studio/" + slug);
  await expect(input(page, "Tournament name")).toHaveValue("Edition two");
  await input(page, "Tournament name").fill("My private change");
  if (!(await button(page, "Version history").isVisible()))
    await page.getByRole("button", { name: /Step 1 of 6/ }).click();
  await button(page, "Version history").click();
  const dialog = page.getByRole("dialog");
  await input(page, "Private edit key").fill(key);
  await button(page, "Unlock history").click();
  await dialog.getByRole("button", { name: /Rename the event/ }).click();
  await expect(dialog.getByText("My private change", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Edition one", { exact: true })).toBeVisible();
  await noOverflow(page);
  await button(page, "Load into draft").click();
  await expect(input(page, "Tournament name")).toHaveValue("Edition one");
  await button(page, "Undo").click();
  await expect(input(page, "Tournament name")).toHaveValue("My private change");
  await button(page, "Redo").click();
  await expect(input(page, "Tournament name")).toHaveValue("Edition one");
  expect((await (await request.get(api)).json()).name).toBe("Edition two");
  expect(await page.evaluate(() => JSON.stringify(localStorage).includes("bc".repeat(32)))).toBe(false);
});
test("fans can submit precise edits and an owner can approve without losing a private draft", async ({
  page,
  request,
}, info) => {
  const slug = "evidence-cup-" + info.project.name;
  const key = "fa".repeat(32);
  const api = "/api/v1/tournaments/" + slug;
  const data = {
    slug,
    name: "Ridge Cup",
    game: "aoe2",
    organizerSlug: "rivers",
    organizers: ["Rivers"],
    summary: "Two regions play an invitational.",
    startDate: "2027-01-02",
    endDate: "2027-01-03",
  };
  expect(
    (await request.post("/api/v1/tournaments", { data, headers: { "X-OpenBracket-Edit-Key": key } })).status(),
  ).toBe(201);
  await page.goto("/studio/" + slug);
  await input(page, "Tournament name").fill("Ridge Cup II");
  await button(page, "Review & publish").click();
  await expect(page.getByRole("radio", { name: /Suggest a change/ })).toBeChecked();
  const submit = button(page, "Submit for review");
  await expect(submit).toBeDisabled();
  await input(page, "Source for this change").fill("https://example.org/ridge");
  await input(page, "Edit summary").fill("Confirm the edition number");
  await input(page, "Public edit credit").fill("RidgeFan");
  await page.reload();
  await expect(input(page, "Source for this change")).toHaveValue("https://example.org/ridge");
  await expect(submit).toBeEnabled();
  await noOverflow(page);
  await submit.click();
  await expect(page.getByRole("heading", { name: "Suggestion submitted" })).toBeVisible();
  expect((await (await request.get(api)).json()).name).toBe("Ridge Cup");
  await page.getByRole("link", { name: "Check status" }).click();
  await expect(page.getByRole("heading", { name: "Awaiting review" })).toBeVisible();
  const receipt = page.url();
  await page.goto("/studio/" + slug);
  await input(page, "Summary").fill("Private host notes still being written.");
  if (!(await button(page, "Suggested edits").isVisible()))
    await page.getByRole("button", { name: /Step 1 of 6/ }).click();
  await button(page, "Suggested edits").click();
  const dialog = page.getByRole("dialog");
  await input(page, "Private edit key").fill(key);
  await button(page, "Open suggestions").click();
  await dialog.getByRole("button", { name: /Confirm the edition number/ }).click();
  await expect(dialog.getByText("Ridge Cup", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Ridge Cup II", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "https://example.org/ridge" })).toHaveAttribute(
    "rel",
    /noreferrer/,
  );
  const approve = button(page, "Approve and publish");
  await expect(approve).toBeDisabled();
  await dialog.getByRole("checkbox").check();
  await noOverflow(page);
  await approve.click();
  await expect(dialog.getByText(/Changes published/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(input(page, "Summary")).toHaveValue("Private host notes still being written.");
  await button(page, "Review & publish").click();
  await button(page, "Merge into draft").click();
  await button(page, "Back to basics").click();
  await expect(input(page, "Tournament name")).toHaveValue("Ridge Cup II");
  await expect(input(page, "Summary")).toHaveValue("Private host notes still being written.");
  const result = await (await request.get(api)).json();
  expect(result.name).toBe("Ridge Cup II");
  expect(result.summary).toBe(data.summary);
  await page.goto(receipt);
  await page.getByRole("link", { name: "View published tournament" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ridge Cup II");
});

test("inbox reviewers see the exact changes and cannot approve a stale tournament suggestion", async ({
  page,
  request,
}, info) => {
  const slug = "inbox-cup-" + info.project.name;
  const api = "/api/v1/tournaments/" + slug;
  const data = {
    slug,
    name: "Inbox Cup " + info.project.name,
    game: "aoe2",
    organizerSlug: "rivers",
    organizers: ["Rivers"],
    summary: "Two regions play an invitational.",
    startDate: "2027-01-02",
    endDate: "2027-01-03",
  };
  expect((await request.post("/api/v1/tournaments", { data })).status()).toBe(201);
  const current = (await (await request.get(api + "?editing=1")).json()).tournament;
  const filed = await request.post(api + "/suggestions", {
    data: {
      summary: "Revised broadcast details",
      evidence: "https://example.org/cast",
      stamp: current.updatedAt,
      changes: { links: { website: "https://example.org/official" } },
    },
  });
  expect(filed.status()).toBe(202);
  const id = (await filed.json()).id;
  expect((await request.patch(api, { data: { location: "Helsinki" } })).ok()).toBe(true);
  await page.goto("/studio/review");
  await input(page, "Editor key").fill(process.env.OPENBRACKET_EDITOR_KEY!);
  await button(page, "Open inbox").click();
  const item = page.getByRole("article").filter({ hasText: data.name });
  await item.getByRole("button", { name: "Compare changes" }).click();
  await expect(item.getByRole("alert")).toContainText("tournament changed");
  await expect(item.getByText("https://example.org/official", { exact: true })).toBeVisible();
  await expect(item.getByRole("button", { name: "Approve and publish" })).toHaveCount(0);
  await noOverflow(page);
  await item.getByRole("button", { name: "Decline" }).click();
  await expect(item).toHaveCount(0);
  expect((await (await request.get("/api/v1/corrections?receipt=" + id)).json()).status).toBe("declined");
});
test("the organizer workspace recovers drafts, verifies an edit key and jumps directly into event tools", async ({
  page,
  request,
}, info) => {
  const slug = "workspace-" + info.project.name;
  const key = "bf".repeat(32);
  const title = "Workspace Finals " + info.project.name;
  const data = {
    slug,
    name: title,
    game: "aoe2",
    organizerSlug: "rivers",
    organizers: ["Rivers"],
    summary: "Two regions play an invitational.",
    startDate: "2027-01-02",
    endDate: "2027-01-03",
  };
  expect(
    (await request.post("/api/v1/tournaments", { data, headers: { "X-OpenBracket-Edit-Key": key } })).status(),
  ).toBe(201);
  await page.goto("/organizers");
  await page.getByRole("link", { name: /Create a new page/ }).click();
  await input(page, "Tournament name").fill("Personal summer round");
  if (!(await page.getByRole("link", { name: "My tournaments", exact: true }).isVisible()))
    await page.getByRole("button", { name: /Step 1 of 6/ }).click();
  await page.getByRole("link", { name: "My tournaments", exact: true }).click();
  await page.getByRole("link", { name: /Personal summer round/ }).click();
  await expect(input(page, "Tournament name")).toHaveValue("Personal summer round");
  await page.goto("/organizers");
  await page.getByText("Use an edit key", { exact: true }).click();
  await input(page, "Tournament link or slug").fill("/tournaments/" + slug);
  await input(page, "Tournament edit key").fill("ee".repeat(32));
  await button(page, "Save on this device").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("doesn’t match");
  await input(page, "Tournament edit key").fill(key);
  await button(page, "Save on this device").click();
  const event = page.getByRole("article").filter({ hasText: title });
  await expect(event).toBeVisible();
  expect(page.url()).not.toContain(key);
  await noOverflow(page);
  await event.getByRole("link", { name: "Suggested edits" }).click();
  await expect(page.getByRole("dialog")).toContainText("No pending suggestions");
  await page.goto("/organizers");
  await event.getByRole("link", { name: "Scores" }).click();
  await expect(page).toHaveURL(new RegExp("/studio/" + slug + "[?]step=bracket$"));
  await expect(page.getByRole("heading", { name: /Bracket/ }).first()).toBeVisible();
  await button(page, "Back").click();
  await expect(page).toHaveURL(new RegExp("/studio/" + slug + "[?]step=schedule$"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Schedule", exact: true })).toBeVisible();
  await button(page, "Back").click();
  await expect(page.getByRole("heading", { name: "Participants", exact: true })).toBeVisible();
  await button(page, "Back").click();
  await expect(page).toHaveURL(new RegExp("/studio/" + slug + "[?]step=format$"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Format & prizes", exact: true })).toBeVisible();
  expect(page.url()).not.toContain(key);
  await page.goto("/organizers#directory");
  await page.getByRole("searchbox", { name: "Search organizers" }).fill("T90");
  await expect(page.getByRole("article").filter({ hasText: "T90" }).first()).toBeVisible();
  await noOverflow(page);
});

test("webhook controls keep the management key local and require it before removal", async ({
  page,
  request,
}, info) => {
  const address = "/api/v1/webhooks";
  const destination =
    "https://" + info.project.name + ".example.org/private-path-only-in-the-original-response";
  await page.goto("/organizers#webhooks");
  await input(page, "Endpoint URL").fill(destination);
  await button(page, "Register webhook").click();
  await expect(page.getByText("Subscription created", { exact: true })).toBeVisible();
  const key = (await page.locator("main code").textContent())!;
  const registry = await (await request.get(address)).json();
  const stored = registry.webhooks.find((row: { url: string }) =>
    row.url.includes(info.project.name + ".example.org"),
  );
  try {
    expect(stored.id).toBeTruthy();
    expect(JSON.stringify(registry)).not.toContain("private-path-only");
    expect(JSON.stringify(registry)).not.toContain(key);
    expect((await request.delete(address + "/" + stored.id)).status()).toBe(403);
    await button(page, "Hide key").click();
    await page.reload();
    await button(page, "Remove subscription").click();
    await expect(input(page, "Management key")).toHaveValue(key);
    await button(page, "Confirm removal").click();
    await expect(page.getByText("Subscription removed.", { exact: true })).toBeVisible();
    await noOverflow(page);
  } finally {
    if (stored) await request.delete(address + "/" + stored.id, { headers: { "X-OpenBracket-Edit-Key": key } });
  }
});
async function checkDialog(page: Page) {
  await expect(page.getByRole("dialog")).toBeVisible();
  const { AxeBuilder } = await import("@axe-core/playwright");
  const { violations } = await new AxeBuilder({ page })
    .include("dialog[open]")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes[0]?.html.slice(0, 160)])).toEqual([]);
  await noOverflow(page);
  expect(await page.getByRole("dialog").evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
}

test("open sign-ups lead from the public tournament to a private entry and an organizer-approved roster", async ({
  page,
  request,
}, info) => {
  const name = "Signups " + info.project.name;
  const slug = "signups-" + info.project.name;
  const api = "/api/v1/tournaments/" + slug;
  await basics(page, name);
  await input(page, "Start date").fill("2091-02-02");
  await next(page, "Format & prizes");
  await input(page, "How can people enter?").selectOption("openbracket");
  await input(page, "Registration closes (UTC)").fill("2091-02-01T16:30");
  await input(page, "Entry instructions").fill("Meet in the club lobby.");
  await button(page, "Review & publish").click();
  await button(page, "Publish tournament").click();
  await page.getByRole("link", { name: "View tournament" }).click();
  await expect(page.getByText("Registration open", { exact: true })).toBeVisible();
  const signupLink = page.getByRole("link", { name: "Registration open for " + name });
  const register = "/tournaments/" + slug + "#register";
  // A publication invalidates the static homepage. Its replacement still
  // has everything it needs to count events without an archive request.
  const calls: string[] = [];
  const track = (req: Request) => {
    const url = new URL(req.url());
    if (url.pathname.startsWith("/api/v1/aoe2/")) calls.push(url.pathname);
  };
  page.on("request", track);
  await page.goto("/?status=signup");
  await expect(signupLink).toHaveAttribute("href", register);
  await expect(
    page
      .getByRole("navigation", { name: "Age of Empires II quick links" })
      .getByRole("link", { name: /^Tournaments/ }),
  ).toContainText(/[0-9]/);
  page.off("request", track);
  expect(calls).toEqual([]);

  const [updates] = await Promise.all([
    page.waitForResponse("**/api/v1/aoe2/feed/tournaments"),
    page.goto("/games/aoe2/tournaments?status=signup"),
  ]);
  expect(await updates.finished()).toBeNull();
  await expect(signupLink).toHaveAttribute("href", register);
  await signupLink.click();
  await expect(page.getByText("Meet in the club lobby.")).toBeVisible();
  await button(page, "Register to play").click();
  await checkDialog(page);
  await button(page, "Find ranked account").click();
  await page
    .getByRole("dialog")
    .getByRole("textbox", { name: /^Find player/ })
    .fill("199325");
  await page.getByRole("button", { name: /#199325/ }).click();
  await page.getByRole("checkbox", { name: /I agree to share/ }).check();
  await button(page, "Submit registration").click();
  await expect(page.getByRole("heading", { name: "Awaiting organizer review" })).toBeVisible();
  await checkDialog(page);
  const privateKey = await input(page, "Your registration key").inputValue();
  expect(privateKey.length).toBe(64);
  const first = await (await request.get(api)).json();
  expect(first.participants).toEqual([]);
  expect(JSON.stringify(first)).not.toContain(privateKey);
  await page.reload();
  await button(page, "My entry").click();
  await button(page, "Withdraw entry").click();
  await button(page, "Confirm withdrawal").click();
  await expect(page.getByRole("heading", { name: "Entry withdrawn" })).toBeVisible();
  await button(page, "Register again").click();
  await input(page, "Player name").fill("Tournament Tester");
  await page.getByRole("checkbox", { name: /I agree to share/ }).check();
  await button(page, "Submit registration").click();
  await expect(page.getByRole("heading", { name: "Awaiting organizer review" })).toBeVisible();
  await page.goto("/organizers");
  await page
    .getByRole("article")
    .filter({ hasText: name })
    .getByRole("link", { name: "Registrations", exact: true })
    .click();
  await page.getByRole("checkbox", { name: "Select Tournament Tester" }).check();
  await checkDialog(page);
  await button(page, "Accept selected (1)").click();
  await button(page, "Publish to roster").click();
  await expect(page.getByText("1 entry added to the published roster.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "0 pending" })).toBeVisible();
  await button(page, "Go to roster").click();
  await expect(button(page, "Edit Tournament Tester")).toBeVisible();
  const live = await (await request.get(api)).json();
  expect(live.participants).toMatchObject([{ name: "Tournament Tester", confirmed: true }]);
  await page.goto("/tournaments/" + slug);
  await button(page, "My entry").click();
  await expect(page.getByRole("heading", { name: "Entry accepted" })).toBeVisible();
  await expect(button(page, "Withdraw entry")).toHaveCount(0);
});

test("doubles registration uses full teams, entry keys stay separate from reviewer keys and expired links close", async ({
  page,
  request,
}, info) => {
  const slug = "entry-doubles-" + info.project.name;
  const owner = "db".repeat(32);
  const data = {
    slug,
    name: "Doubles " + info.project.name,
    game: "aoe2",
    organizerSlug: "rivers",
    organizers: ["Rivers"],
    qualificationModel: "mixed",
    summary: "Open doubles applications for the community.",
    teamSize: 2,
    startDate: "2091-02-02",
    endDate: "2091-02-03",
    registration: { mode: "openbracket", deadline: "2091-02-01T17:00:00Z" },
  };
  const api = "/api/v1/tournaments/" + slug;
  const headers = { "X-OpenBracket-Edit-Key": owner };
  expect((await request.post("/api/v1/tournaments", { data, headers })).status()).toBe(201);
  await page.goto("/tournaments/" + slug);
  await button(page, "Register a team").click();
  await input(page, "Team name").fill("Team Test");
  await input(page, "Captain").fill("Alex");
  await input(page, "Player 2").fill("Robin");
  await page.getByRole("checkbox", { name: /permission from everyone/ }).check();
  await button(page, "Submit registration").click();
  const key = await input(page, "Your registration key").inputValue();
  await page.goto("/studio/" + slug + "?tool=registrations");
  await input(page, "Private edit key").fill(key);
  await button(page, "Open registrations").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await input(page, "Private edit key").fill(owner);
  await button(page, "Open registrations").click();
  await expect(page.getByText("Alex · Captain")).toBeVisible();
  await page.getByRole("checkbox", { name: "Select Team Test" }).check();
  await button(page, "Decline").click();
  await button(page, "Confirm decline").click();
  await expect(page.getByText("1 entry declined.")).toBeVisible();
  const external = { mode: "external", deadline: "2091-02-01T17:00:00Z", url: "https://example.org/sign-up" };
  expect((await request.patch(api, { headers, data: { registration: external } })).ok()).toBe(true);
  await page.goto("/tournaments/" + slug);
  await expect(page.getByRole("link", { name: "Register a team on example.org" })).toHaveAttribute(
    "href",
    external.url,
  );
  await button(page, "My entry").click();
  await expect(page.getByRole("heading", { name: "Entry declined" })).toBeVisible();
  expect(
    (
      await request.patch(api, {
        headers,
        data: { registration: { ...external, deadline: "2020-01-01T00:00:00Z" } },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await expect(page.getByText("Registration closed")).toBeVisible();
  await expect(page.getByRole("link", { name: "Register a team on example.org" })).toHaveCount(0);
});
test("broadcast blocks and planned series stay in sync as the bracket changes", async ({
  page,
  request,
}, info) => {
  const name = "Broadcast Cup " + info.project.name,
    slug = "broadcast-cup-" + info.project.name;
  await basics(page, name);
  await next(page, "Format & prizes");
  await input(page, "Field size").fill("4");
  await next(page, "Participants");
  await button(page, "Paste list").click();
  await input(page, "One player or team per line").fill("Robin\nMorgan\nLee\nDana");
  await button(page, "Add 4 entrants").click();
  await next(page, "Schedule");
  await button(page, "Paste schedule").click();
  const dialog = page.getByRole("dialog");
  await input(page, "Schedule rows").fill("Title,Start,End,Channel\nOpening,2027-05-01 14:30,15:00,ClubMain");
  await checkDialog(page);
  await button(page, "Add 1 broadcast").click();
  await expect(input(page, "Starts")).toHaveValue("2027-05-01T14:30");
  await button(page, "Create a draw first").click();
  await button(page, "Generate draw").click();
  await button(page, "Schedule matches").click();
  await expect(input(page, "First start")).toHaveValue("2027-05-01T15:00");
  await input(page, "Concurrent matches").fill("2");
  await input(page, "Streams (optional)").fill("ClubMain\nClubMain");
  await expect(button(page, "Schedule 0 matches")).toBeDisabled();
  await input(page, "Streams (optional)").fill("ClubMain\nClubB");
  await expect(dialog.getByText(/2027-05-01 16:45/)).toBeVisible();
  await checkDialog(page);
  await button(page, "Schedule 3 matches").click();
  await expect(page.getByText(/3 matches scheduled/)).toBeVisible();
  await button(page, "Undo").click();
  await expect(button(page, "Schedule matches")).toBeVisible();
  await button(page, "Redo").click();
  await button(page, "Add game to Robin in R1-1").click();
  await button(page, "Add game to Robin in R1-1").click();
  await button(page, "Finish match R1-1").click();
  await button(page, "Move broadcasts").click();
  await input(page, "Starting at or after").fill("2027-05-01T16:45");
  await input(page, "Shift in minutes").fill("20");
  await expect(dialog.getByText(/2027-05-01 17:05/)).toBeVisible();
  await checkDialog(page);
  await button(page, "Move 1 broadcast").click();
  await button(page, "Preview").click();
  await page.getByRole("tab", { name: "Schedule" }).click();
  const schedule = page.getByRole("tabpanel", { name: "Schedule" });
  await expect(schedule.getByText(/Robin vs Winner/)).toBeVisible();
  await expect(schedule.getByText("Opening", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await button(page, "Review & publish").click();
  await expect(page.getByText("4 broadcast slots", { exact: true })).toBeVisible();
  await button(page, "Publish tournament").click();
  await expect(page.getByRole("heading", { name: "Tournament published" })).toBeVisible();
  const file = await request.get("/api/v1/tournaments/" + slug + "/ical");
  expect(file.ok()).toBe(true);
  const calendar = (await file.text()).replace(/\r\n /g, "");
  expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(4);
  expect(calendar).toContain("DTSTART:20270501T170500Z");
  expect(calendar).toContain("LOCATION:https://twitch.tv/clubb");
  expect(calendar).toContain("#results/R2-1");
  await page.getByRole("link", { name: "View tournament", exact: true }).click();
  await page.getByRole("tab", { name: "Schedule", exact: true }).click();
  await schedule.getByRole("button", { name: "Europe/Prague" }).click();
  await expect(schedule.getByText("19:05 – 20:35", { exact: true })).toBeVisible();
  await noOverflow(page);
  const { AxeBuilder } = await import("@axe-core/playwright");
  const { violations } = await new AxeBuilder({ page })
    .include('[role="tabpanel"]:not([hidden])')
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes[0]?.html])).toEqual([]);
  await schedule.getByRole("link", { name: "View match R2-1" }).click();
  await expect(page).toHaveURL(/#results\/R2-1$/);
  await expect(input(page, "Match status")).toHaveValue("selected");
  await expect(page.getByRole("tabpanel", { name: "Matches" }).locator("details[open]")).toHaveCount(1);
  await noOverflow(page);
});

test("hosts can compare real format timings and draft a summary without touching a draw", async ({ page }) => {
  await page.goto("/organizers");
  await page.getByRole("link", { name: /Compare formats/ }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a tournament format" });
  await expect(dialog).toBeVisible();
  await input(page, "Players").fill("5");
  await input(page, "Minutes per series").fill("60");
  await expect(dialog.getByText("4 series · 3 slots", { exact: true })).toBeVisible();
  await input(page, "Players").fill("24");
  await expect(dialog.getByRole("radio", { name: /Round robin/ })).toBeDisabled();
  await input(page, "Players").fill("8");
  await dialog.getByText("Groups + playoffs", { exact: true }).first().click();
  await expect(dialog.getByRole("radio", { name: /Groups \+ playoffs.*15 series · 8 slots/ })).toBeChecked();
  await checkDialog(page);
  await button(page, "Use this format").click();
  await input(page, "Tournament name").fill("Lake Tournament");
  await input(page, "Organizer").fill("Harbor League");
  await button(page, "Draft from event details").click();
  await expect(input(page, "Summary")).toHaveValue(/Harbor League, Lake Tournament.*8 players.*group stage/);
  await input(page, "Start date").fill("2027-01-03");
  await next(page, "Format & prizes");
  await expect(input(page, "Field size")).toHaveValue("8");
  await expect(input(page, "Tournament format")).toHaveValue("groups-playoffs");
  await button(page, "Compare formats and playing time").click();
  await input(page, "Players").fill("2");
  await expect(button(page, "Use this format")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(input(page, "Field size")).toHaveValue("8");
});

test("hosts preview and undo protected rating seeds without mixing ladder and archive profiles", async ({
  page,
}) => {
  await basics(page, "Winter seeds");
  await next(page, "Format & prizes");
  await next(page, "Participants");
  await expect(page.getByRole("combobox", { name: "Add from the AoE2 directory" })).toBeVisible();
  await button(page, "Paste list").click();
  await input(page, "Match unique tournament names and aliases").check();
  await input(page, "One player or team per line").fill("Newcomer 120\nYo\nTheViper\nHera");
  await button(page, "Add 4 entrants").click();
  await page.getByRole("button", { name: /Add from ranked ladders/ }).click();
  const picker = page.getByRole("dialog", { name: "Add ranked players" });
  await picker.getByLabel("Find a ranked player").fill("#199325");
  await picker.getByRole("button", { name: /DE #199325/ }).click();
  await picker.getByRole("button", { name: "Add 1 player" }).click();
  await button(page, "Seeding tools").click();
  const dialog = page.getByRole("dialog", { name: "Seed the field" });
  const names = dialog.getByRole("rowheader");
  await input(page, "Protect top seeds").fill("1");
  await button(page, "Shuffle again").click();
  await expect(names.first()).toHaveText("Newcomer 120");
  await input(page, "Seeding method").selectOption("ladder");
  await expect(dialog.getByText(/1 rated · 3 unranked · 1 protected/)).toBeVisible();
  await input(page, "Seeding method").selectOption("elo");
  await expect(dialog.getByText(/3 rated · 1 unranked · 1 protected/)).toBeVisible();
  await expect(names.nth(1)).toHaveText("Hera");
  await checkDialog(page);
  await button(page, "Apply seeds").click();
  const people = page.locator(".st-person");
  await expect(people.nth(1)).toContainText("Hera");
  await button(page, "Undo").click();
  await expect(people.nth(1)).toContainText(/Yo/);
  await button(page, "Redo").click();
  await expect(people.nth(1)).toContainText("Hera");
  await noOverflow(page);
});

test("a host publishes a lobby guide, keeps the map pool valid and opens the pairing draft", async ({
  page,
  request,
}, info) => {
  const slug = "lobby-cup-" + info.project.name;
  await basics(page, "Lobby Cup " + info.project.name);
  await next(page, "Format & prizes");
  await input(page, "Field size").fill("4");
  await button(page, "Set lobby & draft rules").click();
  await input(page, "Map selection").selectOption("Draft");
  await input(page, "Map bans per side").selectOption("1");
  await input(page, "Civilization selection").selectOption("Draft");
  await input(page, "Civilization bans per side").selectOption("1");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("at least 5 maps");
  await button(page, "Apply player guide").click();
  await page.getByText("Paste a pool link or map names").click();
  await input(page, "Map pool link or list").fill(
    "Arabia, Arena, Four Lakes, Hideout, Islands, Nomad, MegaRandom",
  );
  await button(page, "Add 7 maps").click();
  await button(page, "Edit guide").click();
  await input(page, "Opening map").selectOption("Arabia");
  await button(page, "Apply player guide").click();
  await page.reload();
  await expect(button(page, "Edit guide")).toBeVisible();
  await next(page, "Participants");
  await button(page, "Paste list").click();
  await input(page, "One player or team per line").fill(
    "Delta Player\nRiver Player\nSouth Player\nLake Player",
  );
  await button(page, "Add 4 entrants").click();
  await next(page, "Schedule");
  await next(page, "Bracket & scores");
  await button(page, "Generate draw").click();
  await button(page, "Preview").click();
  await page.getByRole("tab", { name: "Maps & Rules" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Player guide" })).toBeVisible();
  await page.keyboard.press("Escape");
  await button(page, "Review & publish").click();
  await button(page, "Publish tournament").click();
  const key = await input(page, "Private edit key").inputValue();
  const headers = { "X-OpenBracket-Edit-Key": key };
  await page.getByRole("link", { name: "View tournament" }).click();
  await page.getByRole("link", { name: /Player guide & lobby settings/ }).click();
  await expect(page.getByText(/Start on Arabia. 1 ban per side/)).toBeVisible();
  const file = page.waitForEvent("download");
  await button(page, "Save text").click();
  const guide = await readFile(await (await file).path(), "utf8");
  expect(guide).toContain("Game mode · Random Map");
  expect(guide).not.toContain(key);
  await page.getByRole("region", { name: "Player guide" }).getByRole("link", { name: "Matches" }).click();
  await page
    .getByRole("tabpanel", { name: "Matches" })
    .locator("summary")
    .filter({ hasText: "Delta Player" })
    .first()
    .click();
  await page
    .getByRole("link", { name: /Draft for this match/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Lake Player bans a map" })).toBeVisible();
  await button(page, "Ban Islands").click();
  await noOverflow(page);
  const api = "/api/v1/tournaments/" + slug;
  const snapshot = await (await request.get(api)).json();
  expect(snapshot.matchRules.opener).toBe("Arabia");
  expect(snapshot.links.matchRules).toBeUndefined();
  expect(
    (await request.patch(api, { headers, data: { mapPool: snapshot.mapPool.slice(0, 6) } })).status(),
  ).toBe(400);
  const maps = [...snapshot.mapPool].reverse();
  expect((await request.patch(api, { headers, data: { mapPool: maps } })).status()).toBe(200);
  await page.reload();
  await expect(page.locator("main").getByRole("alert")).toContainText("pool or rules changed");
  expect((await request.patch(api, { headers, data: { matchRules: null } })).status()).toBe(200);
  expect((await (await request.get(api)).json()).matchRules).toBeUndefined();
});
test("reference notes recover drafts, preserve sources through review and honor a removal", async ({
  page,
  request,
}, info) => {
  test.setTimeout(60_000);
  const target = info.project.name === "mobile" ? "/maps/arabia" : "/games/aoe2/civilizations/britons";
  const api = "/api/v1/contributions/pages?page=" + encodeURIComponent(target);
  const snapshot = async () => await (await request.get(api)).json();
  const text = "Historical context for the opening week of the " + info.project.name + " competition.";
  const reason = "Additional context verified by " + info.project.name;
  const { AxeBuilder } = await import("@axe-core/playwright");
  async function check() {
    await noOverflow(page);
    const { violations } = await new AxeBuilder({ page })
      .include("main")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => [v.id, v.nodes[0]?.html.slice(0, 160)])).toEqual([]);
  }
  async function review(remove = false) {
    await button(page, "Review changes").click();
    await expect(page.getByRole("heading", { name: "Review your changes" })).toBeVisible();
    await expect(button(page, "Send for review")).toBeDisabled();
    await page.getByRole("checkbox", { name: /checked the sources/i }).check();
    await button(page, "Send for review").click();
    await expect(page.getByRole("heading", { name: "Page note submitted" })).toBeVisible();
    await page.getByRole("link", { name: "Check status" }).click();
    await expect(page.getByRole("heading", { name: "Awaiting review" })).toBeVisible();
    const receipt = page.url();
    expect((await snapshot()).note?.text ?? null).toBe(remove ? text : null);
    await page.goto("/studio/review");
    await input(page, "Editor key").fill(process.env.OPENBRACKET_EDITOR_KEY!);
    await button(page, "Open inbox").click();
    const item = page.getByRole("article").filter({ hasText: reason });
    await item.getByRole("button", { name: "Compare note" }).click();
    await expect(item.getByText(text, { exact: true })).toBeVisible();
    const decision = item.getByRole("button", {
      name: remove ? "Approve removal" : "Approve and publish note",
    });
    await expect(decision).toBeDisabled();
    await item.getByRole("checkbox").check();
    if (!remove) await check();
    await decision.click();
    await expect(page.getByText("Page updated.", { exact: false })).toBeVisible();
    await page.goto(receipt);
    await page.getByRole("link", { name: "View updated page" }).click();
    await expect(page).toHaveURL(new RegExp(target + "#community-notes$"));
  }
  await page.goto(target + "#community-notes");
  await page.getByRole("link", { name: "Add a sourced note" }).click();
  await input(page, "Public text").fill(text);
  await page.reload();
  await expect(input(page, "Public text")).toHaveValue(text);
  await input(page, "Source 1").fill("https://example.org/news");
  await button(page, "Add source").click();
  await input(page, "Source 2").fill("https://example.org/archive");
  await page.getByLabel("Reason for the change").fill(reason);
  await check();
  await review();
  const notes = page.locator("#community-notes");
  await expect(notes.getByText(text)).toBeVisible();
  await expect(notes.getByRole("link", { name: "2. example.org" })).toHaveAttribute(
    "href",
    "https://example.org/archive",
  );
  await expect(notes.getByText(reason)).toHaveCount(0);
  await notes.getByRole("link", { name: "Edit note" }).click();
  await expect(input(page, "Public text")).toHaveValue(text);
  await button(page, "Request removal").click();
  await page.getByLabel("Removal source").fill("https://example.org/retracted");
  await page.getByLabel("Reason for the change").fill(reason + " removal");
  await review(true);
  await expect(notes.getByRole("link", { name: "Add a sourced note" })).toBeVisible();
  expect(await snapshot()).toMatchObject({ note: null, version: 2 });
});

test("replacing tournament access preserves an unfinished edit and works after a lost response", async ({
  page,
  request,
}, info) => {
  const slug = "handoff-" + info.project.name;
  const title = "Harbor series " + info.project.name;
  const key = "73".repeat(32);
  const api = "/api/v1/tournaments/" + slug;
  const data = {
    slug,
    name: title,
    game: "aoe2",
    organizerSlug: "rivers",
    organizers: ["Rivers"],
    summary: "Two regions play an invitational.",
    startDate: "2091-01-02",
    endDate: "2091-01-03",
  };
  const old = { "X-OpenBracket-Edit-Key": key };
  expect((await request.post("/api/v1/tournaments", { data, headers: old })).status()).toBe(201);
  await page.goto("/studio/" + slug);
  await input(page, "Tournament name").fill(title + " Finals");
  if (!(await button(page, "Edit access").isVisible()))
    await page.getByRole("button", { name: /Step 1 of 6/ }).click();
  await button(page, "Edit access").click();
  await input(page, "Current edit key").fill(key);
  await button(page, "Check access").click();
  await button(page, "Prepare new key").click();
  const next = await input(page, "New edit key").inputValue();
  expect(next.length).toBe(64);
  expect(next === key).toBe(false);
  await expect(button(page, "Activate new key")).toBeDisabled();
  await page.getByRole("checkbox", { name: "Remember the new key on this device" }).check();
  await page.getByRole("checkbox", { name: /I saved the new key/ }).check();
  await checkDialog(page);
  if (info.project.name === "mobile")
    await page.route("**" + api + "/access", async (route) => {
      if (route.request().method() === "PATCH") {
        await route.fetch();
        await route.abort("failed");
      } else await route.continue();
    });
  await button(page, "Activate new key").click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("The new key is active");
  await button(page, "Done").click();
  expect((await request.get(api + "/access", { headers: old })).status()).toBe(403);
  expect((await request.get(api + "/access", { headers: { "X-OpenBracket-Edit-Key": next } })).status()).toBe(
    200,
  );
  expect(page.url().includes(next)).toBe(false);
  await expect(input(page, "Tournament name")).toHaveValue(title + " Finals");
  await button(page, "Review & publish").click();
  expect((await input(page, "Tournament edit key").inputValue()) === next).toBe(true);
  await button(page, "Publish changes").click();
  await expect(page.getByRole("heading", { name: "Changes published" })).toBeVisible();
  const result = await (await request.get(api)).text();
  expect(result.includes(next)).toBe(false);
  expect(result.includes(title + " Finals")).toBe(true);
  await page.goto("/organizers");
  await page.getByRole("article").filter({ hasText: title }).getByRole("link", { name: "Edit access" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await button(page, "Forget key on this device").click();
  await expect(input(page, "Current edit key")).toBeEmpty();
  expect((await request.get(api + "/access", { headers: { "X-OpenBracket-Edit-Key": next } })).status()).toBe(
    200,
  );
});

test("only a reviewer can give a previously open event an owner", async ({ page, request }, info) => {
  const slug = "assign-" + info.project.name;
  const api = "/api/v1/tournaments/" + slug;
  const data = {
    slug,
    name: "Owner assignment " + info.project.name,
    game: "aoe2",
    organizerSlug: "rivers",
    organizers: ["Rivers"],
    summary: "Two regions play an invitational.",
    startDate: "2091-01-02",
    endDate: "2091-01-03",
  };
  expect((await request.post("/api/v1/tournaments", { data })).status()).toBe(201);
  await page.goto("/studio/" + slug + "?tool=key");
  await input(page, "Reviewer key").fill("invalid");
  await button(page, "Check access").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await input(page, "Reviewer key").fill(process.env.OPENBRACKET_EDITOR_KEY!);
  await button(page, "Check access").click();
  await button(page, "Prepare new key").click();
  const next = await input(page, "New edit key").inputValue();
  await expect(page.getByRole("checkbox", { name: "Remember the new key on this device" })).not.toBeChecked();
  await page.getByRole("checkbox", { name: /I saved the new key/ }).check();
  await button(page, "Activate new key").click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("The new key is active");
  const values = await page.evaluate(() => JSON.stringify(localStorage));
  expect(values.includes(next) || values.includes(process.env.OPENBRACKET_EDITOR_KEY!)).toBe(false);
  expect((await request.patch(api, { data: { summary: "An unapproved edit." } })).status()).toBe(403);
  expect((await request.get(api + "/access", { headers: { "X-OpenBracket-Edit-Key": next } })).status()).toBe(
    200,
  );
});

test("reviewers can filter, continue a busy inbox and lock it without keeping the credential", async ({
  page,
  request,
}, info) => {
  const prefix = "Queue " + info.project.name + " ";
  const ids: string[] = [];
  const endpoint = "/api/v1/corrections";
  const editor = process.env.OPENBRACKET_EDITOR_KEY!;
  try {
    for (let i = 1; i <= 13; i++) {
      const row = await request.post(endpoint, {
        data: {
          category: "Map",
          subject: prefix + i,
          change: "Verify this map name.",
          evidence: "https://example.org/maps",
        },
      });
      expect(row.status()).toBe(202);
      ids.push((await row.json()).id);
    }
    await page.goto("/studio/review");
    await input(page, "Editor key").fill(editor);
    await button(page, "Open inbox").click();
    await page.getByLabel("Change type").selectOption("profile");
    await page.getByLabel("Page category").selectOption("Map");
    await input(page, "Search submissions").fill(prefix);
    await button(page, "Search").click();
    await expect(page.getByText("No pending submissions match these filters")).toBeVisible();
    await page.getByLabel("Change type").selectOption("report");
    await button(page, "Search").click();
    await expect(page.getByRole("article")).toHaveCount(12);
    await button(page, "Mark resolved").first().click();
    await expect(page.getByRole("article")).toHaveCount(11);
    await button(page, "Load more submissions").click();
    await expect(page.getByRole("article")).toHaveCount(12);
    await expect(button(page, "Load more submissions")).toHaveCount(0);
    await expect(page.getByRole("article").last().getByRole("heading")).toBeFocused();
    await noOverflow(page);
    const { AxeBuilder } = await import("@axe-core/playwright");
    const { violations } = await new AxeBuilder({ page })
      .include("main")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
    await input(page, "Search submissions").fill(ids[8].slice(0, 12));
    await button(page, "Search").click();
    await expect(page.getByRole("article")).toHaveCount(1);
    await expect(page.getByRole("heading", { name: prefix + 9, exact: true })).toBeVisible();
    await button(page, "Lock inbox").click();
    await expect(page.getByRole("article")).toHaveCount(0);
    await expect(input(page, "Editor key")).toHaveValue("");
    expect(
      await page.evaluate(
        (secret) =>
          [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].some((x) =>
            x.includes(secret),
          ),
        editor,
      ),
    ).toBe(false);
  } finally {
    for (const id of ids)
      await request.patch(endpoint, {
        headers: { Authorization: "Bearer " + editor },
        data: { id, status: "declined" },
      });
  }
});
test("quick setup restores a roster in this tab, shows real pairings and creates an editable private draw", async ({
  page,
  request,
}, info) => {
  const name = "Valley Duel " + info.project.name;
  const slug = "valley-duel-" + info.project.name;
  await page.goto("/organizers");
  await page
    .getByRole("link", { name: /AoE2 quick setup/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog", { name: "AoE2 quick setup" });
  const field = (label: string) => dialog.getByLabel(label, { exact: true });
  await dialog.getByRole("button", { name: "Review draft" }).click();
  await expect(field("Tournament name")).toBeFocused();
  await field("Tournament name").fill(name);
  await field("Organizer").fill("River Club");
  await field("First day").fill("2027-05-01");
  await field("Start time · UTC").fill("17:30");
  await dialog.getByText("Paste roster", { exact: true }).click();
  await field("Confirmed players").fill("Hazel\nJune\nRowan\nHazel");
  await button(page, "Review draft").click();
  await expect(dialog.getByText(/Check the repeated name/)).toBeVisible();
  await field("Confirmed players").fill("Hazel\nJune\nRowan\nSage");
  await expect(dialog.getByText("4 players · 3 series")).toBeVisible();
  await page.reload();
  await expect(dialog.getByText("Recovered your setup from this tab.")).toBeVisible();
  await expect(field("Confirmed players")).toHaveValue("Hazel\nJune\nRowan\nSage");
  await expect(dialog.getByText("Sage", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "Paste roster" })).toBeChecked();
  const { AxeBuilder } = await import("@axe-core/playwright");
  const { violations } = await new AxeBuilder({ page })
    .include("dialog[open]")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await button(page, "Review draft").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Review & publish" })).toBeVisible();
  await expect(page).toHaveURL(/[?]draft=/);
  await expect(button(page, "Publish tournament")).toBeEnabled();
  expect(await page.evaluate(() => sessionStorage.getItem("openbracket:quick:1"))).toBeNull();
  const api = "/api/v1/tournaments/" + slug;
  expect((await request.get(api)).status()).toBe(404);
  await button(page, "Undo").click();
  await expect(input(page, "Tournament name")).toHaveValue("");
  await button(page, "Redo").click();
  await expect(button(page, "Publish tournament")).toBeEnabled();
  await page.reload();
  await expect(button(page, "Publish tournament")).toBeEnabled();
  await button(page, "Publish tournament").click();
  await expect(page.getByRole("heading", { name: "Tournament published" })).toBeVisible();
  const saved = (await (await request.get(api + "?editing=1")).json()).tournament;
  expect(saved.bracket[0].matches[0].entrantA.label).toBe("Hazel");
  expect(saved.bracket[0].matches[0].entrantB.label).toBe("Sage");
  expect(saved.mapPool).toHaveLength(7);
  expect(saved.schedule[0].startsAt).toBe("2027-05-01T17:30:00Z");
});

test("quick setup can prepare sign-ups separately from an existing draft", async ({ page }) => {
  await basics(page, "Existing Club Page");
  await expect(page).toHaveURL(/[?]draft=/);
  const original = page.url();
  await page.getByRole("link", { name: /Start a new event with quick setup/ }).click();
  const dialog = page.getByRole("dialog", { name: "AoE2 quick setup" });
  const field = (label: string) => dialog.getByLabel(label, { exact: true });
  await field("Tournament name").fill("Duo league");
  await field("Organizer").fill("River Club");
  await field("First day").fill("2027-08-03");
  await field("Players per side").selectOption("2");
  await field("Format").selectOption("round-robin");
  await dialog.getByText("Open sign-ups", { exact: true }).click();
  await field("Number of teams").fill("6");
  await field("Close sign-ups · UTC").fill("2027-08-03T12:00");
  await expect(dialog.getByText("6 teams · 15 series")).toBeVisible();
  await button(page, "Review draft").click();
  await expect(button(page, "Publish tournament")).toBeEnabled();
  await expect(page).toHaveURL(/[?]draft=/);
  expect(page.url()).not.toBe(original);
  await page.goto(original);
  await expect(input(page, "Tournament name")).toHaveValue("Existing Club Page");
});
test("coverage links a one-final event to the missing source rounds without changing the saved final", async ({
  page,
  request,
}, info) => {
  const name = "Autumn archive " + info.project.name;
  const slug = "autumn-archive-" + info.project.name;
  const catalog = await (await request.get("/api/v1/aoe2/catalog")).json();
  const event = catalog.events.find((e: { id: number }) => e.id === 915);
  const participants = event.roster.map((id: number) => ({
    id: "elo-" + id,
    confirmed: true,
    name: catalog.players.find((p: { id: number }) => p.id === id).name,
    profileUrl: "/games/aoe2/players/" + id,
  }));
  const match = {
    id: "GF-1",
    roundId: "final",
    order: 0,
    bestOf: 9,
    scheduledAt: "2026-11-29T15:00:00Z",
    status: "completed",
    entrantA: { label: "Hera", score: 5, winner: true },
    entrantB: { label: "Sebastian", score: 4 },
    note: "Recorded in Hamburg.",
  };
  const data = {
    name,
    slug,
    organizerSlug: "rivers",
    organizers: ["Rivers"],
    game: "aoe2",
    participantCount: 8,
    summary: "A final with a full source table.",
    startDate: event.start,
    endDate: event.end,
    prizePoolUsd: 50000,
    status: "completed",
    format: "double-elimination",
    links: { aoeEloUrl: "https://aoe-elo.com" + event.path },
    participants,
    bracket: [{ id: "final", title: "Grand Final", bestOf: 9, matches: [match] }],
  };
  expect((await request.post("/api/v1/tournaments", { data })).status()).toBe(201);
  await page.goto("/games/aoe2/coverage");
  const row = page.locator("details").filter({ hasText: name });
  await row.locator("summary").click();
  await expect(row.getByText("1 vs 14 series")).toBeVisible();
  await expect(row.getByText(/\$46,000/)).toBeVisible();
  const { AxeBuilder } = await import("@axe-core/playwright");
  const { violations } = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await noOverflow(page);
  await row.getByRole("link", { name: "Review source scores" }).click();
  const dialog = page.getByRole("dialog", { name: "Review source scores" });
  await expect(dialog.getByText(/The dated final matches/)).toBeVisible();
  await dialog.getByLabel("Select all 13 available").check();
  await button(page, "Apply 13 scores").click();
  await expect(page.getByText("14 / 14")).toBeVisible();
  await button(page, "Undo").click();
  await expect(page.getByText("1 / 1")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await button(page, "Redo").click();
  await expect(page.getByText("14 / 14")).toBeVisible();
  const saved = (await (await request.get("/api/v1/tournaments/" + slug + "?editing=1")).json()).tournament;
  expect(saved.bracket).toHaveLength(1);
  expect(saved.bracket[0].matches[0]).toMatchObject(match);
});
test("event-only names stay separate until the organizer explicitly links a profile", async ({
  page,
}, info) => {
  await basics(page, "Separate names " + info.project.name);
  await next(page, "Format & prizes");
  await next(page, "Participants");
  await button(page, "Paste list").click();
  await input(page, "One player or team per line").fill("Hera\nTheViper");
  await expect(input(page, "Match unique tournament names and aliases")).not.toBeChecked();
  await expect(page.getByText(/2 to add · 0 linked/)).toBeVisible();
  await button(page, "Add 2 entrants").click();
  const link = page.getByRole("combobox", { name: "Link a tournament player" });
  const profile = page.getByRole("link", { name: "Tournament profile #28" });
  await button(page, "Edit Hera").click();
  await expect(link).toBeVisible();
  await checkDialog(page);
  await link.fill("Hera");
  await link.press("Enter");
  await expect(profile).toHaveAttribute("href", "/games/aoe2/players/28");
  await button(page, "Save participant").click();
  await button(page, "Edit Hera").click();
  await expect(profile).toBeVisible();
  await button(page, "Unlink profile").click();
  await button(page, "Save participant").click();
  await button(page, "Edit Hera").click();
  await expect(link).toBeVisible();
  await link.fill("Yo");
  await link.press("Enter");
  await expect(page.getByRole("link", { name: "Tournament profile #19" })).toBeVisible();
  await input(page, "Player or team name").fill("Hera");
  await expect(link).toBeVisible();
  await button(page, "Save participant").click();
  await button(page, "Add manually").click();
  await input(page, "Player or team name").fill("Jordan");
  await expect(link).toBeVisible();
  await button(page, "Add participant").click();
  await expect(button(page, "Edit Jordan")).toBeVisible();
  await noOverflow(page);
});
test("confirmed event lineups link just the approved appearance in both directions", async ({ page }, info) => {
  const name = info.project.name === "mobile" ? "uThermal" : "Atrioc";
  const hub = "/games/aoe2",
    label = name + " · The King’s Gauntlet";
  await page.goto("/studio/players/new?name=" + name + "&lineup=kings-gauntlet");
  const check = page.getByRole("checkbox", { name: label, exact: true });
  await expect(check).not.toBeChecked();
  const slug = await page.getByLabel("Player address").inputValue();
  const profile = "/players/" + slug;
  await check.check();
  await page.getByLabel("Biography").fill("Played in The King’s Gauntlet main event.");
  await page.reload();
  await expect(check).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Bonus showmatch 2$/ })).not.toBeChecked();
  await noOverflow(page);
  const { AxeBuilder } = await import("@axe-core/playwright");
  const { violations } = await new AxeBuilder({ page })
    .include("main")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);
  await button(page, "Review changes").click();
  const source = "https://www.esportsearnings.com/tournaments/74348-the-kings-gauntlet";
  await expect(page.getByRole("link", { name: "Verify " + label + " ↗" })).toHaveAttribute("href", source);
  await button(page, "Send for review").click();
  await expect(page.getByRole("heading", { name: "Player profile submitted" })).toBeVisible();
  await page.goto("/studio/review");
  await input(page, "Editor key").fill(process.env.OPENBRACKET_EDITOR_KEY!);
  await button(page, "Open inbox").click();
  await page.getByLabel("Search submissions").fill(name);
  await page.getByLabel("Search submissions").press("Enter");
  const item = page.getByRole("article").filter({ hasText: name });
  await expect(item.getByRole("link", { name: /^Verify / })).toHaveAttribute("href", source);
  await item.getByRole("checkbox").check();
  await item.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByText("Profile published.", { exact: false })).toBeVisible();
  await page.goto(hub + "/players?view=lineups&q=" + name);
  await expect(page.getByRole("link", { name: /^View profile for / })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /^Suggest profile for .*Bonus showmatch 2$/ })).toBeVisible();
  await page.getByRole("link", { name: /^View profile for / }).click();
  await expect(page.getByRole("heading", { name: "Confirmed event lineups" })).toBeVisible();
  await page
    .getByRole("link", { name: /^The King’s Gauntlet/ })
    .first()
    .click();
  await expect(page).toHaveURL(/kings-gauntlet#standings$/);
  await expect(page.locator("#standings ol").getByRole("link", { name, exact: true })).toHaveAttribute(
    "href",
    profile,
  );
  await noOverflow(page);
});
test("public views refresh immediately after a score desk or organizer revision", async ({
  page,
  request,
}, info) => {
  const slug = "published-views-" + info.project.name;
  const api = "/api/v1/tournaments/" + slug;
  const path = "/tournaments/" + slug;
  const headers = { "X-OpenBracket-Edit-Key": "ab".repeat(32) };
  const data = {
    slug,
    name: "Original River Cup",
    game: "aoe2",
    organizerSlug: "rivers",
    organizers: ["Rivers"],
    summary: "Two regions play an invitational.",
    startDate: "2027-01-02",
    endDate: "2027-01-03",
  };
  // On a fresh local D1 database, establish the version triggers before publishing.
  expect((await request.get("/api/v1/tournaments")).ok()).toBe(true);
  await request.get("/");
  expect((await request.post("/api/v1/tournaments", { data, headers })).status()).toBe(201);
  const first = await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(data.name);
  if (process.env.OPENBRACKET_TEST_EDGE) {
    expect(first?.headers()["x-openbracket-render"]).toBe("current");
    await expect
      .poll(async () => (await request.get(path + "?utm_source=calendar")).headers()["x-openbracket-cache"])
      .toBe("hit");
    const head = await request.head(path);
    expect(head.headers()["cache-control"]).toContain("no-store");
    expect(head.headers()["x-openbracket-cache"]).toBe("hit");
    expect(await head.body()).toHaveLength(0);
    expect((await request.get(api + "?editing=1")).headers()["x-openbracket-cache"]).toBeUndefined();
  }
  expect((await request.patch(api, { headers, data: { name: "Updated River Cup" } })).status()).toBe(200);
  const next = await page.reload();
  expect(next?.headers()["x-openbracket-cache"]).toBeUndefined();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Updated River Cup");
  expect((await request.delete(api, { headers })).ok()).toBe(true);
  expect((await request.get(path)).status()).toBe(404);
});
test("score sheet checks a pasted batch, advances the winners, and undoes the entire round", async ({
  page,
  request,
}, info) => {
  const slug = "sheet-open-" + info.project.name;
  await page.goto("/studio?new=1&tool=quick");
  const setup = page.getByRole("dialog", { name: "AoE2 quick setup" });
  await setup.getByLabel("Tournament name", { exact: true }).fill("Sheet Open " + info.project.name);
  await setup.getByLabel("Organizer", { exact: true }).fill("River Club");
  await setup.getByLabel("First day", { exact: true }).fill("2027-05-01");
  await setup.getByText("Paste roster", { exact: true }).click();
  await setup.getByLabel("Confirmed players", { exact: true }).fill("Hazel\nJune\nRowan\nSage");
  await button(page, "Review draft").click();
  await button(page, "Back").click();
  await button(page, "Score sheet").click();
  const dialog = page.getByRole("dialog", { name: "Score sheet" });
  await expect(dialog.getByText("2 matches are ready for scores")).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, "Download blank CSV").click()]);
  const { readFile } = await import("node:fs/promises");
  const text = await readFile(await file.path(), "utf8");
  expect(text).toContain('"Hazel","","","Sage"');
  expect(text).toContain('"June","","","Rowan"');
  await dialog.getByLabel("Open CSV or TSV").setInputFiles({
    name: "series.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(text.replace(',"","",', ',"1","2",')),
  });
  await button(page, "Check results").click();
  await expect(dialog.getByText("1 ready · 0 skipped · 1 blank")).toBeVisible();
  await button(page, "Edit rows").click();
  const field = dialog.getByLabel("Results from your spreadsheet");
  await field.fill("Sage\t1\t2\tHazel\nJune\t0\t2\tRowan\nUnknown\t1\t2\tSage");
  await button(page, "Check results").click();
  await expect(dialog.getByText("2 ready · 1 skipped")).toBeVisible();
  await expect(dialog.getByText("Hazel 2–1 Sage")).toBeVisible();
  await expect(dialog.getByText(/No matching pairing/)).toBeVisible();
  const { AxeBuilder } = await import("@axe-core/playwright");
  const { violations } = await new AxeBuilder({ page })
    .include("dialog[open]")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await button(page, "Apply 2 results").click();
  await expect(page.getByText(/Applied 2 results to your draft/)).toBeVisible();
  await expect(page.getByText("2 / 3", { exact: true })).toBeVisible();
  await button(page, "Undo").click();
  await expect(page.getByText("0 / 3", { exact: true })).toBeVisible();
  await button(page, "Redo").click();
  await expect(page.getByText("2 / 3", { exact: true })).toBeVisible();
  await button(page, "Score sheet").click();
  await expect(dialog.getByText("1 match is ready for scores")).toBeVisible();
  await field.fill("Hazel,3,2,Rowan");
  await button(page, "Check results").click();
  await button(page, "Apply 1 result").click();
  await expect(page.getByText("3 / 3", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("3 / 3", { exact: true })).toBeVisible();
  await noOverflow(page);
  expect((await request.get("/api/v1/tournaments/" + slug)).status()).toBe(404);
});
test("the inbox accepts an autofilled key without an input event, then forgets it on lock", async ({
  page,
}) => {
  await page.goto("/studio/review");
  // A password manager may set the field without an input/change event.
  const key = input(page, "Editor key");
  await key.evaluate((el: HTMLInputElement, value: string) => {
    el.value = value;
  }, process.env.OPENBRACKET_EDITOR_KEY!);
  await button(page, "Open inbox").click();
  await button(page, "Lock inbox").click();
  await expect(key).toHaveValue("");
});
