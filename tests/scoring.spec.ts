import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { quickDraft, emptySetup } from "../src/lib/studio/quick-start";
import { knockout } from "../src/lib/studio/bracket";
import { deskPath, scoreAccessApi, scoreApi } from "../src/lib/studio/scoring";

const controls = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const ownerKey = "8d".repeat(32);
const headers = { "X-OpenBracket-Edit-Key": ownerKey };
const observed = new Map<Page, string[]>();
test.beforeEach(({ page }) => {
  const faults: string[] = [];
  observed.set(page, faults);
  page.on("pageerror", (error) => faults.push(error.message.slice(0, 200)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|status of 4\d\d/.test(m.text()))
      faults.push(m.text().slice(0, 200));
  });
});
test.afterEach(async ({ page }) => {
  expect(observed.get(page)).toEqual([]);
  observed.delete(page);
  await fits(page);
});

async function clean(page: Page, selector = "main") {
  await expect(page.locator(selector).first()).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .include(selector)
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => [n.html.slice(0, 120), n.failureSummary])])).toEqual(
    [],
  );
  await fits(page);
}
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
async function create(request: APIRequestContext, slug: string, today?: string) {
  const participants = ["Ada", "Bo", "Cal", "Dee"].map((name) => ({
    id: name,
    name,
    country: "CZ",
    confirmed: true,
  }));
  const data = {
    slug,
    name: "Autumn invitational",
    game: "aoe2",
    summary: "Four players on Arabia.",
    organizerSlug: "north",
    organizers: ["North"],
    startDate: today ?? "2027-01-02",
    endDate: today ?? "2027-01-03",
    ...(today && { status: "live" }),
    participantCount: 4,
    participants,
    bracket: knockout(participants),
  };
  const response = await request.post("/api/v1/tournaments", { data, headers });
  expect(response.status()).toBe(201);
  return response.json();
}

async function enter(page: Page, slug: string, key: string, role = "score") {
  await page.goto(deskPath(slug));
  await page.getByLabel("Access type").selectOption(role);
  await page
    .getByLabel(role === "owner" ? "Tournament edit key" : "Scorekeeper key", { exact: true })
    .fill(key);
  await controls(page, "Open score desk").click();
  await expect(page.getByRole("heading", { name: "Autumn invitational" })).toBeVisible();
}

test("a host assigns one match, a volunteer logs games, and revocation immediately closes the desk", async ({
  page,
  request,
}, info) => {
  const slug = "desk-access-" + info.project.name;
  await create(request, slug);
  await enter(page, slug, ownerKey, "owner");
  await clean(page);
  await controls(page, "Scorekeepers").click();
  await page.getByLabel("Public display name").fill("Main stage");
  await page.getByLabel("Matches they can score").selectOption("R1-1");
  await page.getByLabel("Access duration").selectOption("4");
  await clean(page, "dialog[open]");
  await controls(page, "Create scorekeeper key").click();
  const key = await page.getByLabel("Scorekeeper key", { exact: true }).inputValue();
  expect(key).toMatch(/^[a-f0-9]{64}$/);
  expect(await page.getByLabel("Desk address", { exact: true }).inputValue()).toMatch(
    /\/studio\/events\/scores\?event=desk-access-/,
  );
  await controls(page, "I’ve saved the key").click();
  await page.keyboard.press("Escape");
  await controls(page, "Leave desk").click();
  await enter(page, slug, key);
  expect(page.url()).not.toContain(key);
  await expect(controls(page, "Scorekeepers")).toHaveCount(0);
  await expect(page.locator("button.desk-match")).toHaveCount(1);
  await page.locator("button.desk-match").click();
  await clean(page, "dialog[open]");
  await controls(page, "Add game log").click();
  await page.getByLabel("Map for game 1").fill("Arabia");
  await controls(page, "Ada won game 1").click();
  await controls(page, "Save game log").click();
  await expect(controls(page, "Add game to Ada")).toBeDisabled();
  await controls(page, "Publish live score").click();
  await expect(page.getByText("Live · Ada 1–0 Dee published.")).toBeVisible();
  await page.locator("button.desk-match").click();
  await controls(page, "Edit game log (1)").click();
  await controls(page, "Add game").click();
  await page.getByLabel("Map for game 2").fill("Arena");
  await controls(page, "Ada won game 2").click();
  await controls(page, "Save game log").click();
  await controls(page, "Review result").click();
  await controls(page, "Confirm final score").click();
  await expect(page.getByText("Final · Ada 2–0 Dee published.")).toBeVisible();
  await expect(page.locator("button.desk-match")).toHaveCount(0);
  const event = (await (await request.get(scoreApi(slug), { headers })).json()).tournament;
  expect(event.bracket[1].matches[0].entrantA.label).toBe("Ada");
  expect(event.bracket[0].matches[0].games.map((g: { map: string }) => g.map)).toEqual(["Arabia", "Arena"]);
  const values = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  expect(values).not.toContain(key);
  const host = await page.context().newPage();
  await enter(host, slug, ownerKey, "owner");
  await controls(host, "Scorekeepers").click();
  host.once("dialog", (dialog) => dialog.accept());
  await controls(host, "Revoke key for Main stage").click();
  await expect(host.getByText(/Active keys · 0/)).toBeVisible();
  await host.close();
  await controls(page, "Refresh").click();
  await expect(page.locator("main").getByRole("alert")).toContainText("current scorekeeper key");
});

