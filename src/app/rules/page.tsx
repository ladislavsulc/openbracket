import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { BookOpen, Bot, Check, Gavel, X } from "lucide-react";
import {
  RulesSandbox,
  type SandboxInput,
  type SandboxPreset,
} from "@/components/rules/rules-sandbox";
import { GAME_LIST, GAMES } from "@/lib/games";
import {
  HERO_LEAD_DAYS,
  RECENT_RESULTS_WINDOW_DAYS,
  VISIBILITY_RULES_SUMMARY,
  VISIBILITY_RULES_VERSION,
} from "@/lib/rules/homepage-visibility";
import {
  FIELD_STRENGTH_FULL_TOP_RANKED_COUNT,
  FORMAT_DEPTH_BONUS,
  LAN_BONUS_POINTS,
  PRIZE_BENCHMARK_POINTS,
  QUALIFICATION_MODEL_BASE_POINTS,
  QUALIFICATION_MODEL_LABEL,
  SCALE_MAX_PARTICIPANTS,
  SCALE_MIN_PARTICIPANTS,
  TIER_CRITERION_MAX_POINTS,
  TIER_FORMULA_VERSION,
  TIER_SCORE_THRESHOLDS,
  TOURNAMENT_FORMAT_LABEL,
  VERIFIED_ORGANIZER_BONUS_POINTS,
  calculateTier,
  tierBandLabel,
  type TierCriterionId,
} from "@/lib/rules/tier-calculator";
import { TIERS } from "@/lib/types";
import type { Tier, VisibilityPlacement } from "@/lib/types";

export const metadata: Metadata = pageMetadata({
  title: "Rules, Tier Formula & Transparency Sandbox",
  description:
    "Every OpenBracket tier and homepage placement rule, published in plain English with a live sandbox. Deterministic formula v2026.1: no secret debates, no exceptions.",
  alternates: {
    canonical: "/rules",
  },
});

const CONTAINER = "mx-auto w-full max-w-[1380px] px-4 sm:px-6 lg:px-8";
const PANEL = "rounded-md border border-[#263042] bg-[#121720]";
const EYEBROW = "font-mono text-xs uppercase tracking-[0.18em] text-[#e5a93b]";
const TH =
  "px-4 py-3 text-left font-mono text-xs font-medium tracking-wider text-[#9aa5b6] uppercase";
const TD = "px-4 py-3 align-top text-sm text-[#f3f1ea]";
const NUM = "font-mono tabular-nums";
const TIER_ORDER: readonly Tier[] = ["Community", "C", "B", "A", "S"];

const PRESETS: readonly [SandboxPreset, ...SandboxPreset[]] = [
  {
    id: "king-of-europe",
    name: "King of Europe 2027",
    hint: "AoE2 · US$5,800 · 16 players · online",
    input: {
      game: "aoe2",
      prizePoolUsd: 5800,
      participantCount: 16,
      topRankedCount: 15,
      format: "single-elimination",
      qualificationModel: "invitational",
      isLan: false,
      verifiedOrganizer: true,
      startDate: "2027-01-08",
      endDate: "2027-01-10",
      status: "upcoming",
    },
  },
  {
    id: "ttl-6-platinum",
    name: "T90 Titans League 6: Platinum",
    hint: "AoE2 · US$100,000 · 24 players · online",
    input: {
      game: "aoe2",
      prizePoolUsd: 100_000,
      participantCount: 24,
      topRankedCount: 20,
      format: "groups-playoffs",
      qualificationModel: "mixed",
      isLan: false,
      verifiedOrganizer: true,
      startDate: "2027-02-01",
      endDate: "2027-03-28",
      status: "upcoming",
    },
  },
  {
    id: "dreamleague-s30",
    name: "DreamLeague Season 30",
    hint: "Dota 2 · US$750,000 · 24 teams · live",
    input: {
      game: "dota2",
      prizePoolUsd: 750_000,
      participantCount: 24,
      topRankedCount: 16,
      format: "swiss-playoffs",
      qualificationModel: "mixed",
      isLan: false,
      verifiedOrganizer: true,
      startDate: "2026-12-02",
      endDate: "2026-12-13",
      status: "live",
    },
  },
  {
    id: "pgl-major-singapore",
    name: "PGL Major Singapore 2026",
    hint: "CS2 · US$1,250,000 · arena LAN · live",
    input: {
      game: "cs2",
      prizePoolUsd: 1_250_000,
      participantCount: 32,
      topRankedCount: 24,
      format: "swiss-playoffs",
      qualificationModel: "mixed",
      isLan: true,
      verifiedOrganizer: true,
      startDate: "2026-11-24",
      endDate: "2026-12-13",
      status: "live",
    },
  },
  {
    id: "community-cup",
    name: "US$500 Community Cup",
    hint: "AoE2 · 8 players · open qualifier",
    input: {
      game: "aoe2",
      prizePoolUsd: 500,
      participantCount: 8,
      topRankedCount: 2,
      format: "single-elimination",
      qualificationModel: "open-qualifier",
      isLan: false,
      verifiedOrganizer: false,
      startDate: "2026-12-19",
      endDate: "2026-12-19",
      status: "upcoming",
    },
  },
];

