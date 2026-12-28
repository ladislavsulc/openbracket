import { dateLeads } from "../src/lib/aoe2/date-leads";
import { endpoints } from "../src/components/api-docs/examples";
import ladder from "../src/content/aoe2/ladder.json";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const hub = "/games/aoe2";
const faults = new Map<Page, string[]>();

test.beforeEach(async ({ page }) => {
  // Keep the upstream hourly budget independent from local browser QA.
  await page.context().route("**/api/v1/aoe2/feed/*", (route) => route.fulfill({ status: 204 }));
  const errors: string[] = [];
  faults.set(page, errors);
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 250)));
  page.on("console", (message) => {
    if (message.type() === "error" && !/Failed to load resource|status of 4\d\d/.test(message.text())) {
      errors.push(message.text().slice(0, 250));
    }
  });
});

test.afterEach(async ({ page }) => {
  expect(faults.get(page)).toEqual([]);
  faults.delete(page);
  if (!page.isClosed()) await fits(page);
});

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function accessibility(page: Page, selector = "main") {
  const { violations } = await new AxeBuilder({ page })
    .include(selector)
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    violations.map((v) => [v.id, v.nodes.map((node) => [node.html.slice(0, 150), node.failureSummary])]),
  ).toEqual([]);
}

async function filters(page: Page) {
  // A Worker serving a recently edited calendar mounts the explorer after
  // the page loads. Wait for it before deciding whether filters are collapsed.
  const panel = page.locator("#filters");
  await expect(panel).toBeAttached();
  if (!(await panel.isVisible())) await page.getByRole("button", { name: /^Filters/ }).click();
  await expect(panel).toBeVisible();
}

// The arrow has to be inside the field, clear of the value, and clickable
// even when the select is inside a dialog or a wrapped row of filters.
async function checkSelect(field: Locator) {
  await expect(field).toBeEnabled();
  const geometry = await field.evaluate(async (el: HTMLSelectElement) => {
    await document.fonts.ready;
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const arrow = el.parentElement!.querySelector('[data-slot="native-select-icon"]')!;
    const icon = arrow.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const canvas = document.createElement("canvas").getContext("2d")!;
    canvas.font = [style.fontWeight, style.fontSize, style.fontFamily].join(" ");
    const room = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return {
      appearance: style.appearance,
      centered: Math.abs(box.top + box.height / 2 - icon.top - icon.height / 2),
      inset: box.right - icon.right,
      gap: parseFloat(style.paddingRight) - (box.right - icon.left),
      hit: document.elementFromPoint(icon.x + icon.width / 2, icon.y + icon.height / 2) === el,
      remaining: room - canvas.measureText(el.selectedOptions[0].label).width,
    };
  });
  expect(geometry.appearance).toBe("none");
  expect(geometry.centered).toBeLessThan(1);
  expect(geometry.inset).toBeGreaterThanOrEqual(8);
  expect(geometry.gap).toBeGreaterThanOrEqual(5);
  expect(geometry.hit).toBe(true);
  expect(geometry.remaining).toBeGreaterThanOrEqual(-1);
}

test("filter arrows preserve native keyboard selection and high contrast controls", async ({
  page,
}, info) => {
  await page.goto("/?game=aoe2");
  await filters(page);
  const game = page.getByRole("combobox", { name: "Game", exact: true });
  await expect(game).toHaveValue("aoe2");
  await checkSelect(game);
  await game.press("s");
  await expect(game).toHaveValue("sc2");
  await expect(page).toHaveURL(/game=sc2/);
  if (info.project.name === "desktop") {
    await page.emulateMedia({ forcedColors: "active" });
    await expect(game).toHaveCSS("appearance", "auto");
    await expect(page.locator('#filters [data-slot="native-select-icon"]:visible')).toHaveCount(0);
  }
});

test("narrow tournament setup keeps long selected values clear of the chevron", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/studio?new=1&tool=quick");
  const setup = page.getByRole("dialog", { name: "AoE2 quick setup" });
  const format = setup.getByLabel("Format", { exact: true });
  const maps = setup.getByLabel("Map pool", { exact: true });
  await format.selectOption("double-elimination");
  await maps.selectOption("team");
  await expect(format).toHaveValue("double-elimination");
  await checkSelect(format);
  await checkSelect(maps);
});

test("rules and imports have labeled native choices at both field sizes", async ({ page }) => {
  await page.goto("/rules");
  const format = page.getByLabel("Bracket format", { exact: true });
  await checkSelect(format);
  await format.selectOption("double-elimination");
  await expect(format).toHaveValue("double-elimination");
  await page.goto("/import");
  const fallback = page.getByRole("combobox", { name: "Game fallback", exact: true });
  await checkSelect(fallback);
  await fallback.selectOption("cs2");
  await expect(fallback).toHaveValue("cs2");
});

