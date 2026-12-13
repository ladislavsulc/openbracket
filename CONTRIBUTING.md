# Contributing to OpenBracket

OpenBracket is built on radical transparency, open data, and respect for organizers and players. Contributions of all sizes are welcome.

## Design Principles

1. **No opaque rules.** Any change to tier scoring (`src/lib/rules/tier-calculator.ts`) or homepage visibility (`src/lib/rules/homepage-visibility.ts`) must update the formula version, unit tests, and the public `/rules` documentation in the same PR.
2. **Structured data first.** Every tournament is validated by Zod (`src/lib/types.ts`), persisted via Drizzle ORM (`src/db/schema.ts`), and exportable to JSON, YAML, Markdown, and iCal.
3. **Organizer-friendly by default.** Never add arbitrary hurdles for community events, custom SVG logos, or valid external links.

## Improve a record

You can contribute on the site without installing anything.

- **Missing player or alias** — Search the players directory for current and former handles and check **Names from event lineups**. On a player's page, suggest a profile edit and include the public source that identifies them. Link only appearances that source confirms. A shared spelling alone is inconclusive.
- **Tournament change** — Check the existing calendar and editions first. Open the event in Studio, change the relevant fields, review the differences and send the proposal to the organizer. If the event has no hosted bracket, use the correction form linked from the record.
- **Context for a map, civilization, team or event** — Use **Add a sourced note** on its page. Summarize the facts in your own words, link the relevant public sources and flag results as spoilers.
- **Missing result or disputed standing** — Start with **Check player records** or **Sources and coverage**. Include the event, round, opponents and a public match record or timestamped broadcast. A blank score can mean a series was never played.

Keep the submission receipt to check its status later. Leave contact details and private organizer conversations out of submissions. If you are updating source records in the repository, follow the [data guide](docs/aoe2.md) for identity matching, reused data and conflicting evidence.

## Local Development

```bash
pnpm install --frozen-lockfile
DATABASE_URL=file:./data/openbracket.db pnpm dev
```

Run `pnpm validate` from a second terminal. For UI changes run `pnpm test:browser` after the build finishes. The test runner creates an isolated database. See [operations](docs/operations.md) for Worker checks.

## Adding a New Game

1. Add the game slug to `GAME_SLUGS` in `src/lib/types.ts`.
2. Add its normalized `GameConfig` entry (accent colors, prize pool tier benchmarks, homepage lead-time windows, stats links) to `GAMES` in `src/lib/games.ts`.
3. Add a unit test in `src/lib/rules/tier-calculator.test.ts` verifying its tier calibration.
4. Open a pull request with `pnpm validate` passing.