const PRINCIPLES = [
  {
    icon: Gavel,
    title: "No secret admin debates",
    body: "A tier is never negotiated in a private channel. It is the arithmetic output of five published criteria, and the only way to change it is to change a published input or publish a new formula version.",
  },
  {
    icon: BookOpen,
    title: "No “just read the code”",
    body: "The engine is open source (MIT), but transparency should not require a compiler. Every weight, benchmark, and threshold is written on this page in plain English and shown live in the sandbox.",
  },
  {
    icon: Bot,
    title: "No AI logo policing",
    body: "No model scores your branding, your organizer bio, or your vibes. Only facts an organizer can verify ever enter the formula: prize pool, field, format, size, LAN, and verification.",
  },
] as const;

const CRITERIA: readonly { id: TierCriterionId; label: string; how: string }[] = [
  {
    id: "prize-pool",
    label: "Game-normalized prize pool",
    how: `Reaching a game's C / B / A / S prize benchmark earns ${PRIZE_BENCHMARK_POINTS.C} / ${PRIZE_BENCHMARK_POINTS.B} / ${PRIZE_BENCHMARK_POINTS.A} / ${PRIZE_BENCHMARK_POINTS.S} points. Between benchmarks the score interpolates on a log scale, below C it scales linearly from US$0, and above S it is capped. A US$5,800 AoE2 invitational is judged against AoE2's economy, a US$1.25M CS2 major against CS2's.`,
  },
  {
    id: "field-strength",
    label: "Top-ranked field strength",
    how: `${TIER_CRITERION_MAX_POINTS["field-strength"]} × min(topRankedCount, ${FIELD_STRENGTH_FULL_TOP_RANKED_COUNT}) ÷ ${FIELD_STRENGTH_FULL_TOP_RANKED_COUNT}. Every confirmed top-32 player or team counts until ${FIELD_STRENGTH_FULL_TOP_RANKED_COUNT}, when the criterion is full — so 15 of 16 invitees from the top 32 scores 23.4 of 25.`,
  },
  {
    id: "format-openness",
    label: "Format & competitive depth",
    how: `Open qualifier +${QUALIFICATION_MODEL_BASE_POINTS["open-qualifier"]}, mixed +${QUALIFICATION_MODEL_BASE_POINTS.mixed}, invitational +${QUALIFICATION_MODEL_BASE_POINTS.invitational}, plus bracket depth: single elimination +${FORMAT_DEPTH_BONUS["single-elimination"]}, round robin +${FORMAT_DEPTH_BONUS["round-robin"]}, double elimination +${FORMAT_DEPTH_BONUS["double-elimination"]}, groups + playoffs +${FORMAT_DEPTH_BONUS["groups-playoffs"]}, Swiss + playoffs +${FORMAT_DEPTH_BONUS["swiss-playoffs"]}. Capped at 15. A compact single-elimination invitational loses only here — never on the field it assembles.`,
  },
  {
    id: "event-scale",
    label: "Bracket scale",
    how: `${TIER_CRITERION_MAX_POINTS["event-scale"]} × (participantCount − ${SCALE_MIN_PARTICIPANTS}) ÷ (${SCALE_MAX_PARTICIPANTS} − ${SCALE_MIN_PARTICIPANTS}), clamped to 0–10. Four entrants score 0; 32 or more score 10.`,
  },
  {
    id: "production-trust",
    label: "Production & verification",
    how: `LAN event +${LAN_BONUS_POINTS}. Verified organizer +${VERIFIED_ORGANIZER_BONUS_POINTS}. Verification means a published organizer record with a stated, checkable reason — never a logo review.`,
  },
];