test("the homepage connects the calendar, highlights and all five games", async ({ page }) => {
  await page.goto("/?game=aoe2");
  await expect(page.getByRole("heading", { name: "Tournament brackets" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Explore AoE2" })).toHaveAttribute("href", hub);
  await filters(page);
  await expect(page.getByRole("combobox", { name: "Game" })).toHaveValue("aoe2");
  await page.getByRole("combobox", { name: "Game" }).selectOption("sc2");
  await expect(page).toHaveURL(/game=sc2/);
  await page.getByRole("button", { name: "Cards" }).click();
  await expect(page).toHaveURL(/view=cards/);
  await page.reload();
  await expect(page.getByRole("button", { name: "Cards" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Explore AoE2" }).click();
  await expect(page.getByRole("heading", { name: "Tournament calendar" })).toBeVisible();
  await page.getByText("Subscribe to calendar").click();
  const file = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download .ics file" }).click();
  expect((await file).suggestedFilename()).toContain(".ics");
});

test("global search recovers from missing maps and follows aliases and tech using the keyboard", async ({
  page,
}) => {
  await page.route("**/api/v1/maps", (route) => route.fulfill({ status: 503 }));
  await page.goto("/");
  const search = page.getByRole("button", { name: /Search players, events/ });
  await search.click();
  const dialog = page.getByRole("dialog", { name: "Search OpenBracket" });
  const field = dialog.getByRole("combobox");
  await expect(field).toBeFocused();
  await field.evaluate((el: HTMLInputElement) => {
    el.value = "Mr_Yo";
    el.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertReplacementText", data: el.value }),
    );
  });
  await expect(dialog.getByText("Some results are unavailable.")).toBeVisible();
  await expect(dialog.locator('a[href="/games/aoe2/players/19"]')).toHaveCount(1);
  await field.press("Escape");
  await expect(search).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(field).toBeFocused();
  // Exercise the shortcut with actual keyboard input after the dialog reopens.
  await page.keyboard.type("Barracks");
  await expect(field).toHaveValue("Barracks");
  const item = dialog.getByRole("option", { name: /Barracks/ }).first();
  await expect(item).toHaveAttribute("href", hub + "/tech-tree/building-barracks");
  await accessibility(page, "dialog");
  await field.press("Enter");
  await expect(page.getByRole("heading", { name: "Barracks", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Base values" })).toBeVisible();
});

test("the all-games directory, archive rankings and source links point to the same person", async ({
  page,
}) => {
  await page.goto("/players?q=mr_yo&game=aoe2");
  const link = page.locator('main a[href="/games/aoe2/players/19"]').filter({ hasText: /^Yo$/ });
  await expect(link).toHaveCount(1);
  await link.click();
  await expect(page.getByRole("heading", { name: "Yo", exact: true })).toBeVisible();
  await expect(page.locator('a[href="https://aoe-elo.com/player/19/Yo"]')).toHaveCount(1);
  const players =
    page.viewportSize()!.width < 640
      ? page
          .getByRole("navigation", { name: "Age of Empires II" })
          .getByRole("link", { name: "Players", exact: true })
      : page.getByRole("link", { name: "Players & rankings" });
  await expect(players).toHaveAttribute("href", hub + "/players");
  await players.click();
  const field = page.getByRole("textbox", { name: "Search players, aliases or teams" });
  await field.fill("L_Clan_Shmeker");
  await expect(page).toHaveURL(/q=L_Clan_Shmeker/);
  await expect(page.getByRole("row")).toHaveCount(2);
  await expect(page.locator('main a[href="/games/aoe2/players/1"]')).toHaveCount(1);
  await page.getByRole("button", { name: "Clear search" }).click();
  await filters(page);
  await page.getByRole("combobox", { name: "Country" }).selectOption("CN");
  await expect(page).toHaveURL(/country=CN/);
  await expect(page.locator('main a[href="/games/aoe2/players/19"]')).toHaveCount(1);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByRole("combobox", { name: "Page number" })).toHaveValue("2");
  await page.goBack();
  await expect(page.getByRole("combobox", { name: "Page number" })).toHaveValue("1");
});

test("event search, series details and head to head keep both meetings in the same event", async ({
  page,
}) => {
  await page.goto(hub + "/tournaments?q=Garrison&year=2026");
  await expect(page.getByRole("link", { name: "The Garrison 2026", exact: true })).toHaveCount(1);
  await expect(page.getByRole("textbox", { name: "Search events or players" })).toHaveValue("Garrison");
  await expect(page.getByText("3 tournaments", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "The Garrison 2026", exact: true }).click();
  await page.getByRole("link", { name: "Series archive (14)" }).click();
  await expect(page.getByRole("heading", { name: "Final standings" })).toBeVisible();
  const field = page.getByRole("textbox", { name: "Filter players or rounds" });
  await field.fill("grand final");
  const first = page.locator("main details").filter({ hasText: "Grand Final" }).first();
  await first.locator("summary").click();
  await expect(first.getByText("Pre-series rating and change")).toBeVisible();
  await expect(first.getByText("2588 Elo", { exact: false })).toBeVisible();
  await first.getByRole("link", { name: "Compare players" }).click();
  await expect(page).toHaveURL(/players\/compare\?a=28&b=936/);
  await expect(page.getByText("Series won", { exact: true }).last()).toBeVisible();
  await expect(page.locator("main summary").filter({ hasText: "The Garrison 2026" }).first()).toBeVisible();
  const second = page.getByRole("combobox", { name: "Second player" });
  const options = page.getByRole("listbox", { name: "Second player results" });
  await second.click();
  await expect(options.getByRole("option", { selected: true })).toHaveCount(0);
  await second.press("Enter");
  await expect(page).toHaveURL(/a=28&b=936/);
  await second.press("ArrowDown");
  await expect(options.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await second.press("ArrowUp");
  await expect(options.getByRole("option").last()).toHaveAttribute("aria-selected", "true");
  await second.fill("Mr_Yo");
  await expect(options.getByRole("option", { selected: true })).toHaveAccessibleName(/^Yo\b/);
  await second.press("Enter");
  await expect(page).toHaveURL(/a=28&b=19/);
  await expect(page.getByRole("columnheader", { name: "Yo", exact: true })).toBeVisible();
  await second.focus();
  await second.evaluate((el: HTMLInputElement) => {
    el.value = "Sebastian";
    el.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertReplacementText", data: el.value }),
    );
  });
  await second.press("Enter");
  await expect(page).toHaveURL(/a=28&b=936/);
  await expect(page.getByRole("columnheader", { name: "Sebastian", exact: true })).toBeVisible();
});

test("civilization comparison can be shared, filtered and swapped", async ({ page }) => {
  await page.goto(hub + "/civilizations/compare?a=Mongols&b=Britons");
  const a = page.getByRole("combobox", { name: "First civilization" });
  const b = page.getByRole("combobox", { name: "Second civilization" });
  await expect(a).toHaveValue("Mongols");
  await expect(b).toHaveValue("Britons");
  await page.getByRole("textbox", { name: "Find a unit or upgrade" }).fill("Mangudai");
  await expect(page.getByRole("table").getByRole("link", { name: "Mangudai", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Swap civilizations" }).click();
  await expect(a).toHaveValue("Britons");
  await expect(b).toHaveValue("Mongols");
  await page.reload();
  await expect(a).toHaveValue("Britons");
  await expect(page.getByRole("textbox", { name: "Find a unit or upgrade" })).toHaveValue("Mangudai");
  await accessibility(page);
});

test("a profile only checks the player feed and a broken refresh preserves the checked snapshot", async ({
  page,
}) => {
  const calls: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.includes("/api/v1/aoe2")) calls.push(path);
  });
  await page.route("**/api/v1/aoe2/feed/players", (route) =>
    route.fulfill({ json: { checked: "2030-01-02", rows: [] } }),
  );
  await page.goto(hub + "/players/28");
  const trend = page.getByRole("slider", { name: "Inspect weekly Elo" });
  await expect(trend).toHaveValue("25");
  await trend.press("ArrowLeft");
  await expect(trend).toHaveValue("24");
  await expect(page.getByText("1 week ago", { exact: true })).toBeVisible();
  await expect(page.getByText("Tournament rank", { exact: true })).toBeVisible();
  expect(calls).toContain("/api/v1/aoe2/feed/players");
  expect(calls).not.toContain("/api/v1/aoe2/catalog");
  expect(calls).not.toContain("/api/v1/aoe2/feed/tournaments");
  await accessibility(page);
});

test("ranked ladders only download on demand and a profile stays attached to its DE ID", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/aoe2/ladder/")) calls.push(new URL(r.url()).pathname);
  });
  await page.goto(hub + "/ladder");
  const field = page.getByRole("textbox", { name: "Search handle or profile ID" });
  await expect(field).toBeEnabled();
  await expect(page.getByRole("row")).toHaveCount(26);
  expect(calls).toEqual([]);
  await field.fill("#199325");
  await expect(page.getByText("1 account", { exact: true })).toBeVisible();
  expect(calls).toEqual(["/aoe2/ladder/rm_1v1.bin"]);
  await page.getByRole("button", { name: /#199325/ }).click();
  await expect(page).toHaveURL(/profile=199325/);
  const card = page.getByRole("region", { name: "Ranked account" });
  await expect(card.getByRole("link", { name: "AoE II Companion" })).toHaveAttribute(
    "href",
    "https://www.aoe2companion.com/players/199325",
  );
  await page.reload();
  await expect(card.getByText(/DE #199325/)).toBeVisible();
  await accessibility(page);
  await page.getByRole("button", { name: "Close ranked profile" }).click();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("combobox", { name: "Ranked ladder" }).selectOption("rm_team");
  await page.getByRole("spinbutton", { name: "Page number" }).fill("200");
  await page.getByRole("button", { name: "Go to page" }).click();
  await expect(page.getByRole("cell", { name: "4,976", exact: true }).first()).toBeVisible();
  await expect(page).toHaveURL(/page=200/);
  expect(calls).toContain("/aoe2/ladder/rm_team.bin");
  await filters(page);
  await page.getByRole("combobox", { name: "Country", exact: true }).selectOption("CZ");
  await expect(page).toHaveURL(/country=CZ/);
  await expect(page.getByRole("row").nth(1).getByRole("img", { name: /Czech/ })).toBeVisible();
  await fits(page);
});

test("a shared tournament filter never exposes the wrong links during loading", async ({ page }) => {
  const scripts = Promise.withResolvers<void>();
  const catalog = Promise.withResolvers<void>();
  let attempts = 0;
  await page.route("**/_next/static/**", async (route) => {
    if (route.request().resourceType() === "script") await scripts.promise;
    await route.continue();
  });
  await page.route("**/api/v1/aoe2/catalog", async (route) => {
    await catalog.promise;
    if (attempts++ === 0) return route.fulfill({ status: 503 });
    return route.continue();
  });
  const directory = page.locator("#directory");
  const pending = directory.getByText("Loading filtered tournaments…");
  try {
    await page.goto(hub + "/tournaments?coverage=team", { waitUntil: "commit" });
    await expect(directory).toBeVisible();
    await expect(pending).toBeVisible();
    await expect(directory.getByRole("link")).toHaveCount(0);
    scripts.resolve();
    await expect(directory.getByRole("button", { name: "Clear filters" })).toBeVisible();
    await expect(pending).toBeVisible();
    await expect(directory.getByRole("link")).toHaveCount(0);
    catalog.resolve();
    const warning = directory.getByRole("alert");
    await expect(warning).toContainText("first page");
    await expect(pending).toBeHidden();
    await warning.getByRole("button", { name: "Retry" }).click();
    await expect(warning).toHaveCount(0);
    await expect(directory.getByRole("link", { name: "Dúo Competition", exact: true })).toBeVisible();
    await expect(directory.getByRole("link", { name: /T90 Titans League/ })).toHaveCount(0);
    await expect(page).toHaveURL(/coverage=team/);
  } finally {
    scripts.resolve();
    catalog.resolve();
  }
});

test("fans save a team event and organizers can start a private draft from the listing", async ({ page }) => {
  await page.goto(hub + "/tournaments?coverage=team");
  await page.getByRole("link", { name: "Dúo Competition", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dúo Competition" })).toBeVisible();
  await expect(page.getByText("2v2 · Michi Death Match")).toBeVisible();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to calendar for Dúo Competition" }).click();
  expect((await file).suggestedFilename()).toBe("aoe2-listing-duo-competition-2027.ics");
  await accessibility(page);
  await page.getByRole("link", { name: "Create in Studio" }).click();
  await expect(page.getByLabel("Tournament name", { exact: true })).toHaveValue("Dúo Competition");
  await expect(page.getByLabel("Start date", { exact: true })).toHaveValue("2027-02-08");
  await expect(page.getByLabel("End date", { exact: true })).toHaveValue("2027-03-29");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByLabel("Players per side", { exact: true })).toHaveValue("2");
  await expect(page.getByLabel("Field size", { exact: true })).toHaveValue("32");
});

test("public detail pages retain their individual titles and canonical addresses", async ({ page }) => {
  for (const [path, title] of [
    ["/tournaments/king-of-europe-2027", "King of Europe 2027"],
    ["/players/hera", "Hera"],
    ["/maps/arabia", "Arabia"],
    ["/embed/king-of-europe-2027?theme=light", "King of Europe 2027 bracket"],
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    if (process.env.OPENBRACKET_TEST_EDGE)
      expect(response?.headers()["x-openbracket-render"]).toBe("current");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(title + ".*OpenBracket"));
    const canonical = path.split("?")[0].replace(/^\/embed\//, "/tournaments/");
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute(
      "href",
      "https://openbrackets.org" + canonical,
    );
    if (!path.startsWith("/embed/")) {
      const card = path.startsWith("/maps/") ? "guides" : path.startsWith("/players/") ? "players" : "events";
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", new RegExp(title));
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
        "content",
        "https://openbrackets.org/images/social/" + card + ".jpg",
      );
      const pageData = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
      expect(pageData.mainEntity.name).toBe(title);
    }
    await fits(page);
  }
  expect((await page.goto("/tournaments/not-a-tournament"))?.status()).toBe(404);
});

test("following, spoiler controls and a private calendar survive navigation", async ({ page }) => {
  await page.goto(hub + "/players/28");
  const button = page.getByRole("button", { name: "Follow Hera", exact: true });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.getByRole("button", { name: "Following Hera" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Hide scores" }).click();
  await expect(page.getByText("Reveal score", { exact: true }).first()).toBeVisible();
  await page.goto(hub + "/tournaments/915");
  await expect(page.getByRole("button", { name: "Show scores" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Final standings" })).toHaveCount(0);
  await page.getByRole("button", { name: "Reveal final standings" }).click();
  await expect(page.getByRole("heading", { name: "Final standings" })).toBeVisible();
  await page.getByRole("button", { name: "Follow The Garrison 2026", exact: true }).click();
  await page.clock.setFixedTime(new Date("2026-12-15T12:00:00Z"));
  await page.goto(hub + "/tournaments/duo-competition-2027");
  await page.getByRole("button", { name: "Follow Dúo Competition", exact: true }).click();
  await page.getByRole("link", { name: "Following", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unfollow Hera" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Unfollow Dúo Competition" })).toBeVisible();
  await expect(page.getByText("Reveal score", { exact: true }).first()).toBeVisible();
  await accessibility(page);
  await page.getByRole("button", { name: "Unfollow Hera" }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unfollow Hera" })).toBeVisible();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download event dates" }).click();
  expect((await file).suggestedFilename()).toBe("aoe2-following.ics");
  await page.getByRole("link", { name: "All results" }).click();
  await expect(page).toHaveURL(/source=following/);
  const reveal = page.getByText("Reveal score", { exact: true }).first();
  await expect(reveal).toBeVisible();
  await reveal.click();
  await expect(page.getByRole("link", { name: "Compare players" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Show scores" }).click();
  await expect(page.getByText("Reveal score", { exact: true })).toHaveCount(0);
});

test("series search can find two opponents, the final and the archive page", async ({ page }) => {
  await page.goto(hub + "/results");
  const search = page.getByRole("textbox", { name: "Search players, event or round" });
  await search.fill("Hera vs Sebastian Garrison");
  await filters(page);
  await page.getByRole("combobox", { name: "Series type" }).selectOption("final");
  await expect(page.getByText("1 series", { exact: true })).toBeVisible();
  await expect(page.locator("main details.group")).toHaveCount(1);
  await page.locator("main details.group summary").click();
  await expect(page.getByRole("link", { name: "Compare players" })).toBeVisible();
  await accessibility(page);
  await page.getByRole("link", { name: /The Garrison 2026 · Grand Final/ }).click();
  await expect(page).toHaveURL(/\/tournaments\/915$/);
});

test("ranked statistics load only the breakdown the visitor requests", async ({ page }) => {
  const sources: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/aoe2/stats/")) sources.push(new URL(r.url()).pathname);
  });
  await page.goto(hub + "/stats");
  const map = page.getByRole("combobox", { name: "Map", exact: true });
  await expect(map).toBeEnabled();
  expect(sources).toEqual([]);
  await map.selectOption("Arabia");
  const civ = page.getByRole("combobox", { name: "Civilization", exact: true });
  await civ.selectOption("Mongols");
  await expect(page.getByRole("heading", { name: "Mongols matchups" })).toBeVisible();
  expect(sources).toEqual(["/aoe2/stats/matches.bin"]);
  await page.getByRole("combobox", { name: "Period" }).selectOption("7");
  await page.getByRole("combobox", { name: "Average rating" }).selectOption("1600+");
  await page.getByRole("textbox", { name: "Opponent" }).fill("persians");
  await expect(page).toHaveURL(/q=persians/);
  const opponent = page.getByRole("link", { name: "Persians", exact: true });
  await expect(opponent).toHaveAttribute("href", hub + "/civilizations/compare?a=Mongols&b=Persians");
  await accessibility(page);
  await opponent.click();
  const region = page.getByRole("region", { name: "Ranked matchup" });
  await expect(region).toContainText("Mongols");
  await expect(region).toContainText("Persians");
  await page.getByRole("button", { name: "Swap civilizations" }).click();
  await expect(page).toHaveURL(/a=Persians&b=Mongols/);
  await page.goBack();
  await expect(civ).toHaveValue("Mongols");
  await expect(map).toHaveValue("Arabia");
  await expect(opponent).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(civ).toHaveValue("");
  await expect(map).toHaveValue("");
  const inspect = page.getByRole("slider", { name: "Inspect daily ranked games" });
  await expect(inspect).toHaveValue("27");
  await inspect.press("ArrowLeft");
  await expect(inspect).toHaveValue("26");
  await page.goto("/maps/arabia");
  await page.getByRole("link", { name: "All civilization stats" }).click();
  await expect(map).toHaveValue("Arabia");
});

test("a ranked account can open its own recent games by DE ID", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/aoe2/stats/form-")) requests.push(new URL(r.url()).pathname);
  });
  await page.goto(hub + "/ladder?profile=199325&mode=rm_1v1");
  const account = page.getByRole("region", { name: "Ranked account" });
  await expect(account).toContainText("DE #199325");
  expect(requests).toEqual([]);
  await account.locator("summary").filter({ hasText: "Recent civilizations and maps" }).click();
  await expect(account.getByText("Most played · Civilizations")).toBeVisible();
  expect(requests).toEqual(["/aoe2/stats/form-" + (199325 % 64) + ".bin"]);
  await accessibility(page);
});
test("tournament series separate main events, keep spoilers hidden and follow multiple editions", async ({
  page,
}) => {
  await page.goto(hub + "/tournaments");
  await page.getByRole("link", { name: "Tournament series", exact: true }).click();
  await page.getByRole("textbox", { name: "Search tournament series" }).fill("RBW");
  await expect(page.getByText("1 series", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Red Bull Wololo", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Main events" })).toBeVisible();
  await page.getByRole("button", { name: "Follow Red Bull Wololo", exact: true }).click();
  await page.getByRole("button", { name: "Hide scores" }).click();
  await expect(page.getByRole("heading", { name: "Main event winners" })).toHaveCount(0);
  await page.getByRole("button", { name: "Reveal 2026 placements" }).click();
  await expect(page.getByRole("link", { name: "Head to head", exact: true })).toHaveCount(1);
  await accessibility(page);
  await page.getByRole("link", { name: "Following", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unfollow Red Bull Wololo" })).toBeVisible();
  await expect(page.getByText("Reveal score", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "Red Bull Wololo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Following Red Bull Wololo" })).toBeVisible();
  await page.goto(hub + "/tournaments/789");
  await expect(page.getByRole("link", { name: /Esports Earnings · Placements/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Reveal final standings" }).click();
  await expect(page.getByRole("link", { name: /Esports Earnings · Placements/ })).toHaveAttribute(
    "href",
    /72051-master-of-hyperrandom-2/,
  );
  const places = page.getByRole("heading", { name: "Final standings" }).locator("..");
  await expect(places).toContainText(/Vinchester.*Winner/);
  await expect(page.getByText(/End date from Esports Earnings/)).toBeVisible();
});

test("career totals lead to a filtered season and rival comparison", async ({ page }) => {
  await page.goto(hub + "/players/28?view=career");
  await expect(page.getByRole("heading", { name: "Results by year" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Main event finishes" })).toBeVisible();
  await accessibility(page);
  await page.getByRole("button", { name: "2026", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Season" })).toHaveValue("2026");
  await page.getByRole("button", { name: "Rivals", exact: true }).click();
  await expect(page).toHaveURL(/view=rivals/);
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Season" })).toHaveValue("2026");
  await page.getByRole("textbox", { name: "Filter opponents" }).fill("Sebas");
  await accessibility(page);
  await page.getByRole("link", { name: /Compare against Sebastian/ }).click();
  await expect(page).toHaveURL(/compare\?a=28&b=936/);
});
test("a current score sheet refreshes a tournament and the shared results view", async ({
  page,
  request,
}) => {
  const { events } = await (await request.get("/api/v1/aoe2/series")).json();
  const sheet = events.find((e: { id: number }) => e.id === 918);
  test.skip(
    !sheet || sheet.placement || sheet.rows.length >= 128 || sheet.checked.slice(0, 10) > "2026-12-23",
    "Requires the active Bronze League archive fixture",
  );
  const extra = [...sheet.rows[0]];
  extra[1] = "Verified test series";
  const update = { id: 918, checked: new Date().toISOString(), rows: [extra, ...sheet.rows] };
  await page.route("**/api/v1/aoe2/feed/scores*", (route) => route.fulfill({ json: [update] }));
  await page.goto(hub + "/tournaments/918");
  await expect(page.getByText("Score table checked", { exact: false })).toBeVisible();
  await expect(page.locator("main summary").filter({ hasText: "Verified test series" })).toHaveCount(1);
  await page.goto(hub + "/results?q=Verified+test+series");
  await expect(page.getByText("1 series", { exact: true })).toBeVisible();
  await expect(page.locator("main summary").filter({ hasText: sheet.rows[0][0].slice(0, 4) })).toHaveCount(1);
});
test("the release archive is searchable and civilization sections lead to the relevant reference", async ({
  page,
}) => {
  await page.goto(hub + "/updates");
  const search = page.getByRole("textbox", { name: "Search builds and topics" });
  await search.fill("188329");
  const archive = page.getByRole("region", { name: "Patch archive" });
  await expect(archive.getByRole("article")).toHaveCount(1);
  await expect(archive.getByRole("link", { name: /Update 188329/ })).toHaveAttribute(
    "href",
    /ageofempires\.com\/news\/age-of-empires-ii-definitive-edition-update-188329/,
  );
  await page.reload();
  await expect(search).toHaveValue("188329");
  await archive.getByText("Mapuche notes", { exact: true }).click();
  await archive.getByRole("link", { name: "Mapuche", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Mapuche");
  await page.getByRole("link", { name: /All notes/ }).click();
  await expect(page).toHaveURL(/updates\?civ=Mapuche/);
  await expect(archive.getByRole("link", { name: /Update 188329/ })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await filters(page);
  await page.getByRole("combobox", { name: "Year", exact: true }).selectOption("2023");
  await page.getByRole("combobox", { name: "Topic", exact: true }).selectOption("Balance");
  await expect(archive.getByRole("article").first()).toContainText("2023");
  await fits(page);
  await accessibility(page);
});
test("civilization bonuses and research effects connect the guides, costs and comparisons", async ({
  page,
}) => {
  await page.goto(hub + "/civilizations");
  await page
    .getByRole("textbox", { name: "Search civilizations, units, bonuses or specialties" })
    .fill("herd animals");
  await page.getByRole("link", { name: /^Britons / }).click();
  await expect(page.getByRole("heading", { name: "Civilization bonuses" })).toBeVisible();
  await expect(page.getByText("Archery Range production and research run 10% faster.")).toBeVisible();
  await accessibility(page);
  await page.getByRole("link", { name: /^Yeomen/ }).click();
  await expect(page.getByText(/Adds one range to foot archers/)).toBeVisible();
  await expect(page.getByText("Research time")).toBeVisible();
  await accessibility(page);
  await page.goto(hub + "/civilizations/compare?a=Britons&b=Franks");
  await page.getByText("Compare bonuses and technologies").click();
  await expect(page.getByText(/Trebuchets gain accuracy/)).toBeVisible();
  await expect(page.getByText(/Units in the Knight line can see/)).toBeVisible();
  await accessibility(page);
});
test("unit comparison calculates batches, handles variants and restores shareable choices", async ({
  page,
}) => {
  await page.goto(hub + "/tech-tree/unit-pikeman");
  await page.getByRole("link", { name: "Compare units" }).click();
  await page.getByRole("button", { name: "Choose second item", exact: false }).click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("textbox").fill("Knight");
  await accessibility(page, "dialog");
  await picker.getByRole("button", { name: /^Knight Unit/ }).click();
  await page.getByRole("spinbutton", { name: "first quantity" }).fill("30");
  await page.getByRole("spinbutton", { name: "second quantity" }).fill("20");
  await expect(page.getByRole("row", { name: /^Resources/ })).toHaveText(/1,8002,700\+900/);
  await page.getByRole("checkbox", { name: "Differences only" }).check();
  await expect(page.getByRole("row", { name: /^Range/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Swap items" }).click();
  await page.reload();
  await expect(page.getByRole("spinbutton", { name: "first quantity" })).toHaveValue("20");
  await expect(page.getByRole("row", { name: /^Resources/ })).toHaveText(/2,7001,800−900/);
  await accessibility(page);
  await page.goto(hub + "/tech-tree/compare?a=unit-elite-kipchak&va=2");
  await expect(page.getByRole("combobox", { name: "Elite Kipchak variant" })).toHaveValue("2");
  await expect(page.getByText("No resource cost listed")).toBeVisible();
  await page.getByRole("button", { name: /Choose first item/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Choose first item/ })).toBeFocused();
});
test("team statistics preserve the selected civilization and time period across modes", async ({ page }) => {
  await page.goto(hub + "/stats/teams?civ=Mongols&size=2&window=7");
  await expect(page.getByRole("heading", { name: "Mongols teammates" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Team size" })).toHaveValue("2");
  await page.getByRole("textbox", { name: "Teammate" }).fill("Persians");
  await expect(page.getByRole("link", { name: "Persians", exact: true })).toHaveAttribute(
    "href",
    hub + "/civilizations/compare?a=Mongols&b=Persians",
  );
  await accessibility(page);
  await page.getByRole("link", { name: "1v1", exact: true }).click();
  await expect(page).toHaveURL(/stats\?civ=Mongols&window=7/);
  await expect(page.getByRole("heading", { name: "Mongols matchups" })).toBeVisible();
  await page.goto("/maps/arabia");
  await page.getByRole("link", { name: "Team breakdown" }).click();
  await expect(page.getByRole("combobox", { name: "Map", exact: true })).toHaveValue("Arabia");
});
test("team ladder profiles load their own activity separately", async ({ page }) => {
  const id = ladder.modes.find((row) => row.mode === "rm_team")!.first[0][1] as number;
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/aoe2/stats/")) requests.push(new URL(r.url()).pathname);
  });
  await page.goto(hub + "/ladder?mode=rm_team&profile=" + id);
  const account = page.getByRole("region", { name: "Ranked account" });
  await expect(account).toContainText("DE #" + id);
  expect(requests).toEqual([]);
  await account.locator("summary").filter({ hasText: "Recent civilizations and maps" }).click();
  await expect(account.getByText("Most played · Civilizations")).toBeVisible();
  expect(requests).toEqual(["/aoe2/stats/team-form-" + (id % 64) + ".bin"]);
  await accessibility(page);
});

test("King of Europe shows the official map previews and opens the complete pool in order", async ({ page }) => {
  await page.goto("/tournaments/king-of-europe-2027#maps-rules");
  const pool = page.getByRole("region", { name: "Map pool", exact: true });
  await expect(pool.getByRole("link", { name: /King of Europe Maps by TWest6709/ })).toHaveAttribute(
    "href", "https://www.ageofempires.com/mods/details/615693/",
  );
  const cards = pool.getByRole("listitem");
  await expect(cards).toHaveCount(9);
  await expect(pool.getByText("Random Map", { exact: true })).toHaveCount(9);
  await expect(page.getByText(/Use standard 1v1 Random Map \(Conquest\)/)).toBeVisible();
  const names = await cards.locator("p:first-child").allTextContents();
  for (const card of await cards.all()) {
    const image = card.locator("img");
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(920);
  }
  await fits(page);
  await accessibility(page, "section[aria-labelledby=maps-heading]");
  await pool.getByRole("link", { name: /Explore this map pool/ }).click();
  await page.getByRole("button", { name: "Pool · 9" }).click();
  const shared = page.getByRole("dialog", { name: "Map pool · 9" });
  await expect(shared.getByRole("listitem").getByRole("link")).toHaveText(names);
  const start = shared.getByRole("link", { name: "Start tournament" });
  await expect(start).toBeVisible();
  await expect.poll(() => start.evaluate((link) => link.scrollWidth <= link.clientWidth)).toBe(true);
});

test("map pools survive filtering, reordering, a shared link and Studio reload", async ({ page }) => {
  await page.goto(hub + "/maps");
  await page.getByRole("button", { name: "Add Arabia to map pool" }).click();
  const search = page.getByRole("textbox", { name: "Search maps", exact: true });
  await search.fill("islands");
  await page.getByRole("button", { name: "Add Team Islands to map pool", exact: true }).click();
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await expect(search).toHaveValue("");
  await expect(page.locator("main")).toContainText("Pool · 2");
  const poolControl = page.getByRole("button", { name: "Pool · 2" });
  const mapControl = page.getByRole("button", { name: "Remove Arabia from map pool" });
  await expect
    .poll(async () => (await poolControl.boundingBox())!.y < (await mapControl.boundingBox())!.y)
    .toBe(true);
  await accessibility(page);
  await page.getByRole("button", { name: "Pool · 2" }).click();
  const dialog = page.getByRole("dialog", { name: "Map pool · 2" });
  await dialog.getByRole("button", { name: "Move Team Islands up" }).click();
  await expect(dialog.getByRole("listitem").first()).toContainText("Team Islands");
  await accessibility(page, "dialog[open]");
  await expect(dialog.getByRole("link", { name: "Start tournament" })).toHaveAttribute(
    "href",
    "/studio?new=1&game=aoe2&pool=team-islands,arabia",
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await page.getByRole("link", { name: "Start draft" }).click();
  await expect(page.getByText("Saved on this device", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Team Islands", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Arabia", exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "Find a map" }).fill("Volcanic Island");
  await page.getByRole("button", { name: "Volcanic Island", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Volcanic Island", exact: true })).toBeVisible();
  await page.getByText("Paste a pool link or map names", { exact: true }).click();
  await page.getByLabel("Map pool link or list").fill("Arabia, Four Lakes, Arena");
  await page.getByRole("button", { name: "Add 2 maps", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Four Lakes", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Arabia", exact: true })).toHaveCount(1);
});
test("map detail links to versions, live activity and reusable popular pools", async ({ page }) => {
  await page.goto("/maps/thames");
  await expect(page.getByRole("region", { name: "Recent map activity" })).toContainText("185872");
  await accessibility(page);
  await page.getByRole("link", { name: /^Patch notes \(/ }).click();
  const archive = page.getByRole("region", { name: "Patch archive" });
  await expect(archive.getByRole("textbox", { name: "Search builds and topics" })).toBeEnabled();
  await filters(page);
  await expect(archive.getByRole("combobox", { name: "Map", exact: true })).toHaveValue("Thames");
  await archive
    .getByText(/maps mentioned/)
    .first()
    .click();
  await archive.getByRole("link", { name: "Thames", exact: true }).first().click();
  await page.getByRole("link", { name: "Build a map pool" }).click();
  await page.getByRole("textbox", { name: "Search maps", exact: true }).fill("Thames");
  await page.getByRole("button", { name: "Remove Thames from map pool" }).click();
  await page.getByRole("button", { name: "Top team maps" }).click();
  await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(7);
});

test("an archived bracket lets fans inspect a match and trace one player across rounds", async ({
  page,
  isMobile,
}) => {
  await page.goto(hub + "/tournaments/915");
  await page.getByRole("button", { name: "Bracket", exact: true }).click();
  await expect(page).toHaveURL(/view=bracket/);
  const upper = page.getByRole("region", { name: "Upper bracket" });
  const final = upper.getByRole("button", { name: /Hera.*Sebastian/ });
  await expect(final).toBeVisible();
  await final.click();
  const dialog = page.getByRole("dialog", { name: "WB Final" });
  await expect(dialog.getByRole("link", { name: "Head to head" })).toHaveAttribute(
    "href",
    hub + "/players/compare?a=28&b=936",
  );
  await expect(dialog.getByText(/Best of 5/)).toBeVisible();
  await accessibility(page, "dialog[open]");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await final.click();
  await dialog.getByRole("button", { name: "Trace Hera" }).click();
  await expect(page).toHaveURL(/player=28/);
  await page.reload();
  const trace = page.getByRole("combobox", { name: "Trace a player" });
  await expect(trace).toHaveValue("28");
  if (isMobile) {
    await upper.getByRole("button", { name: "Upper bracket previous round" }).click();
    await expect(upper.getByRole("button", { name: /Hera.*Vinchester/ })).toBeVisible();
    await upper.getByRole("button", { name: "Upper bracket next round" }).click();
    await expect(final).toBeVisible();
    await trace.selectOption("12");
    await expect(upper.getByRole("button", { name: /Hera.*Sitaux/ })).toBeVisible();
    await trace.selectOption("28");
  }
  await accessibility(page);
  await page.getByRole("button", { name: "Hide scores" }).click();
  await expect(upper).toHaveCount(0);
  await page.getByRole("button", { name: "Reveal bracket" }).click();
  await page.getByRole("button", { name: /All series for Hera/ }).click();
  await expect(page.locator("#event-results summary")).toHaveCount(4);
  await expect(page.getByText("Reveal score", { exact: true })).toHaveCount(4);
  await page.getByRole("button", { name: "Show scores" }).click();
  await page.getByRole("button", { name: /Remove player filter/ }).click();
  await expect(page.locator("#event-results summary")).toHaveCount(8);
});

test("archived groups keep their game records and series separate from playoffs", async ({ page }) => {
  await page.goto(hub + "/tournaments/873?view=groups");
  const results = page.locator("#event-results");
  await expect(results.getByRole("heading", { name: "Group A" })).toBeVisible();
  await expect(results.getByRole("row").filter({ hasText: "Hera" })).toContainText("3–09–3");
  await results.getByRole("combobox", { name: "Group", exact: true }).selectOption("Group B");
  await expect(results.getByRole("heading", { name: "Group B" })).toBeVisible();
  await expect(results.locator("summary")).toHaveCount(6);
  await expect(results.getByRole("button", { name: /Hera/ })).toHaveCount(0);
  await accessibility(page);
  await results.getByRole("button", { name: /TheViper.*View player/ }).click();
  await expect(page).toHaveURL(/group=Group\+B&player=29/);
  await expect(results.locator("summary")).toHaveCount(3);
  await results.getByRole("button", { name: /Remove group/ }).click();
  await expect(results.locator("summary")).toHaveCount(5);
  await results.getByRole("button", { name: "Player records", exact: true }).click();
  await results.getByRole("combobox", { name: "Sort records" }).selectOption("az");
  await expect(results.getByRole("row")).toHaveCount(9);
  await expect(results.getByRole("row").filter({ hasText: "Hera" })).toContainText("5–018–6");
  await accessibility(page);
});

test("country pages separate active accounts, follow each known competitor and link to local results", async ({
  page,
}) => {
  await page.goto(hub + "/countries");
  const search = page.getByRole("textbox", { name: "Search countries or regions" });
  await search.fill("Canada");
  await filters(page);
  await page.getByRole("combobox", { name: "Region", exact: true }).selectOption("Americas");
  await expect(page.getByText("1 country", { exact: true })).toBeVisible();
  await accessibility(page);
  await page.getByRole("link", { name: "Canada", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Canada", exact: true })).toBeVisible();
  await expect(page.locator("a[href='/games/aoe2/players/28']").first()).toBeVisible();
  const board = page.getByRole("region", { name: "Ranked matchmaking" });
  await board.getByRole("combobox", { name: "Matchmaking ladder" }).selectOption("rm_team");
  await expect(board.getByRole("link", { name: /\d accounts/ })).toHaveAttribute(
    "href",
    hub + "/ladder?mode=rm_team&country=CA",
  );
  await expect(board.getByRole("link", { name: /World rank/ }).first()).toHaveAttribute(
    "href",
    /mode=rm_team&profile=\d+/,
  );
  await page.getByRole("button", { name: "Follow Canada" }).click();
  await expect(page.getByRole("button", { name: "Following Canada" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await accessibility(page);
  await page.getByRole("link", { name: "All results", exact: true }).click();
  await expect(page).toHaveURL(/results\?country=CA/);
  await expect(page.getByRole("button", { name: "Remove Canada filter" })).toBeVisible();
  await filters(page);
  await expect(page.getByRole("combobox", { name: "Country", exact: true })).toHaveValue("CA");
  await expect(page.locator("#directory summary").first()).toBeVisible();
  await page.getByRole("link", { name: "Following", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unfollow Canada" })).toBeVisible();
  await expect(page.locator("main summary[title]").first()).toBeVisible();
  await page.getByRole("button", { name: "Unfollow Canada" }).click();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
});

test("an additional flag renders locally and country filters stay attached when switching ladders", async ({
  page,
}) => {
  await page.goto(hub + "/countries/am");
  await expect(page.getByRole("heading", { name: "Armenia", exact: true })).toBeVisible();
  const flag = page.locator("h1 img[src='/images/flags/am.svg']");
  await expect.poll(() => flag.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await accessibility(page);
  await page.goto(hub + "/ladder?country=VN");
  await filters(page);
  const country = page.getByRole("combobox", { name: "Country", exact: true });
  await expect(country).toHaveValue("VN");
  await page.getByRole("combobox", { name: "Ranked ladder" }).selectOption("rm_team");
  await expect(country).toHaveValue("VN");
  await page.getByRole("link", { name: /Explore Vietnam/ }).click();
  await expect(page).toHaveURL(/countries\/vn/);
  await page.getByRole("link", { name: /View all \d+/ }).click();
  await expect(page).toHaveURL(/players\?country=VN/);
  await expect(page.getByRole("link", { name: /Explore Vietnam/ })).toBeVisible();
});

test("API readers can filter requests, inspect access and find working edit examples", async ({
  page,
  request,
}) => {
  const response = await page.goto("/api-docs#endpoints");
  expect(response?.status()).toBe(200);
  const reference = page.locator("#endpoints");
  await expect(reference.locator("summary")).toHaveCount(endpoints.length);
  await reference.getByLabel("Topic").selectOption("Entries");
  await reference.getByLabel("HTTP method").selectOption("POST");
  await expect(reference.locator("summary")).toHaveCount(1);
  await reference.locator("summary").click();
  await expect(reference.getByText("Entry key", { exact: true })).toBeVisible();
  await expect(reference.locator("pre")).toContainText("X-OpenBracket-Entry-Key");
  const { violations } = await new AxeBuilder({ page })
    .include("#endpoints")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes[0]?.html.slice(0, 160)])).toEqual([]);
  await reference.getByRole("button", { name: "Clear filters" }).click();
  await reference.getByLabel("Search endpoints").fill("tournament version");
  await expect(reference.locator("summary").filter({ hasText: "/versions" })).toHaveCount(1);
  await expect(page.locator("#publishing")).toContainText("If-Match");
  const spec = await (await request.get("/api/v1/openapi.json")).json();
  expect(spec.paths["/api/v1/tournaments/{slug}/registrations"].post.security).toEqual([{ entry: [] }]);
  expect(spec.components.schemas.RegistrationRequest.properties.consent.const).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("calendar, YAML, Markdown and API downloads work on the direct Worker path", async ({ request }) => {
  const edge = process.env.OPENBRACKET_TEST_EDGE === "1";
  const api = "/api/v1/tournaments/king-of-europe-2027/";
  for (const [path, type, body] of [
    [api + "ical", "text/calendar", "BEGIN:VCALENDAR"],
    [api + "export?format=yaml", "application/yaml", "King of Europe 2027"],
    [api + "export?format=markdown", "text/markdown", "King of Europe 2027"],
    ["/api/v1/openapi.json", "application/json", "/api/v1/tournaments/{slug}/registrations"],
    ["/llms.txt", "text/plain", "# OpenBracket"],
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"]).toContain(type);
    if (edge) expect(response.headers()["x-openbracket-render"], path).toBe("api");
    expect(await response.text()).toContain(body);
    const head = await request.head(path);
    expect(head.status()).toBe(200);
    expect((await head.body()).length).toBe(0);
  }
  const missing = await request.get("/a-page-that-does-not-exist");
  expect(missing.status()).toBe(404);
  if (edge) expect(missing.headers()["x-openbracket-render"]).toBe("missing");
});
test("a publicly linked DE account connects tournament results and ladder form in both directions", async ({
  page,
}) => {
  await page.goto(hub + "/players/28");
  const ranked = page.getByRole("region", { name: "Ranked DE account" });
  await page.getByRole("link", { name: /^Ranked DE/ }).click();
  await expect(ranked).toBeInViewport();
  await expect(ranked).toContainText("DE #199325");
  await expect(ranked.getByRole("link", { name: "ID source" })).toHaveAttribute("href", /players.yaml#L639$/);
  await accessibility(page);
  await ranked.locator('a[href*="mode=rm_1v1"]').click();
  const profile = page.getByRole("region", { name: "Ranked account" });
  await expect(profile.getByRole("link", { name: "Tournament profile" })).toHaveAttribute(
    "href",
    hub + "/players/28",
  );
  await expect(profile.getByRole("link", { name: "Suggest profile edit" })).toHaveAttribute(
    "href",
    "/studio/players/new?elo=28",
  );
  await accessibility(page);
  await profile.getByRole("link", { name: "Tournament profile" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hera");
});
test("the linked player filter keeps global ranks and uses the compact ID list", async ({ page }) => {
  const downloads: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/aoe2/ladder/")) downloads.push(request.url());
  });
  await page.goto(hub + "/ladder");
  const button = page.getByRole("button", { name: /^Linked tournament players/ });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/linked=1/);
  const field = page.getByRole("textbox", { name: "Search handle or profile ID" });
  await field.fill("199325");
  await expect(page.getByText("1 account", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /#199325/ })).toBeVisible();
  await page.reload();
  await expect(field).toHaveValue("199325");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(downloads).toEqual([]);
  await accessibility(page);
});
test("historical team results link to the original lineup, country and separate singles draw", async ({
  page,
}) => {
  await page.goto(hub + "/teams");
  await page.getByRole("link", { name: "Team event archive", exact: true }).click();
  await page.getByLabel("Search team events").fill("Mr Yo");
  await filters(page);
  await page.getByLabel("Team size").selectOption("mixed");
  await expect(page.getByRole("link", { name: "SAX Nations Cup", exact: true })).toBeVisible();
  await accessibility(page);
  await page.getByRole("link", { name: "SAX Nations Cup", exact: true }).click();
  const table = page.locator("#standings");
  await expect(table.getByRole("link", { name: "China", exact: true })).toHaveAttribute(
    "href",
    hub + "/countries/cn",
  );
  await expect(table.getByRole("link", { name: "Yo", exact: true })).toHaveAttribute(
    "href",
    hub + "/players/19",
  );
  await expect(page.locator("#rated")).toHaveText("Rated 1v1 matches");
  await expect(page.getByRole("heading", { name: "Final standings" })).toHaveCount(0);
  await accessibility(page, "#standings");
  await page.goto(hub + "/teams/gamerlegion");
  await page.getByRole("link", { name: "Battle of Africa 3", exact: true }).click();
  await expect(page.locator("#standings").getByRole("link", { name: "Hera", exact: true })).toHaveAttribute(
    "href",
    hub + "/players/28",
  );
  await page.locator("#standings").getByRole("link", { name: "Hera", exact: true }).click();
  await expect(
    page.locator("#team-results").getByRole("link", { name: "Aftermath", exact: true }).first(),
  ).toHaveAttribute("href", hub + "/teams/aftermath");
  await accessibility(page, "#team-results");
});

test("League spectators can reveal games individually without exposing season finishes", async ({ page }) => {
  await page.goto(hub + "/tournaments/the-league-2026");
  await expect(page.locator("#division-1 li.row-link")).toHaveCount(9);
  await expect(page.locator("#division-2 li.row-link")).toHaveCount(12);
  await page.getByRole("button", { name: "Hide scores", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reveal Division 1 standings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reveal Division 2 standings" })).toBeVisible();
  await page.getByRole("link", { name: "LAN final", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reveal game 1", exact: true })).toBeVisible();
  await expect(page.getByText("Crescent", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Reveal game 1", exact: true }).click();
  await expect(page.getByText("43:01", { exact: true })).toBeVisible();
  await expect(page.getByText("33:40", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Reveal series", exact: true }).click();
  await expect(page.getByText("1:18:35", { exact: true })).toBeVisible();
  await expect(page.locator("main [aria-live='polite']").filter({ hasText: "5 – 4" })).toBeVisible();
  await accessibility(page);
  await page.getByRole("button", { name: "Start over", exact: true }).click();
  await page.getByRole("link", { name: "Season standings", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reveal Division 1 standings" })).toBeVisible();
  await page.getByRole("button", { name: "Reveal Division 1 standings" }).click();
  await expect(page.locator("#division-1 li.row-link")).toHaveCount(9);
  await expect(page.locator("#division-2 li.row-link")).toHaveCount(0);
});
test("a draft board replays picks on another device and detects invalid links", async ({ page }, info) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto(hub + "/draft");
  await expect(page.getByRole("heading", { name: "Side B bans a map" })).toBeVisible();
  await accessibility(page);
  await button("Setup").click();
  await page.getByLabel("Opening map").selectOption("arabia");
  await accessibility(page, "dialog[open]");
  await page.getByRole("button", { name: /^Begin draft/ }).click();
  await expect(button("Arabia · Game 1")).toBeDisabled();
  await button("Ban Nomad").click();
  await button("Ban Arena").click();
  await button("Undo last turn").click();
  await expect(button("Ban Arena")).toBeEnabled();
  await button("Redo turn").click();
  await button("Pick Four Lakes").click();
  await button("Pick Hideout").click();
  const picks = page.url();
  expect(picks).toContain("#v1.");
  const clean = await page.context().browser()!.newPage({ viewport: page.viewportSize()! });
  await clean.goto(picks);
  await expect(clean.getByRole("heading", { name: "Side B bans a civilization" })).toBeVisible();
  await expect(clean.getByText("Game 1 is fixed on Arabia.")).toBeVisible();
  await clean.close();
  await page.reload();
  await page.getByLabel("Find a civilization or specialty").fill("Bri");
  await page.getByRole("button", { name: /^Ban Britons / }).click();
  await expect(page.getByLabel("Find a civilization or specialty")).toHaveValue("");
  await expect(button("Britons · Banned · Side B")).toBeDisabled();
  if (info.project.name === "mobile") {
    await button("Review picks").click();
    await expect(
      page
        .getByRole("complementary", { name: "Draft summary" })
        .getByRole("listitem")
        .getByText("Four Lakes", { exact: true }),
    ).toBeVisible();
    await button("Hide summary").click();
  }
  await page.getByRole("button", { name: /^Ban Khmer / }).click();
  await accessibility(page);
  for (const name of ["Franks", "Magyars", "Mongols", "Goths", "Incas", "Celts"])
    await page.getByRole("button", { name: new RegExp("^Pick " + name + " ") }).click();
  await expect(page.getByRole("heading", { name: "Draft complete" })).toBeVisible();
  await expect(page.getByText(/Map order · Arabia → Four Lakes → Hideout/)).toBeVisible();
  await expect(page.getByText(/Side A · civs · Franks, Goths, Incas/)).toBeVisible();
  await accessibility(page);
  await button("Reset draft").click();
  await button("Start over").click();
  await expect(button("Ban Nomad")).toBeEnabled();
  await page.goto(picks + "!");
  await expect(page.locator("main").getByRole("alert")).toContainText("draft link is incomplete");
  await page.getByRole("link", { name: "Start a fresh board" }).click();
  await expect(button("Ban Nomad")).toBeVisible();
});
test("team series connect multiple editions, national squads and related solo maps", async ({ page }) => {
  const series = hub + "/tournaments/series";
  await page.goto(series);
  await page.getByLabel("Competition type").selectOption("team");
  await expect(page.getByRole("link", { name: "Hidden Cup", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Battle of Africa", exact: true }).click();
  await expect(page.getByRole("link", { name: "Team standings", exact: true })).toHaveCount(4);
  await expect(page.getByRole("heading", { name: "Related team events" })).toBeVisible();
  await page.getByRole("button", { name: "Follow Battle of Africa", exact: true }).click();
  await accessibility(page);
  await page.getByRole("button", { name: "Hide scores" }).click();
  await expect(page.getByRole("link", { name: "Aftermath", exact: true })).toHaveCount(0);
  await page.goto(series + "/aoelympics");
  await page.getByRole("button", { name: "Reveal 2020 teams" }).click();
  await page.getByRole("textbox", { name: "Filter by event or year" }).fill("Hamburger");
  await expect(page.getByRole("link", { name: /AOElympics Hamburger/ })).toBeVisible();
  await page.getByRole("link", { name: "Team standings", exact: true }).click();
  await page.getByRole("button", { name: "Reveal team standings" }).click();
  await expect(page.locator("#standings").getByRole("link", { name: "Brazil", exact: true })).toHaveAttribute(
    "href",
    hub + "/countries/br",
  );
  await page.goto(hub + "/tournaments/the-transatlantic-cup");
  await page.getByRole("button", { name: "Reveal team standings" }).click();
  await expect(page.locator("#standings li.row-link")).toHaveCount(2);
  await expect(page.locator("#standings li.row-link li")).toHaveCount(40);
  await expect(page.locator("#standings").getByRole("link", { name: "theMole [uk]" })).toHaveAttribute(
    "href",
    hub + "/players/1703",
  );
  await accessibility(page);
});

test("DE and earlier seasons stay separate across rosters, events, results and head to head", async ({
  page,
}) => {
  // These navigations replace the entire document. Wait for the selected
  // fallback responses, so leaving a page cannot cancel a routed request.
  async function visit(path: string | null, feeds = ["scores", "players", "tournaments"]) {
    await Promise.all([
      ...feeds.map(async (name) => {
        const response = await page.waitForResponse("**/api/v1/aoe2/feed/" + name);
        expect(response.status()).toBe(204);
        expect(await response.finished()).toBeNull();
      }),
      path ? page.goto(hub + path) : page.reload(),
    ]);
  }
  await visit("/tournaments?q=Garrison&year=classic", ["tournaments"]);
  await expect(page.getByText("No matching tournaments", { exact: true })).toBeVisible();
  await filters(page);
  await page.getByRole("combobox", { name: "Year", exact: true }).selectOption("de");
  await expect(page.getByRole("link", { name: "The Garrison 2026", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "November 14, 2019 DE launch" })).toBeVisible();
  await visit("/players?era=de&q=Hera", ["players"]);
  await filters(page);
  await expect(page.getByRole("combobox", { name: "Tournament era" })).toHaveValue("de");
  await expect(page.locator("main a[href='/games/aoe2/players/28']").first()).toBeVisible();
  await fits(page);
  await visit("/results?year=de&q=Hera+Sebastian+Garrison&kind=final");
  await expect(page.getByText("1 series", { exact: true })).toBeVisible();
  await visit("/players/compare?a=28&b=936");
  await page.getByRole("combobox", { name: "Meeting period" }).selectOption("2026");
  await page.getByRole("combobox", { name: "Meeting type" }).selectOption("final");
  await expect(page.locator("main summary").filter({ hasText: "The Garrison 2026" })).toHaveCount(1);
  await visit(null);
  await expect(page.getByRole("combobox", { name: "Meeting period" })).toHaveValue("2026");
  await expect(page.getByRole("combobox", { name: "Meeting type" })).toHaveValue("final");
  await accessibility(page);
  await page.getByRole("combobox", { name: "Meeting period" }).selectOption("classic");
  await expect(page.getByText(/No meetings in this selection/)).toBeVisible();
  await page.getByRole("button", { name: "Clear meeting filters" }).click();
  await expect(page.locator("main summary").filter({ hasText: "The Garrison 2026" })).toHaveCount(2);
  await page.goto(hub + "/players/28?view=rivals&year=de");
  await expect(page.getByRole("combobox", { name: "Season" })).toHaveValue("de");
  await expect(page.getByRole("link", { name: "November 14, 2019 DE launch" })).toBeVisible();
});
test("profiles and head to head include verified organizer scores and offer community scores separately", async ({
  page,
}) => {
  const events = [true, false].map((verified, i) => ({
    name: verified ? "Winter invitational" : "Village challenge",
    href: "/tournaments/test-" + i,
    verified,
    start: "2026-12-13",
    end: "2026-12-13",
    entrants: [28, 936],
    participants: 2,
    series: null,
  }));
  const matches = events.map((event, i) => ({
    event: event.href,
    day: event.start,
    a: 936,
    b: 28,
    scoreA: 1,
    scoreB: 3,
    winner: 28,
    round: "Final",
    matchId: "M" + i,
  }));
  await page.route("**/api/v1/aoe2/local", (route) => route.fulfill({ json: { events, matches } }));
  const optIn = page.getByRole("checkbox", { name: "Include community scores (1)" });
  const verified = page.locator("main summary").filter({ hasText: "Winter invitational" });
  const community = page.locator("main summary").filter({ hasText: "Village challenge" });
  await page.goto(hub + "/players/28");
  await expect(verified).toContainText("Verified organizer");
  await expect(optIn).not.toBeChecked();
  await expect(community).toHaveCount(0);
  await optIn.check();
  await expect(community).toBeVisible();
  await community.click();
  await expect(page.locator("a[href='/tournaments/test-1#results/M1']")).toBeVisible();
  await page.reload();
  await expect(optIn).toBeChecked();
  await expect(community).toBeVisible();
  await accessibility(page);
  await page.goto(hub + "/players/compare?a=28&b=936");
  await expect(verified).toHaveCount(1);
  await expect(community).toHaveCount(0);
  await optIn.check();
  await expect(community).toHaveCount(1);
  await optIn.uncheck();
  await expect(community).toHaveCount(0);
  await page.goto(hub + "/results?source=community");
  await expect(community).toBeVisible();
  await expect(verified).toHaveCount(0);
});

test("series with implausible dates stay on their original event with a visible source explanation", async ({
  page,
}) => {
  await page.goto(hub + "/tournaments/30");
  const dates = page.locator("details").filter({ hasText: "series dates need review" });
  await dates.locator("summary").click();
  await expect(dates).toContainText("2023-01-09");
  await expect(page.getByText("Final standings", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Esports Earnings · Placements/ })).toHaveAttribute(
    "href",
    /masters-of-arena-5/,
  );
  await accessibility(page);
});
test("DE source checks explain missing series, excluded records and the surviving editions", async ({
  page,
}) => {
  await page.goto(hub + "/coverage#de-coverage");
  const section = page.locator("#de-coverage");
  await expect(section.getByRole("link", { name: "Players matched to a roster" })).toHaveAttribute(
    "href",
    hub + "/players?era=de",
  );
  await section.locator("summary").filter({ hasText: "Excluded source records" }).click();
  await expect(section.getByText("NAC 2 LAN")).toBeVisible();
  await accessibility(page, "#de-coverage");
  await section.getByText("NAC 2 LAN").click();
  await expect(page.getByRole("link", { name: /Open Nili/ })).toHaveAttribute(
    "href",
    hub + "/tournaments/58",
  );
  await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
  await page.goto(hub + "/coverage#de-coverage");
  await section.getByRole("link", { name: /Rusaoc Cup 139/ }).click();
  await expect(page.getByRole("heading", { name: "Known finishers" })).toBeVisible();
  await expect(page.getByText(/Other participants and individual scores are unknown/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Payout table/ })).toHaveAttribute(
    "href",
    /69513-rusaoc-cup-139/,
  );
  await accessibility(page);
  await page.goto(hub + "/tournaments?q=T90+Titans+League+4%3A+Platinum+League");
  await expect(page.locator("a[href='/games/aoe2/tournaments/780']").first()).toBeVisible();
  await expect(page.locator("a[href='/games/aoe2/tournaments/774']")).toHaveCount(0);
});
test("rating history exposes exact dated changes, keyboard browsing, a queryable comparison and spoiler control", async ({
  page,
}) => {
  await page.goto(hub + "/players/28?view=career");
  const history = page.getByRole("region", { name: "Rating history" });
  const slider = history.getByRole("slider", { name: "Inspect tournament Elo by series" });
  await expect(slider).toBeVisible();
  await history.getByRole("combobox", { name: "Rating period" }).selectOption("2026");
  await slider.press("End");
  const end = Number(await slider.getAttribute("max"));
  await expect(slider).toHaveValue(String(end));
  await slider.press("ArrowLeft");
  await expect(slider).toHaveValue(String(end - 1));
  await history.getByRole("button", { name: "Next rated series" }).click();
  await expect(slider).toHaveValue(String(end));
  await slider.press("Home");
  await expect(slider).toHaveValue("0");
  await expect(history.getByRole("button", { name: "Previous rated series" })).toBeDisabled();
  await history.getByRole("button", { name: "Highest" }).click();
  await expect(slider).toHaveAttribute("aria-valuetext", /Elo, .+ against/);
  await expect(history.getByRole("link", { name: "Head to head" })).toHaveAttribute(
    "href",
    /players\/compare\?a=28&b=\d+/,
  );
  await history.getByRole("button", { name: "Latest" }).click();
  await expect(slider).toHaveValue(String(end));
  await accessibility(page);
  await page.getByRole("button", { name: "Hide scores", exact: true }).first().click();
  await expect(history).not.toBeVisible();
  await page.getByRole("button", { name: "Reveal career results" }).click();
  await expect(history).toBeVisible();
});
test("World Clan League and Escape Champions League separate team results from singles", async ({ page }) => {
  const series = hub + "/tournaments/series";
  await page.goto(series + "/world-clan-league");
  const headings = page.getByRole("heading", { level: 3, name: /World Clan League/ });
  await expect(headings).toHaveText([7, 6, 5, 4, 3, 2, 1].map((n) => "World Clan League " + n));
  await expect(page.getByRole("heading", { name: "Main event winners" })).toHaveCount(0);
  const checking = () =>
    page.waitForResponse((r) => new URL(r.url()).pathname === "/api/v1/aoe2/feed/tournaments");
  await Promise.all([
    checking(),
    page.getByRole("link", { name: "Team standings", exact: true }).first().click(),
  ]);
  await expect(page).toHaveURL(/\/tournaments\/100#standings$/);
  await expect(page.locator("#standings li.row-link")).toHaveCount(4);
  await expect(page.getByRole("heading", { name: "Rated 1v1 matches" })).toBeVisible();
  await page.goto(series + "/ecl");
  await expect(page.getByRole("link", { name: "Team standings", exact: true })).toHaveCount(11);
  await accessibility(page);
  await Promise.all([checking(), page.goto(hub + "/tournaments/103")]);
  await page.locator("#standings").getByRole("link", { name: "TyRanT Legends" }).click();
  const finals = page.locator("#team-results").getByRole("link", { name: /War is Coming/i });
  await expect(finals).toHaveCount(2);
  await expect(page.locator("#team-results")).toContainText("TyRanT Warlords");
  await expect(page.locator("#team-results")).toContainText("TyRanT Legends");
  await accessibility(page);
  await page.getByRole("button", { name: "Hide scores" }).click();
  await expect(finals).toHaveCount(0);
});

test("guest lineups connect the ladder, bracket and bonus events without exposing a result", async ({
  page,
}) => {
  await page.goto(hub + "/tournaments/kings-gauntlet");
  await expect(page.getByRole("link", { name: "Watch the final" })).toHaveAttribute(
    "href",
    /^https:\/\/www\.youtube\.com\//,
  );
  await expect(page.getByText("2–3", { exact: true })).toBeVisible();
  await accessibility(page);
  await page.getByRole("button", { name: "Hide scores" }).click();
  await expect(page.getByRole("link", { name: "Watch the final" })).toHaveCount(0);
  await page.getByRole("link", { name: "4v4 showmatch" }).click();
  await page.getByRole("button", { name: "Reveal team standings" }).click();
  await expect(page.locator("#standings")).toContainText("Lowko");
  await page.getByRole("link", { name: "Free-for-all", exact: true }).click();
  await page.getByRole("button", { name: "Reveal standings" }).click();
  await expect(page.locator("#standings")).toContainText("uThermal");
  await page.getByRole("link", { name: "Ladder race", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reveal team standings" })).toBeVisible();
});

test("players from unlinked rosters keep separate evidence when starting a community profile", async ({
  page,
}) => {
  await page.goto(hub + "/players");
  const search = page.getByRole("textbox", { name: "Search players, aliases or teams" });
  await search.fill("Grubby");
  await expect(page.getByRole("heading", { name: "Names from event lineups" })).toBeVisible();
  await page.goto(hub + "/players?view=lineups&q=Grubby");
  await expect(page.getByRole("link", { name: /^Suggest profile for Grubby at/ })).toHaveCount(3);
  await accessibility(page);
  await page.getByRole("textbox", { name: /Search lineups by player/ }).fill("Grubby");
  await page
    .getByRole("link", { name: "Suggest profile for Grubby at The King’s Gauntlet", exact: true })
    .click();
  await expect(page.getByLabel("Player handle")).toHaveValue("Grubby");
  await expect(page.getByLabel("Evidence link")).toHaveValue(
    "https://www.esportsearnings.com/tournaments/74348-the-kings-gauntlet",
  );
  await expect(page.getByLabel("DE profile ID")).toHaveValue("");
});

test("score preferences apply to the first paint even while app scripts are delayed", async ({ page }) => {
  for (const hidden of [false, true]) {
    const target = hub + "/tournaments/915";
    const delay = Promise.withResolvers<void>();
    await page.route(/\/_next\/static\/.*\.js(?:\?|$)/, async (route) => {
      await delay.promise;
      await route.continue();
    });
    try {
      await page.goto(target, { waitUntil: "commit" });
      const result = page.locator("summary[title*='Grand Final']").first();
      await expect(result).toHaveCount(1);
      await expect(result).toHaveCSS("visibility", hidden ? "hidden" : "visible");
    } finally {
      delay.resolve();
    }
    await page.waitForLoadState("load");
    await page.unroute(/\/_next\/static\/.*\.js(?:\?|$)/);
    if (!hidden) {
      await page.getByRole("button", { name: "Hide scores" }).click();
      await expect(page.getByRole("button", { name: "Show scores" })).toBeVisible();
    } else {
      await expect(page.getByRole("button", { name: "Show scores" })).toBeVisible();
      await expect(page.locator("summary[title*='Grand Final']").first()).toContainText("Reveal score");
    }
  }
});

test("AoE2 navigation keeps the current tab in view and groups all sections", async ({ page }) => {
  await page.goto(hub);
  const primary = page.getByRole("navigation", { name: "Age of Empires II" });
  const menu = page
    .getByLabel("All sections for AoE2", { exact: true })
    .filter({ has: page.locator("svg") })
    .first();
  const links = page.getByRole("navigation", { name: "All sections for AoE2" });
  await expect(primary.getByRole("link", { name: "Overview" })).toBeVisible();
  await menu.click();
  await expect(links.getByRole("link", { name: "Team results" })).toHaveAttribute(
    "href",
    hub + "/teams/history",
  );
  await expect(links.getByRole("link", { name: "Compare units" })).toHaveAttribute(
    "href",
    hub + "/tech-tree/compare",
  );
  await accessibility(page, "header, .aoe-sections, nav[aria-label='All sections for AoE2']");
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await menu.click();
  await links.getByRole("link", { name: "Countries" }).click();
  await expect(primary.getByRole("link", { name: "Countries" })).toHaveAttribute("aria-current", "page");
  await expect.poll(() => primary.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(1);
});

test("event history shows only documented finishes, protects spoilers and links to the player’s series", async ({
  page,
}) => {
  await page.goto(hub + "/players/28");
  const season = page.getByRole("combobox", { name: "Season", exact: true });
  await expect(season).toBeVisible();
  expect((await season.boundingBox())!.height).toBeGreaterThanOrEqual(42);
  await page.getByRole("button", { name: "Events", exact: true }).click();
  const panel = page.getByRole("region", { name: /Tournament history/ });
  await panel.getByRole("textbox", { name: "Filter by event or year" }).fill("Garrison");
  await panel.getByRole("combobox", { name: "Event role" }).selectOption("main");
  await panel.getByRole("combobox", { name: "Recorded placement" }).selectOption("1");
  const result = panel.getByRole("link", { name: /The Garrison 2026/ });
  await expect(result).toHaveAttribute("href", hub + "/tournaments/915?player=28#event-results");
  await expect(result).toContainText(/Main event.*1st.*4–0.*14–7/);
  await page.reload();
  await expect(panel.getByRole("textbox")).toHaveValue("Garrison");
  await panel.getByRole("button", { name: "Hide scores" }).click();
  await expect(panel.getByLabel("Recorded placement")).toHaveCount(0);
  await expect(result).not.toContainText("1st");
  await expect(result).not.toContainText("14–7");
  await panel.getByRole("button", { name: "Show scores" }).click();
  await expect(result).toContainText(/Main event.*1st.*4–0.*14–7/);
  await accessibility(page);
  await result.click();
  await expect(page.getByRole("button", { name: /Hera.*Remove player filter/ })).toBeVisible();
  await expect(page.locator("#event-results summary")).toHaveCount(4);
});
test("player record checks trace held dates back to the event and prefill an evidence report", async ({
  page,
}) => {
  await page.goto(hub + "/coverage");
  await page.getByRole("link", { name: /^Check player records/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Player records");
  const select = page.getByRole("combobox", { name: "Record to check" });
  await select.selectOption("dates");
  await page.getByRole("textbox", { name: /^Search records/ }).fill("Jupy");
  await page.reload();
  await expect(select).toHaveValue("dates");
  const row = page.locator("#directory li").filter({ hasText: "Jupy" });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Different dates");
  await expect(row).toContainText("Jan 9, 2023");
  await expect(row).toContainText("Apr 2, 2021");
  await expect(row.getByRole("link", { name: /Masters of Arena/ })).toHaveAttribute(
    "href",
    /tournaments\/30\?player=902/,
  );
  await accessibility(page);
  await row.getByRole("link", { name: "Add evidence for Jupy" }).click();
  await expect(page.getByRole("textbox", { name: "Page or name" })).toHaveValue(
    /Jupy.*Elo ID 902.*Event #30.*Masters of Arena/,
  );
  await expect(page.getByLabel("What needs to change?")).toHaveValue("");
});
test("a disputed tournament date opens both sources and an addressed evidence form", async ({ page }) => {
  const lead = dateLeads[0];
  test.skip(!lead, "No open disputes in this release");
  const catalog = Promise.withResolvers<void>();
  await page.route("**/api/v1/aoe2/catalog", async (route) => {
    await catalog.promise;
    await route.continue();
  });
  const search = page.getByRole("textbox", { name: "Search events or players" });
  try {
    await page.goto(hub + "/tournaments", { waitUntil: "domcontentloaded" });
    await search.click();
    await search.fill(lead.name);
    await expect(search).toHaveValue(lead.name);
    await expect(page.getByText("Loading filtered tournaments…")).toBeVisible();
  } finally {
    catalog.resolve();
  }
  const links = page.getByRole("complementary", { name: "Dates to confirm" });
  await expect(page.getByText("1 event awaiting confirmation", { exact: true })).toBeVisible();
  await expect(search).toHaveValue(lead.name);
  await links.getByRole("link", { name: lead.name + " · Check sources →" }).click();
  const subject = page.locator("#check-" + lead.slug);
  await expect(subject).toBeInViewport();
  for (const entry of lead.reports) {
    await expect(subject.getByRole("link", { name: entry.source })).toHaveAttribute("href", entry.href);
    await expect(subject.locator('time[datetime="' + entry.date + '"]')).toBeVisible();
  }
  await accessibility(page, "#date-checks");
  await subject.getByRole("link", { name: "Add evidence for " + lead.name }).click();
  await expect(page.getByRole("combobox", { name: "Category", exact: true })).toHaveValue("Tournament");
  await expect(page.getByRole("textbox", { name: "Page or name" })).toHaveValue(
    lead.name + " · " + lead.field,
  );
  await expect(page.getByLabel("What needs to change?")).toHaveValue("");
  await page.goto(hub + "/coverage?dates=unknown-id#suggest");
  await expect(page.getByRole("textbox", { name: "Page or name" })).toHaveValue("");
});

test("global search locates an account outside the singles ladder without downloading every board", async ({
  page,
}) => {
  const { readFileSync } = await import("node:fs");
  const { gunzipSync } = await import("node:zlib");
  const singles: unknown[][] = JSON.parse(
    gunzipSync(readFileSync("public/aoe2/ladder/rm_1v1.bin")).toString(),
  ).rows;
  const ids = new Set(singles.map((row) => row[1]));
  const known = JSON.parse(readFileSync("src/content/aoe2/linked-ladders.json", "utf8"));
  for (const { profile } of known.rows) ids.add(profile);
  const teams: unknown[][] = JSON.parse(
    gunzipSync(readFileSync("public/aoe2/ladder/rm_team.bin")).toString(),
  ).rows;
  const id = teams.find((row) => !ids.has(row[1]))![1] as number;
  const lookups: string[] = [],
    full: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith("/aoe2/search/")) lookups.push(url.pathname);
    if (url.pathname.startsWith("/aoe2/ladder/")) full.push(url.pathname);
  });
  await page.goto(hub);
  await page.getByRole("button", { name: /Search players, events/ }).click();
  const search = page.getByRole("dialog", { name: "Search OpenBracket" });
  const input = search.getByRole("combobox");
  await input.fill("DE #" + id);
  const target = search
    .getByRole("group", { name: "DE accounts · All ladders" })
    .getByRole("option", { name: new RegExp("DE #" + id) })
    .first();
  const path = hub + "/ladder?mode=rm_team&profile=" + id;
  await expect(target).toHaveAttribute("href", path);
  await expect(search.getByRole("group", { name: "DE accounts · All ladders" })).toBeVisible();
  expect(full).toEqual([]);
  expect(lookups).toEqual(["/aoe2/search/" + (id % 128) + ".bin"]);
  await accessibility(page, "dialog");
  await target.click();
  const card = page.getByRole("region", { name: "Ranked account" });
  await expect(card.getByText("DE #" + id, { exact: false })).toBeVisible();
  await page.goto(hub + "/ladder?q=%23" + id);
  await expect(
    page.getByRole("region", { name: "On other ladders" }).getByRole("link").first(),
  ).toHaveAttribute("href", path);
  await accessibility(page);
});

test("checking other ranks uses the exact DE account, keeps focus and skips full ladder downloads", async ({
  page,
}) => {
  await page.goto(hub + "/ladder?mode=rm_1v1&profile=199325");
  const card = page.getByRole("region", { name: "Ranked account" });
  await expect(card.getByText(/DE #199325/)).toBeVisible();
  const urls: string[] = [];
  page.on("request", (r) => {
    if (/\/aoe2\/(?:ladder|search)\//.test(r.url())) urls.push(new URL(r.url()).pathname);
  });
  await card.getByRole("button", { name: "Find this account on other ladders" }).click();
  await expect(card.getByRole("region", { name: "Other rankings" })).toBeFocused();
  await expect(card.getByRole("link", { name: /Random Map · Team/ })).toHaveAttribute(
    "href",
    hub + "/ladder?mode=rm_team&profile=199325",
  );
  expect(urls).toEqual(["/aoe2/search/" + (199325 % 128) + ".bin"]);
  await accessibility(page);
});

test("a single replacement input survives the player index arriving late", async ({ page }) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/api/v1/aoe2/catalog", async (route) => {
    await promise;
    await route.continue();
  });
  try {
    await page.goto(hub + "/players", { waitUntil: "domcontentloaded" });
    const search = page.getByRole("textbox", { name: "Search players, aliases or teams" });
    await expect(search).toBeEnabled();
    await search.focus();
    await search.evaluate((el: HTMLInputElement) => {
      // Some input methods replace the DOM value and deliver one input
      // event without a preceding keypress or beforeinput.
      el.value = "L_Clan_Shmeker";
      el.dispatchEvent(
        new InputEvent("input", { bubbles: true, inputType: "insertReplacementText", data: el.value }),
      );
    });
    await expect(page).toHaveURL(/q=L_Clan_Shmeker/);
    resolve();
    await expect(page.getByRole("row")).toHaveCount(2);
    await expect(search).toHaveValue("L_Clan_Shmeker");
    await expect(search).toBeFocused();
    await expect(page.locator('main a[href="/games/aoe2/players/1"]')).toHaveCount(1);
  } finally {
    resolve();
  }
});
test("match schedule converts published times, isolates personal follows and protects calendar spoilers", async ({
  page,
}) => {
  const { readFile } = await import("node:fs/promises");
  await page.goto(hub + "/players/28");
  await page.getByRole("button", { name: "Follow Hera", exact: true }).click();
  await page.goto(hub + "/schedule?when=all&event=king-of-europe-2027");
  await expect(page.getByRole("heading", { name: "Match schedule" })).toBeVisible();
  const matches = page.locator(".fixture-row");
  await expect(matches).toHaveCount(15);
  const match = matches.filter({ hasText: "DauT vs Hera" });
  await expect(match).toContainText("18:15");
  await expect(match.getByRole("link", { name: /Open channel/ })).toHaveAttribute(
    "href",
    "https://twitch.tv/twestaoe",
  );
  await page.getByRole("button", { name: "UTC", exact: true }).click();
  await expect(match).toContainText("17:15");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    match.getByRole("button", { name: /to calendar/ }).click(),
  ]);
  const raw = (await readFile(await file.path(), "utf8")).replaceAll("\r\n ", "");
  expect(raw).toContain("DTSTART:20270108T171500Z");
  expect(raw).toContain("King of Europe 2027 · DauT vs Hera");
  expect(raw).toContain("#results/R16-8");
  await filters(page);
  await page.getByRole("button", { name: "Following", exact: true }).click();
  await expect(matches).toHaveCount(1);
  await expect(match).toBeVisible();
  await accessibility(page);
  await page.reload();
  await expect(match).toContainText("17:15");
  await page.getByRole("button", { name: "Hide scores", exact: true }).click();
  await expect(matches).toHaveCount(1);
  await expect(matches.first()).not.toContainText("Hera");
  const [hidden] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Save start to calendar" }).click(),
  ]);
  const redacted = await readFile(await hidden.path(), "utf8");
  expect(redacted).not.toMatch(/Hera|DauT/);
  expect(redacted).toContain("DTSTART:20270108T171500Z");
  await page.getByRole("button", { name: "Reveal match", exact: true }).click();
  await match.getByRole("link", { name: "DauT vs Hera" }).click();
  await expect(page).toHaveURL(/\/tournaments\/king-of-europe-2027#results\/R16-8$/);
});

test("a fresh scorer signal surfaces an unscheduled match, and a failed refresh preserves the schedule", async ({
  page,
}) => {
  const event = "/tournaments/visible-score-test";
  const now = new Date().toISOString();
  const day = now.slice(0, 10);
  let reads = 0;
  await page.route("**/api/v1/aoe2/local", (route) => {
    reads++;
    if (reads > 1) return route.fulfill({ status: 503 });
    return route.fulfill({
      json: {
        events: [
          {
            name: "Published draw",
            start: day,
            end: day,
            href: event,
            slug: "visible-score-test",
            liveAt: now,
            entrants: [],
            status: "live",
            participants: 2,
            series: null,
          },
        ],
        matches: [],
        fixtures: [
          {
            event,
            id: "match:game1",
            matchId: "game1",
            title: "Aster vs River",
            status: "live",
            channel: "https://twitch.tv/openbracket",
          },
          {
            event,
            id: "match:game2",
            matchId: "game2",
            title: "Juniper vs Willow",
            startsAt: now,
            status: "pending",
          },
        ],
      },
    });
  });
  await page.goto(hub + "/schedule?when=all&event=visible-score-test");
  const live = page.getByRole("region", { name: "Live matches" });
  await expect(live.getByText("Aster vs River")).toBeVisible();
  await expect(live.getByText("Juniper vs Willow")).toHaveCount(0);
  await expect(live.getByRole("button", { name: /to calendar/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Refresh schedule" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Couldn’t update the schedule" })).toBeVisible();
  await expect(page.locator(".fixture-row")).toHaveCount(2);
  await page.getByRole("textbox", { name: "Search schedule" }).fill("juniper");
  await expect(page.locator(".fixture-row")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Juniper vs Willow" })).toBeVisible();
  expect(reads).toBe(2);
});

test("compact filters leave room for the season and search hints at 320 pixels", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto(hub + "/players/28");
  const season = page.getByRole("combobox", { name: "Season", exact: true });
  await expect(season).toBeEnabled();
  // A zero flex basis let this select collapse to its arrow alone, with no page overflow.
  expect((await season.boundingBox())!.width).toBeGreaterThanOrEqual(104);
  await season.selectOption("de");
  await expect(page).toHaveURL(/[?&]year=de\b/);
  await fits(page);

  for (const [route, name] of [
    ["/", "Search tournaments, organizers or players"],
    [hub + "/ladder", "Search handle or profile ID"],
    [hub + "/civilizations", "Search civilizations, units, bonuses or specialties"],
  ]) {
    await page.goto(route);
    const input = page.getByRole("textbox", { name, exact: true });
    await expect(input).toBeVisible();
    const available = await input.evaluate(async (element: HTMLInputElement) => {
      await document.fonts.ready;
      const style = getComputedStyle(element);
      const canvas = document.createElement("canvas").getContext("2d")!;
      canvas.font = [style.fontWeight, style.fontSize, style.fontFamily].join(" ");
      const content = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return content - canvas.measureText(element.placeholder).width;
    });
    expect(available, name).toBeGreaterThanOrEqual(-1);
    if (route === "/") {
      const table = page.getByRole("table", { name: "Tournaments table" });
      await expect(table).toBeVisible();
      // Community badges and the largest prize must fit at the same time.
      expect(
        await table.evaluate((el) => el.parentElement!.scrollWidth - el.parentElement!.clientWidth),
      ).toBeLessThanOrEqual(1);
    }
    await fits(page);
  }
});
test("a mobile correction opens the form first and refreshes the archive only when visible", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const reads = new Set<string>();
  page.on("request", (req) => {
    const path = new URL(req.url()).pathname;
    if (/^\/api\/v1\/aoe2\/(catalog|local|feed\/players|feed\/tournaments)$/.test(path)) {
      reads.add(path.split("/").at(-1)!);
    }
  });
  await page.goto(hub + "/coverage?tournament=example-cup#suggest");
  const subject = page.getByRole("textbox", { name: "Page or name" });
  await expect(subject).toHaveValue("/tournaments/example-cup");
  await expect(subject).toBeInViewport();
  const note = page.getByLabel("What needs to change?");
  await note.fill("The organizer moved the final to Sunday.");
  expect([...reads]).toEqual([]);
  await page.getByRole("heading", { name: "Competition coverage", exact: true }).scrollIntoViewIfNeeded();
  await expect.poll(() => [...reads].sort()).toEqual(["catalog", "local", "players", "tournaments"]);
  await expect(note).toHaveValue("The organizer moved the final to Sunday.");
});
