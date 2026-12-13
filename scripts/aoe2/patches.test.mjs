import test from "node:test";
import assert from "node:assert/strict";
import { releasePage, releaseMetadata, releasesUrl } from "./patches.mjs";

const url = "https://www.ageofempires.com/news/age-of-empires-ii-definitive-edition-update-188329/";
const title = "Age of Empires II: Definitive Edition &#8211; Update 188329";
const row = { version: "188329", kind: "Update", url };
const article = `<link rel="canonical" href="${url}"><meta property="article:published_time" content="2026-10-27T10:00:00-07:00"/>
  <h1 class="article__title">${title}</h1>
  <h2>Balance Changes</h2><h3><img src="local.webp"><strong>Mapuche</strong></h3>
  <p>Franks</p><h3>Multiplayer</h3><h3>Pathfinding</h3>`;

test("index accepts only published, numbered AoE2 DE updates", () => {
  const listing =
    [
      title,
      title.replace("Update", "Update Preview"),
      title.replace("II:", "III:"),
      title.replace("Definitive Edition", "HD Edition"),
    ]
      .map((name) => `<a class="post__link" href="${url}"><h3 class="post__title">${name}</h3></a>`)
      .join("") + `<a class="pagination__number" href="${releasesUrl}&paged=34">34</a>`;
  const { links, last } = releasePage(listing);
  assert.deepEqual(links, [row]);
  assert.equal(last, 34);
  assert.throws(() => releasePage(listing.replace(url, "https://wrong.example/posts/")));
  assert.throws(() => releasePage("No results"));
});

test("records identifiers, publication dates and recognized headings only", () => {
  const data = releaseMetadata(article, row);
  assert.deepEqual(data, {
    ...row,
    date: "2026-10-27",
    civilizations: ["Mapuche"],
    maps: [],
    topics: ["Balance", "Multiplayer", "Pathfinding"],
  });
  assert.throws(() => releaseMetadata(article.replace("2026-10-27", "2026-02-31"), row));
  assert.throws(() => releaseMetadata(article, { ...row, version: "188330" }));
  assert.throws(() => releaseMetadata(article.replace(url, "https://other.example/"), row));
});

test("maps come from a named map section, including older accordion labels", () => {
  const data = releaseMetadata(
    article +
      `<p><b>Amazon</b></p><h3>New Maps!</h3>
    <span class="accordion__title">🌐 Land Nomad</span><strong>Yucatan:</strong>
    <strong>City Of Lakes</strong><h5>River Divide</h5><p>Earth</p>
    <h3>Random Map Scripting</h3><strong>Coastal</strong>`,
    row,
  );
  assert.deepEqual(data.maps, ["City of Lakes", "Land Nomad", "River Divide", "Yucatán"]);
});