test("a parallel update preserves a pending score and conflicting results require a fresh read", async ({
  page,
  request,
}, info) => {
  const slug = "desk-parallel-" + info.project.name;
  const event = await create(request, slug);
  await enter(page, slug, ownerKey, "owner");
  const search = controls(page, "Find a match or round");
  if (await search.isVisible()) await search.click();
  await page.getByLabel("Find a match").fill("Ada");
  await expect(page.locator(".desk-match")).toHaveCount(1);
  await page.locator(".desk-match").click();
  await controls(page, "Add game to Ada").click();
  const other = await request.post(scoreApi(slug), {
    headers,
    data: { stamp: event.updatedAt, matchId: "R1-2", a: 1, b: 0, status: "live" },
  });
  expect(other.status()).toBe(200);
  await controls(page, "Publish live score").click();
  await controls(page, "Keep my score for review").click();
  await controls(page, "Publish live score").click();
  await expect(page.getByText("Live · Ada 1–0 Dee published.")).toBeVisible();
  await controls(page, "Clear filters").click();
  await expect(page.locator(".desk-match").filter({ hasText: "Live" })).toHaveCount(2);
  await page.locator(".desk-match").filter({ hasText: "Ada" }).click();
  await controls(page, "Add game to Dee").click();
  const current = (await (await request.get(scoreApi(slug), { headers })).json()).tournament;
  expect(
    (
      await request.post(scoreApi(slug), {
        headers,
        data: { stamp: current.updatedAt, matchId: "R1-1", a: 2, b: 0, status: "completed" },
      })
    ).status(),
  ).toBe(200);
  await controls(page, "Publish live score").click();
  await expect(page.locator("main").getByRole("alert")).toContainText("The published result changed");
  await expect(controls(page, "Keep my score for review")).toHaveCount(0);
  await controls(page, "Load latest draw").click();
  await expect(
    page
      .locator("article.desk-match")
      .filter({ hasText: "Ada" })
      .filter({ has: page.getByText("Final", { exact: true }) }),
  ).toHaveCount(1);
  const passes = await (await request.get(scoreAccessApi(slug), { headers })).json();
  expect(passes.passes).toEqual([]);
});
test("home separates an ongoing draw from a fresh live score and respects hidden results", async ({
  page,
  request,
}, info) => {
  const slug = "desk-home-" + info.project.name;
  const event = await create(request, slug, new Date().toISOString().slice(0, 10));
  const card = page
    .getByRole("region", { name: "Featured tournaments" })
    .locator('a[href^="/tournaments/' + slug + '"]');
  try {
    await page.goto("/");
    await expect(card).toContainText("Draw · Ada vs Dee");
    await expect(card).not.toContainText("Live");
    const recorded = await request.post(scoreApi(slug), {
      headers,
      data: { stamp: event.updatedAt, matchId: "R1-1", a: 1, b: 0, status: "live" },
    });
    expect(recorded.status()).toBe(200);
    await page.reload();
    await expect(card).toContainText("Live · Ada 1 : 0 Dee");
    await expect(card).toHaveAttribute("href", "/tournaments/" + slug + "#results/R1-1");
    await page.goto("/games/aoe2/schedule");
    await controls(page, "Hide scores").click();
    await page.goto("/");
    await expect(card).toHaveAttribute("href", "/tournaments/" + slug);
    await expect(card).not.toContainText(/Ada|Dee|1 : 0/);
    await clean(page, '[aria-label="Featured tournaments"]');
  } finally {
    await request.delete("/api/v1/tournaments/" + slug, { headers });
  }
});
test("embedded bracket keeps the draw still while tracing players", async ({ page }, info) => {
  await page.goto("/embed/king-of-europe-2027?theme=koe&hideHeader=1");
  const details = page.getByRole("region", { name: "Match details" });
  const player = page.getByRole("button", { name: /Liereyy/ }).first();
  await expect(player).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const position = () => player.evaluate((el) => el.getBoundingClientRect().top + scrollY);
  const start = await position();
  if (info.project.name === "desktop") {
    await player.hover();
    await expect(details).toContainText("R16-1");
    expect(await position()).toBe(start);
    await page.mouse.move(0, 0);
    await expect(details).toContainText("Hover or select");
    expect(await position()).toBe(start);
  }
  await player.click();
  await expect(details.getByRole("button", { name: "Clear selection" })).toBeVisible();
  expect(await position()).toBe(start);
  await details.getByRole("button", { name: "Clear selection" }).click();
  await expect(details).toContainText("Hover or select");
  expect(await position()).toBe(start);
});