const PLACEMENT_STYLE: Record<VisibilityPlacement, string> = {
  hero: "border-[#e5a93b]/50 bg-[#e5a93b]/10 text-[#e5a93b]",
  "upcoming-feed": "border-[#38bdf8]/50 bg-[#38bdf8]/10 text-[#38bdf8]",
  "calendar-only": "border-[#263042] bg-[#1a212e] text-[#9aa5b6]",
};

const formatUsd = (usd: number): string =>
  `US$${Math.round(usd).toLocaleString("en-US")}`;

function describeInput(input: SandboxInput): string {
  const parts = [
    GAMES[input.game].shortName,
    formatUsd(input.prizePoolUsd),
    `${input.participantCount} players`,
    `${input.topRankedCount} top-32`,
    TOURNAMENT_FORMAT_LABEL[input.format],
    QUALIFICATION_MODEL_LABEL[input.qualificationModel],
    input.isLan ? "LAN" : "online",
  ];
  if (input.verifiedOrganizer) parts.push("verified");
  return parts.join(" · ");
}

function SectionHeading({
  id,
  eyebrow,
  title,
  intro,
}: {
  id: string;
  eyebrow: string;
  title: string;
  intro: string;
}) {
  return (
    <div className="max-w-3xl">
      <p className={EYEBROW}>{eyebrow}</p>
      <h2
        id={id}
        className="mt-3 font-display text-3xl tracking-tight text-[#f3f1ea] sm:text-4xl"
      >
        {title}
      </h2>
      <p className="mt-4 text-base leading-relaxed text-[#9aa5b6]">{intro}</p>
    </div>
  );
}

