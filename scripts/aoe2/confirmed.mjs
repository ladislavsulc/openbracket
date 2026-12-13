// Each entry was checked against an independent standings page and the
// individual match sheet. IDs identify people, never display names. If a
// final changes the old decision must stop applying on the next compilation.
const earnings = (id, winner, runner, day, slug, options) => [
  id,
  {
    winner,
    runner,
    day,
    end: day,
    source: "Esports Earnings",
    url: "https://www.esportsearnings.com/tournaments/" + slug,
    checked: "2026-12-12",
    ...options,
  },
];

// The NAC 2 match tables give the pair and score but no match days.
// Corroborate only these exact finals. Leave the other series undated.
const qualifier = (winner, day) => ({
  winner,
  runner: 5,
  day,
  end: day,
  score: [5, 1],
  allowUndated: true,
  checked: "2026-12-13",
  source: "Liquipedia · F1Re results",
  url: "https://liquipedia.net/ageofempires/F1Re/Results",
  note: "The Elo match sheet omits dates. The independent result lists this 5–1 final on " + day + ".",
});

export const confirmed = new Map([
  [8, qualifier(16, "2018-11-11")],
  [9, qualifier(1, "2018-12-23")],
  [
    824,
    {
      winner: 21,
      runner: 445,
      day: "2025-07-30",
      checked: "2026-12-12",
      source: "Challonge",
      url: "https://challonge.com/linghecup/standings",
    },
  ],
  earnings(789, 55, 635, "2025-03-30", "72051-master-of-hyperrandom-2"),
  earnings(686, 603, 1195, "2024-03-23", "67344-india-1v1-cup-gold-league"),
  earnings(685, 731, 65, "2024-03-10", "67215-swidden-cup"),
  earnings(644, 55, 245, "2023-12-03", "65590-cake-cup-3"),
  earnings(633, 651, 976, "2024-01-19", "66568-the-holly-jolly-christmas-cup"),
  earnings(612, 851, 605, "2023-11-26", "65512-coupe-de-france-2"),
  earnings(606, 635, 4, "2024-01-20", "66578-blue-carbon-cup"),
  earnings(571, 1093, 1497, "2023-08-05", "63689-valhalla-cup-2"),
  earnings(553, 1347, 1051, "2023-04-29", "61202-dreamhack-melbourne-2023-aoe-ii-byoc", {
    note: "The prize listing labels two players as second. Noszombie played HamRTime in the grand final.",
  }),
  earnings(543, 782, 1201, "2023-05-07", "61329-queens-clash-2-gold-league"),
  earnings(484, 31, 12, "2022-12-21", "57962-double-cup-3", {
    end: null,
    note: "The prize listing ends on December 20. The rated final is dated December 21.",
  }),
  earnings(490, 129, 503, "2022-11-17", "57168-fishermans-cup", {
    note: "The prize listing starts on September 16 and uses the name Nanimaren for pete_martell.",
  }),
  earnings(411, 273, 936, "2022-09-16", "55683-aorus-league-5", {
    note: "The prize listing starts on September 2. Earlier rated matches begin in August.",
  }),
  earnings(402, 69, 963, "2022-07-31", "54661-ptt-cup-14-main-cup"),
  earnings(398, 5, 4, "2022-06-16", "53448-aorus-league-4", {
    end: null,
    note: "The prize listing ends on June 15. The rated final is dated June 16.",
  }),
  earnings(359, 31, 27, "2022-04-03", "51920-deep-waters-pro-league-season-2"),
  earnings(349, 51, 31, "2022-02-17", "51456-master-of-hyperrandom"),
  earnings(346, 27, 273, "2021-11-21", "50198-aorus-league-2", { checked: "2026-12-13" }),
  earnings(295, 31, 30, "2021-10-27", "49425-double-cup-2", { checked: "2026-12-13" }),
  earnings(311, 445, 94, "2021-08-15", "48598-13th-ptt-cup", { checked: "2026-12-13" }),
  earnings(312, 27, 273, "2021-07-18", "48112-battle-of-hermanos", { checked: "2026-12-13" }),
  earnings(307, 16, 14, "2021-07-04", "47698-vns-master-cup-2021", { checked: "2026-12-13" }),
  earnings(297, 4, 27, "2021-06-14", "47318-aorus-league", {
    checked: "2026-12-13",
    note: "The prize listing starts on June 12. The results archive lists June 11.",
  }),
  earnings(235, 55, 752, "2020-12-13", "44590-salzz-cup-2", { checked: "2026-12-13" }),
  earnings(227, 149, 55, "2020-12-15", "44633-double-cup", {
    checked: "2026-12-13",
    end: null,
    note: "The prize listing ends on December 6. The rated final is dated December 15.",
  }),
  earnings(215, 55, 245, "2020-09-06", "43274-salzz-cup-1", {
    checked: "2026-12-13",
    note: "Prize sources differ. The results archive lists $200 and the prize listing totals $362.",
  }),
  earnings(197, 14, 16, "2020-09-27", "43526-ayre-age-league-season-one", {
    checked: "2026-12-13",
    note: "The prize listing covers August 22 to September 27 and totals $500. The rated series begin August 11. The archive lists $550.",
  }),
  earnings(600, 27, 153, "2020-03-21", "63692-argeking-2020-de", {
    checked: "2026-12-13",
    end: null,
    note: "The rated final is dated March 21. The prize listing ends on April 12 and Tournament Elo lists April 14.",
  }),
  earnings(601, 153, 92, "2020-04-11", "63693-argeking-2020-wk", { checked: "2026-12-13" }),
  earnings(174, 55, 31, "2019-01-05", "34133-rusaoc-cup-25", { checked: "2026-12-13" }),
  earnings(424, 55, 649, "2019-01-02", "34132-rusaoc-cup-23", { checked: "2026-12-13" }),
  earnings(423, 55, 99, "2018-12-30", "47265-rusaoc-cup-22", { checked: "2026-12-13" }),
  earnings(422, 245, 99, "2018-11-10", "47263-rusaoc-cup-20", { checked: "2026-12-13" }),
  earnings(421, 55, 99, "2018-04-21", "47222-rusaoc-cup-13", { checked: "2026-12-13" }),
  earnings(30, 29, 31, "2018-03-16", "33819-masters-of-arena-5", {
    checked: "2026-12-13",
    note: "The prize listing runs from January 1 to March 16 and totals $1,005. The rating source starts on January 27 and lists $225.",
  }),
  earnings(40, 29, 24, "2017-11-12", "25540-egm3-re", {
    checked: "2026-12-13",
    note: "The prize listing covers November 11–12. The results archive also includes earlier rounds.",
  }),
  earnings(23, 29, 25, "2017-08-26", "24434-escape-euro-cup-2017", {
    checked: "2026-12-13",
    allowUndated: true,
    score: [2, 1],
    note: "The prize listing dates the event to August 26 and totals $5,800. The rated sheet gives no match dates and lists $6,000.",
  }),
  earnings(38, 27, 1, "2017-02-16", "24693-egm-2", {
    checked: "2026-12-13",
    end: null,
    score: [3, 1],
    note: "The prize listing runs February 10–12. The rating source dates the final to February 16. The two sources agree on the winner and runner-up in that match.",
  }),
  earnings(39, 29, 1, "2017-01-22", "34543-egm-1", {
    checked: "2026-12-13",
    score: [3, 1],
    note: "The prize listing covers January 21–22. The rating archive also includes earlier rounds.",
  }),
  earnings(28, 29, 1, "2016-12-18", "24691-battle-for-angkor", {
    checked: "2026-12-13",
    score: [3, 0],
    note: "The prize listing covers December 17–18. The first rated games are dated December 13.",
  }),
  earnings(61, 5, 31, "2016-08-17", "24797-master-of-islands", {
    checked: "2026-12-13",
    end: null,
    score: [4, 3],
    note: "The prize listing covers May 2016, while the rated series run from June to August. The top two places match the score sheet for the final.",
  }),
  earnings(19, 29, 19, "2015-10-09", "14542-wsvg-maldives-2015-aoe2", {
    checked: "2026-12-13",
    end: "2015-10-10",
    score: [3, 2],
    note: "The prize listing dates the LAN event to October 6–10. The score sheet also includes games from July.",
  }),
  [
    77,
    {
      winner: 32,
      runner: 153,
      day: "2014-09-05",
      score: [4, 3],
      checked: "2026-12-13",
      source: "Liquipedia · Masters of Arena 2",
      url: "https://liquipedia.net/ageofempires/Masters_of_Arena/2",
    },
  ],
  [
    79,
    {
      winner: 2,
      runner: 27,
      day: "2013-07-02",
      score: [4, 3],
      checked: "2026-12-13",
      source: "Liquipedia · miguel results",
      url: "https://liquipedia.net/ageofempires/Miguel/Results",
      note: "The 2013 winner played as OnlyRooK. Both the alias record and the published career results link that name to miguel.",
    },
  ],
  [
    115,
    {
      winner: 60,
      runner: 285,
      day: "2005-08-08",
      score: [3, 2],
      checked: "2026-12-13",
      source: "Liquipedia · GeeK results",
      url: "https://liquipedia.net/ageofempires/GeeK/Results",
      note: "The two sources agree on the 3–2 result. The rating sheet dates the final to August 8, but the career record dates it to August 26.",
    },
  ],
  [
    116,
    {
      winner: 60,
      runner: 1,
      day: "2005-03-28",
      score: [1, 0],
      allowUndated: true,
      checked: "2026-12-13",
      source: "Liquipedia · Chris results",
      url: "https://liquipedia.net/ageofempires/Chris/Results",
      note: "The individual match sheet omits dates. The career record lists a 1–0 final on March 28, 2005.",
    },
  ],
  earnings(921, 79, 31, "2026-11-15", "75211-dynamic-battle-4-lan", {
    checked: "2026-12-13",
    score: [3, 1],
  }),
  earnings(137, 60, 273, "2002-12-09", "24782-mfo-aoc-tourney", {
    checked: "2026-12-13",
    allowUndated: true,
    score: [2, 0],
    note: "The MFO AOC Tourney payout table lists Chris and Capoch. The score sheet gives a 2–0 final without a match date.",
  }),
  earnings(136, 210, 386, "2002-11-03", "1387-wcg-2002-age-of-empires-ii", {
    checked: "2026-12-13",
    allowUndated: true,
    score: [1, 0],
    note: "The runner-up Play_Boys is listed as IamKen on the prize sheet. The singles bracket has no match dates.",
  }),
  earnings(142, 373, 205, "2001-12-09", "1393-wcg-2001-age-of-empire-ii", {
    checked: "2026-12-13",
    allowUndated: true,
    groupDay: "2001-12-06",
    score: [1, 0],
    note: "The published standings place IamKmkm ahead of iamgrunt. Only group matches have individual dates on this sheet.",
  }),
  earnings(147, 393, 362, "2000-10-13", "5032-wcg-challenge-2000-aoeii", {
    checked: "2026-12-13",
    end: "2000-10-15",
    score: [1, 0],
    note: "The grand final took place during the World Cyber Games Challenge. Its prize table lists IamJordan as the runner-up.",
  }),
  earnings(252, 923, 924, "2000-08-20", "38121-wgf-andquoti-gameandquot-finals", {
    checked: "2026-12-13",
    score: [1, 0],
    note: "The i-Game finals doubled as the Hong Kong preliminary for the World Cyber Games Challenge.",
  }),
]);