test("group navigation finds a team member in a shareable draw and a paged roster", async ({
  page,
  request,
}, info) => {
  const slug = "winter-groups-" + info.project.name;
  const { draft, errors } = quickDraft(
    {
      ...emptySetup,
      name: "Winter Groups",
      slug,
      host: "Valley Club",
      day: "2027-12-01",
      entries: "roster",
      team: "2",
      format: "groups-playoffs",
      roster: Array.from({ length: 32 }, (_, i) =>
        ["Club " + (i + 1), "Léa " + (i + 1), "Ace " + (i + 1)].join(","),
      ).join("\n"),
    },
    Date.now(),
  );
  expect(errors).toEqual({});
  const created = await request.post("/api/v1/tournaments", { headers, data: draft });
  expect(created.status()).toBe(201);
  try {
    await page.goto("/tournaments/" + slug);
    const section = page.getByRole("combobox", { name: "Bracket section" });
    const table = page.getByRole("region", { name: "Standings" });
    await expect(section).toHaveValue("group-1");
    await expect(table).toContainText("Group A");
    await expect(table).not.toContainText("Group B");
    await page.getByRole("searchbox", { name: "Find a player or team" }).fill("lea 2");
    await controls(page, "Léa 2 · Club 2 Group B").click();
    await expect(section).toHaveValue("group-2");
    await expect(table).toContainText("Club 2");
    await expect(page).toHaveURL(/\?draw=group-2&entrant=Club\+2#bracket$/);
    await page.reload();
    await expect(section).toHaveValue("group-2");
    await expect(page.getByText("Pairings for Club 2", { exact: true })).toBeVisible();
    await expect(table.locator('tr[aria-current="true"]')).toContainText("Club 2");
    await controls(page, "Show all pairings").click();
    await expect(page).toHaveURL(/\?draw=group-2#bracket$/);
    await controls(page, "Next bracket section").click();
    await expect(section).toHaveValue("group-3");
    await controls(page, "Previous bracket section").click();
    await expect(section).toHaveValue("group-2");
    await clean(page, '[role="tabpanel"]:not([hidden])');
    await page.getByRole("tab", { name: /^Teams/ }).click();
    const panel = page.getByRole("tabpanel");
    await expect(panel.getByRole("heading", { name: "Club 32", exact: true })).toHaveCount(0);
    await controls(page, "Next page").click();
    await expect(panel.getByRole("heading", { name: "Club 32", exact: true })).toBeVisible();
    await page.getByRole("textbox", { name: "Search the roster" }).fill("lea 23");
    await expect(panel.getByText("1 of 32", { exact: true })).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Club 23", exact: true })).toBeVisible();
    await fits(page);
    await page.goto("/embed/" + slug + "?theme=light&hideHeader=1&draw=group-2");
    await expect(section).toHaveValue("group-2");
    await expect(section).toHaveCSS("color-scheme", "light");
    await controls(page, "Previous bracket section").focus();
    await page.keyboard.press("Tab");
    await expect(section).toBeFocused();
    // The light embed uses its dark gold accent for keyboard focus.
    await expect(section).toHaveCSS("border-top-color", "rgb(122, 84, 8)");
    await expect(section.locator("+ svg")).toHaveCSS("color", "rgb(122, 84, 8)");
    await section.selectOption("all");
    await expect(page.getByText("Showing the full draw")).toBeVisible();
  } finally {
    await request.delete("/api/v1/tournaments/" + slug, { headers });
  }
});
test("practice tournament takes a host from seeds to a final without a key, a request to publish or a saved draft", async ({
  page,
}) => {
  const writes: string[] = [];
  page.on("request", (r) => {
    if (!["GET", "HEAD"].includes(r.method())) writes.push(r.method() + " " + new URL(r.url()).pathname);
  });
  await page.goto("/organizers");
  await page.getByRole("link", { name: /Try a practice tournament/ }).click();
  await expect(page).toHaveURL(/\/studio\/events\/practice$/);
  await expect(page.getByRole("heading", { level: 1, name: "Practice tournament" })).toBeVisible();
  const storage = () => page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]);
  const before = await storage();
  await controls(page, "Move Sage up").click();
  await expect(controls(page, "Move Sage down")).toBeFocused();
  await expect(page.getByRole("list", { name: "Seed order" }).getByRole("listitem").first()).toContainText(
    "Sage",
  );
  await clean(page);
  await controls(page, "Start semifinals").click();
  const dialog = page.getByRole("dialog");
  const add = async (name: string, games: number) => {
    for (let i = 0; i < games; i++) await controls(page, "Add game to " + name).click();
  };
  const settle = async () => {
    await controls(page, "Review result").click();
    await controls(page, "Confirm practice score").click();
    await expect(dialog).toHaveCount(0);
  };
  await controls(page, "Score match Sage vs Willow").click();
  await add("Willow", 1);
  await clean(page, "dialog");
  await controls(page, "Update practice score").click();
  await controls(page, "Update score for Sage vs Willow").click();
  await expect(dialog.getByText("Practice score 0–1")).toBeVisible();
  await add("Willow", 1);
  await settle();
  await expect(page.getByText("Willow advances to the final.")).toBeInViewport();
  await controls(page, "Score semifinal 2").click();
  await add("Hazel", 2);
  await settle();
  await controls(page, "Score match Willow vs Hazel").click();
  await add("Willow", 3);
  await settle();
  const won = page.getByRole("heading", { name: "Willow wins the Valley Cup" });
  await expect(won).toBeVisible();
  await clean(page);
  await controls(page, "Preview tournament page").click();
  await expect(dialog.getByText("Valley Cup · Practice", { exact: true }).first()).toBeVisible();
  await controls(page, "Back to practice").click();
  await controls(page, "Undo last score").click();
  await expect(won).toHaveCount(0);
  await expect(controls(page, "Score the final")).toBeVisible();
  await controls(page, "Start over").click();
  await expect(page.getByRole("list", { name: "Seed order" }).getByRole("listitem").first()).toContainText(
    "Hazel",
  );
  await expect(page.getByRole("link", { name: "Create my tournament" })).toHaveAttribute(
    "href",
    "/studio?new=1&tool=quick",
  );
  await controls(page, "Start semifinals").click();
  await page.reload();
  await expect(controls(page, "Start semifinals")).toBeEnabled();
  expect(await storage()).toEqual(before);
  expect(writes).toEqual([]);
  await page.getByRole("link", { name: "Open score desk", exact: true }).click();
  await expect(page.getByRole("link", { name: "Practice scoring without a key" })).toHaveAttribute(
    "href",
    "/studio/events/practice",
  );
});