function RulesPage() {
  return (
    <div className="bg-[#0b0e13] text-[#f3f1ea]">
      <div className={`${CONTAINER} py-10`}>
        <header className="max-w-4xl">
          <p className={EYEBROW}>
            Rules · Tier formula v{TIER_FORMULA_VERSION} · Homepage rules v
            {VISIBILITY_RULES_VERSION}
          </p>
          <h1 className="mt-4 font-display text-4xl leading-tight tracking-tight sm:text-6xl">
            Every rule on this site is published, versioned, and reproducible.
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-[#9aa5b6]">
            OpenBracket never debates a tier behind closed doors. Tiers and
            homepage placement are computed by two small deterministic engines
            whose every constant is on this page. Change an input below and
            watch the number move — you will see exactly what any organizer
            sees, with no exceptions.
          </p>
          <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
            {[
              ["#tier-formula", "The 100-point model"],
              ["#sandbox", "Transparency sandbox"],
              ["#game-benchmarks", "Game benchmarks"],
              ["#homepage-visibility", "Homepage visibility"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="font-mono text-sm text-[#38bdf8] hover:underline"
              >
                {label}
              </a>
            ))}
          </nav>
        </header>

        <section
          aria-label="Why every rule is public"
          className="mt-12 grid gap-4 md:grid-cols-3"
        >
          {PRINCIPLES.map(({ icon: Icon, title, body }) => (
            <article key={title} className={`${PANEL} p-6`}>
              <Icon aria-hidden="true" size={20} className="text-[#e5a93b]" />
              <h2 className="mt-4 text-lg font-semibold text-[#f3f1ea]">
                {title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#9aa5b6]">
                {body}
              </p>
            </article>
          ))}
        </section>

        <section
          id="tier-formula"
          aria-labelledby="tier-formula-heading"
          className="mt-16 scroll-mt-24"
        >
          <SectionHeading
            id="tier-formula-heading"
            eyebrow="The 100-point tier model"
            title="Five criteria, one score, five bands."
            intro={`Formula v${TIER_FORMULA_VERSION} turns eight organizer-supplied facts into a score from 0 to 100. The same inputs always produce the same score on every machine. Nothing is rounded behind your back: every criterion is shown to one decimal and the totals add up exactly.`}
          />

          <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className={`${PANEL} overflow-x-auto`}>
              <table className="w-full min-w-[640px] text-left">
                <caption className="sr-only">
                  Published tier criteria, maximum points, and how each is
                  scored
                </caption>
                <thead>
                  <tr className="border-b border-[#263042]">
                    <th scope="col" className={TH}>
                      Criterion
                    </th>
                    <th scope="col" className={`${TH} text-right`}>
                      Max points
                    </th>
                    <th scope="col" className={TH}>
                      How it is scored
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {CRITERIA.map((criterion) => (
                    <tr
                      key={criterion.id}
                      className="border-b border-[#263042] last:border-b-0"
                    >
                      <th scope="row" className={`${TD} font-medium`}>
                        {criterion.label}
                      </th>
                      <td className={`${TD} ${NUM} text-right`}>
                        {TIER_CRITERION_MAX_POINTS[criterion.id]}
                      </td>
                      <td className="px-4 py-3 align-top text-sm leading-relaxed text-[#9aa5b6]">
                        {criterion.how}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t border-[#263042]">
                    <th scope="row" className={`${TD} font-medium`}>
                      Total
                    </th>
                    <td className={`${TD} ${NUM} text-right`}>100</td>
                    <td className="px-4 py-3 text-sm text-[#9aa5b6]">
                      The tier is read off the bands.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className={`${PANEL} p-6`}>
              <h3 className="font-mono text-xs font-medium tracking-wider text-[#9aa5b6] uppercase">
                Tier bands
              </h3>
              <ol className="mt-4 space-y-2">
                {[...TIER_ORDER].reverse().map((tier) => (
                  <li
                    key={tier}
                    className="flex items-center justify-between gap-4 rounded-sm border border-[#263042] bg-[#0b0e13] px-4 py-3"
                  >
                    <span className="font-mono text-sm font-semibold tracking-widest uppercase text-[#f3f1ea]">
                      {tier}
                    </span>
                    <span className={`${NUM} text-sm text-[#9aa5b6]`}>
                      {tierBandLabel(tier)}
                    </span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-xs leading-relaxed text-[#9aa5b6]">
                A score of exactly {TIER_SCORE_THRESHOLDS.S} is S-Tier;{" "}
                {TIER_SCORE_THRESHOLDS.S - 0.1} is A-Tier. The boundaries are
                inclusive from below and never adjusted by hand.
              </p>
            </div>
          </div>
        </section>

        <section
          id="sandbox"
          aria-labelledby="sandbox-heading"
          className="mt-16 scroll-mt-24"
        >
          <SectionHeading
            id="sandbox-heading"
            eyebrow="Transparency sandbox"
            title="Run the engines yourself."
            intro="Pick a game, drag the prize pool, and toggle the facts. The score bar, the tier badge, the criterion-by-criterion arithmetic, and the homepage decision — including the exact date a distant event enters the homepage — update live from the same functions that run in production."
          />
          <div className="mt-8">
            <RulesSandbox presets={PRESETS} />
          </div>
        </section>

        <section
          aria-labelledby="worked-examples-heading"
          className="mt-16 scroll-mt-8"
        >
          <SectionHeading
            id="worked-examples-heading"
            eyebrow="Worked examples"
            title="Real events, scored right now."
            intro="These rows are generated on every render by the production calculator from the inputs shown — not copied from a spreadsheet. They are the same inputs the sandbox loads above."
          />
          <div className={`${PANEL} mt-8 overflow-x-auto`}>
            <table className="w-full min-w-[820px] text-left">
              <caption className="sr-only">
                Worked examples computed by the live tier formula
              </caption>
              <thead>
                <tr className="border-b border-[#263042]">
                  <th scope="col" className={TH}>
                    Event
                  </th>
                  <th scope="col" className={TH}>
                    Inputs
                  </th>
                  {(["prize-pool", "field-strength", "format-openness", "event-scale", "production-trust"] as const).map(
                    (id) => (
                      <th key={id} scope="col" className={`${TH} text-right`}>
                        {id === "prize-pool"
                          ? "Prize"
                          : id === "field-strength"
                            ? "Field"
                            : id === "format-openness"
                              ? "Format"
                              : id === "event-scale"
                                ? "Scale"
                                : "Prod."}
                      </th>
                    )
                  )}
                  <th scope="col" className={`${TH} text-right`}>
                    Score
                  </th>
                  <th scope="col" className={TH}>
                    Tier
                  </th>
                </tr>
              </thead>
              <tbody>
                {PRESETS.map((preset) => {
                  const evaluation = calculateTier(preset.input);
                  return (
                    <tr
                      key={preset.id}
                      className="border-b border-[#263042] last:border-b-0"
                    >
                      <th scope="row" className={`${TD} font-medium`}>
                        {preset.name}
                      </th>
                      <td className="px-4 py-3 align-top font-mono text-xs leading-relaxed text-[#9aa5b6]">
                        {describeInput(preset.input)}
                      </td>
                      {evaluation.criteria.map((criterion) => (
                        <td
                          key={criterion.id}
                          className={`${TD} ${NUM} text-right`}
                        >
                          {criterion.score}
                        </td>
                      ))}
                      <td className={`${TD} ${NUM} text-right font-semibold`}>
                        {evaluation.totalScore}
                      </td>
                      <td className={TD}>
                        <span
                          className={`inline-block rounded-sm border px-2 py-0.5 font-mono text-xs font-semibold tracking-widest uppercase ${
                            evaluation.tier === "S"
                              ? "border-[#e5a93b]/50 text-[#e5a93b]"
                              : evaluation.tier === "A"
                                ? "border-[#38bdf8]/50 text-[#38bdf8]"
                                : evaluation.tier === "B"
                                  ? "border-[#2ec27e]/50 text-[#2ec27e]"
                                  : evaluation.tier === "C"
                                    ? "border-[#9aa5b6]/50 text-[#f3f1ea]"
                                    : "border-[#263042] text-[#9aa5b6]"
                          }`}
                        >
                          {evaluation.tier}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section
          id="game-benchmarks"
          aria-labelledby="game-benchmarks-heading"
          className="mt-16 scroll-mt-24"
        >
          <SectionHeading
            id="game-benchmarks-heading"
            eyebrow="Published game benchmarks"
            title="One economy per game, so a US$5,800 cup is never measured against a US$1.25M major."
            intro="Each game publishes four prize-pool benchmarks in US dollars. The calculator interpolates against them, which is why the same dollar amount earns different points in different scenes — and why every scene's flagship event can reach the top of the ladder."
          />
          <div className={`${PANEL} mt-8 overflow-x-auto`}>
            <table className="w-full min-w-[720px] text-left">
              <caption className="sr-only">
                Published prize pool benchmarks in US dollars for every game
              </caption>
              <thead>
                <tr className="border-b border-[#263042]">
                  <th scope="col" className={TH}>
                    Game
                  </th>
                  <th scope="col" className={TH}>
                    Genre
                  </th>
                  {(["C", "B", "A", "S"] as const).map((benchmark) => (
                    <th key={benchmark} scope="col" className={`${TH} text-right`}>
                      {benchmark}
                      <span className="ml-2 text-pewter">
                        {PRIZE_BENCHMARK_POINTS[benchmark]} pts
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {GAME_LIST.map((game) => (
                  <tr
                    key={game.slug}
                    className="border-b border-[#263042] last:border-b-0"
                  >
                    <th scope="row" className={`${TD} font-medium`}>
                      {game.name}
                    </th>
                    <td className="text-sm text-[#9aa5b6] px-4 py-3 align-top">
                      {game.genre}
                    </td>
                    {(["C", "B", "A", "S"] as const).map((benchmark) => (
                      <td
                        key={benchmark}
                        className={`${TD} ${NUM} text-right ${
                          benchmark === "S" ? "text-[#e5a93b]" : ""
                        }`}
                      >
                        {formatUsd(game.prizeBenchmarksUsd[benchmark])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#9aa5b6]">
            Benchmarks are part of formula v{TIER_FORMULA_VERSION}. Changing one
            changes every score in that game, so it only happens with a new
            version string and a published changelog entry.
          </p>
        </section>

        <section
          id="homepage-visibility"
          aria-labelledby="homepage-visibility-heading"
          className="mt-16 scroll-mt-24"
        >
          <SectionHeading
            id="homepage-visibility-heading"
            eyebrow="Homepage visibility · #homepage-visibility"
            title="The homepage is for what is imminent — and the entry date is never a surprise."
            intro={`${VISIBILITY_RULES_SUMMARY.summary} Rules v${VISIBILITY_RULES_VERSION}.`}
          />

          <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className={`${PANEL} overflow-x-auto`}>
              <table className="w-full min-w-[560px] text-left">
                <caption className="sr-only">
                  Homepage lead-time window in days before start, per tier and
                  game
                </caption>
                <thead>
                  <tr className="border-b border-[#263042]">
                    <th scope="col" className={TH}>
                      Tier
                    </th>
                    {VISIBILITY_RULES_SUMMARY.tierWindows.map((entry) => (
                      <th
                        key={entry.game}
                        scope="col"
                        className={`${TH} text-right`}
                      >
                        {entry.gameName}
                      </th>
                    ))}
                    <th scope="col" className={`${TH} text-right`}>
                      Hero lead
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...TIER_ORDER].reverse().map((tier) => (
                    <tr
                      key={tier}
                      className="border-b border-[#263042] last:border-b-0"
                    >
                      <th scope="row" className={`${TD} font-medium`}>
                        {tier}
                      </th>
                      {VISIBILITY_RULES_SUMMARY.tierWindows.map((entry) => (
                        <td
                          key={entry.game}
                          className={`${TD} ${NUM} text-right`}
                        >
                          {entry.windows[tier]}d
                        </td>
                      ))}
                      <td className={`${TD} ${NUM} text-right text-[#e5a93b]`}>
                        {HERO_LEAD_DAYS[tier]
                          ? `${HERO_LEAD_DAYS[tier]} days before start`
                          : "never"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={`${PANEL} p-6`}>
              <h3 className="font-mono text-xs font-medium tracking-wider text-[#9aa5b6] uppercase">
                Read a row
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#9aa5b6]">
                An A-Tier AoE2 event enters the homepage{" "}
                {GAMES.aoe2.homepageWindowDays.A} days before it starts and
                moves into the hero {HERO_LEAD_DAYS.A} days before. An S-Tier
                event gets {GAMES.aoe2.homepageWindowDays.S} days and the hero
                at {HERO_LEAD_DAYS.S}. Once it ends, it stays in the feed as a
                recent result for {RECENT_RESULTS_WINDOW_DAYS} more days.
              </p>
              <div className="mt-4 space-y-2 text-sm">
                {(
                  [
                    ["hero", "Hero spotlight"],
                    ["upcoming-feed", "Homepage feed"],
                    ["calendar-only", "Calendar only"],
                  ] as const
                ).map(([placement, label]) => (
                  <div
                    key={placement}
                    className="flex items-center justify-between gap-3"
                  >
                    <span
                      className={`rounded-sm border px-2 py-0.5 font-mono text-xs ${PLACEMENT_STYLE[placement]}`}
                    >
                      {label}
                    </span>
                    <span className="font-mono text-xs text-[#9aa5b6]">
                      {placement}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <ol className="mt-6 space-y-3">
            {VISIBILITY_RULES_SUMMARY.rules.map((rule, index) => (
              <li
                key={rule.id}
                className={`${PANEL} grid gap-4 p-5 md:grid-cols-[2.5rem_minmax(0,1fr)_auto] md:p-6`}
              >
                <span
                  className={`${NUM} text-sm text-[#e5a93b]`}
                  aria-hidden="true"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-base font-semibold text-[#f3f1ea]">
                    {rule.title}
                  </h3>
                  <p className="mt-1 font-mono text-xs text-[#38bdf8]">
                    {rule.condition}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#9aa5b6]">
                    {rule.explanation}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#9aa5b6]">
                    <span className="font-mono text-[#f3f1ea]">Next:</span>{" "}
                    {rule.nextTransition}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  <span
                    className={`rounded-sm border px-2 py-0.5 font-mono text-xs ${PLACEMENT_STYLE[rule.placement]}`}
                  >
                    {rule.placement}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-xs ${
                      rule.visibleOnHomepage
                        ? "text-[#2ec27e]"
                        : "text-[#9aa5b6]"
                    }`}
                  >
                    {rule.visibleOnHomepage ? (
                      <Check aria-hidden="true" size={14} />
                    ) : (
                      <X aria-hidden="true" size={14} />
                    )}
                    {rule.visibleOnHomepage ? "on homepage" : "hidden"}
                  </span>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#9aa5b6]">
            Every evaluation cites{" "}
            <span className="font-mono text-[#f3f1ea]">
              {VISIBILITY_RULES_SUMMARY.ruleRef}
            </span>{" "}
            and returns a plain-English reason plus the exact date of its next
            transition. Dates are calendar days in UTC; the decision does not
            depend on the time of day.
          </p>
        </section>

        <footer className="mt-16 flex flex-col gap-2 border-t border-[#263042] pt-6 font-mono text-xs text-[#9aa5b6] sm:flex-row sm:items-center sm:justify-between">
          <p>
            Tier formula v{TIER_FORMULA_VERSION} · Homepage visibility v
            {VISIBILITY_RULES_VERSION} · Deterministic: same inputs, same
            output, every machine.
          </p>
          <p>
            {GAME_LIST.length} games · {TIERS.length} tiers · 0 manual overrides
          </p>
        </footer>
      </div>
    </div>
  );
}

export default withPageSchema(RulesPage, metadata, "WebPage");
