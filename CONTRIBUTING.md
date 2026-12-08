# Contributing to OpenBracket

OpenBracket is built on radical transparency, open data, and respect for organizers and players. Contributions of all sizes are welcome.

## Design Principles

1. **No opaque rules.** Any change to tier scoring (`src/lib/rules/tier-calculator.ts`) or homepage visibility (`src/lib/rules/homepage-visibility.ts`) must update the formula version, unit tests, and the public `/rules` documentation in the same PR.
2. **Structured data first.** Every tournament is validated by Zod (`src/lib/types.ts`), persisted via Drizzle ORM (`src/db/schema.ts`), and exportable to JSON, YAML, Markdown, and iCal.
3. **Organizer-friendly by default.** Never add arbitrary hurdles for community events, custom SVG logos, or valid external links.

## Local Development

```bash
pnpm install
pnpm dev
pnpm validate
```

## Adding a New Game

1. Add the game slug to `GAME_SLUGS` in `src/lib/types.ts`.
2. Add its normalized `GameConfig` entry (accent colors, prize pool tier benchmarks, homepage lead-time windows, stats links) to `GAMES` in `src/lib/games.ts`.
3. Add a unit test in `src/lib/rules/tier-calculator.test.ts` verifying its tier calibration.
4. Open a pull request with `pnpm validate` passing.
