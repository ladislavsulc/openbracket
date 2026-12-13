import { test } from "node:test";
import assert from "node:assert/strict";
import { parseResults, parseStandings } from "./results.mjs";

const event = { id: 8, name: "River & Sky" };
const fixture = `
<!doctype html>
<html>
<head><link rel="canonical" href="https://aoe-elo.com/tournament/8/River--Sky" /></head>
<body>
<h1>River &amp; Sky</h1>
<table>
<caption>Rated series of River &amp; Sky, latest first</caption>
<tbody>
<tr><th>Final (Bo3)</th></tr>
<tr><th>Jun 26, 2026</th></tr>
<tr>
  <td>1975</td><td>+7</td><td><a href="/player/9/A">A</a></td><td class="text-match-win">2</td>
  <td class="text-match-loss">1</td><td><a href="/player/7/B">B</a></td><td>−7</td><td>2008</td>
</tr>
<tr><th>Semifinal (Bo3)</th></tr>
<tr>
  <td>2008</td><td>±0</td><td><a href="/player/7/B">B</a></td><td class="text-match-win">0</td>
  <td class="text-match-loss">0</td><td><a href="/player/5/C">C</a></td><td>±0</td><td>1900</td>
</tr>
<tr><td colspan="8">(Forfeit win for B)</td></tr>
</tbody>
</table>
<div>
  <p>3</p><p>Players</p><p>2</p><p>Series</p><p>3</p><p>Games</p>
  <p>$2,000</p><p>Prize Money</p>
  <p><b>1.</b> <a href="/player/9/A">A</a></p>
  <p><b>2.</b> <a href="/player/7/B">B</a></p>
  <h3>Players</h3>
  <ul>
    <li><span role="img" aria-label="CA"></span><a href="/player/9/A">A</a></li>
    <li><a href="/player/7/B">B</a></li>
    <li><a href="/player/5/C">C</a></li>
  </ul>
</div>
<script>throw Error("do not execute")</script>
</body></html>`;

test("extracts numeric series, decisions and stated podium from an event with escaped text", () => {
  const result = parseResults(fixture, event);
  assert.deepEqual(result.players, [5, 7, 9]);
  assert.deepEqual(result.podium, [9, 7]);
  assert.deepEqual(result.countries, { 9: "CA" });
  assert.equal(result.prize, 2000);
  assert.equal(result.series, 2);
  assert.equal(result.games, 3);
  assert.deepEqual(result.rows[0], {
    date: "2026-06-26",
    round: "Final",
    bestOf: 3,
    a: 9,
    b: 7,
    scoreA: 2,
    scoreB: 1,
    winner: 9,
    decision: null,
    changeA: 7,
    changeB: -7,
    ratingA: 1975,
    ratingB: 2008,
  });
  assert.equal(result.rows[1].date, "2026-06-26");
  assert.equal(result.rows[1].winner, 7);
  assert.equal(result.rows[1].decision, "forfeit");
  assert.equal(result.rows[1].changeA, 0);
});

test("incomplete or misdirected pages never replace published results", () => {
  assert.throws(() => parseResults(fixture, { ...event, id: 7 }), /ID/);
  assert.throws(() => parseResults(fixture, { ...event, name: "Another" }), /name/);
  assert.throws(() => parseResults(fixture.replace("aoe-elo.com", "example.org"), event), /ID/);
  assert.throws(() => parseResults(fixture.replace("<p>2</p>", "<p>3</p>"), event), /disagree/);
  assert.throws(
    () => parseResults(fixture.replace("/player/9/A", "/player/11/D"), event),
    /Unknown competitor/,
  );
  assert.throws(() => parseResults(fixture.replace(">2</td>", ">?</td>"), event));
  assert.throws(() => parseStandings(fixture, []));
});

test("a standings refresh cross-checks public IDs, ignores unrelated fields and rejects reference changes", () => {
  const people = Array.from({ length: 420 }, (_, i) => ({
    id: i + 1,
    name: "Name " + (i + 1),
    countryCode: "ca",
    aliases: [],
  }));
  const rows = people.slice(0, 180).map((person, i) => ({
    ...person,
    rank: i + 1,
    previousRank: null,
    elo: 2000,
    series: 13,
    wins: 9,
    tournaments: 8,
    change: 5,
    aliases: ["Alias " + i],
    eloByWeek: Array(26).fill(2000),
    extra: "do not import",
  }));
  function make(players) {
    const data = JSON.stringify([1, JSON.stringify({ players, rows })]);
    return "<h2>1v1 Leaderboard</h2><script>self.__next_f.push(" + data + ")</script>";
  }
  const input = [{ ...people[0], aliases: "$d:props:rows:0:aliases" }, ...people.slice(1)];
  const result = parseStandings(make(input), people);
  assert.equal(result.entries.length, 420);
  assert.deepEqual(result.entries[0].aliases, ["Alias 0"]);
  assert.equal(JSON.stringify(result).includes("do not import"), false);
  assert.throws(() => parseStandings(make(input), people.slice(1)), /Unknown leaderboard/);
  assert.throws(
    () =>
      parseStandings(make([...people.slice(0, 419), { ...people[419], aliases: "$x:rows:1:aliases" }]), people),
    /No matching/,
  );
});
