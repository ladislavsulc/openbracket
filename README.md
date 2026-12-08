# OpenBracket

**The open-source esports encyclopedia, tournament calendar, and interactive bracket platform.**

Zero MediaWiki wikitext. Zero secret admin debates. Zero arbitrary logo gatekeeping. Built for tournament organizers, players, casters, fans, and developers across every competitive game.

---

## Why OpenBracket?

Legacy esports wikis run on 2005 MediaWiki templates, undocumented homepage visibility exceptions, opaque tier debates, and restrictive scraping/API rules. **OpenBracket** replaces all of that with structured data and radical transparency:

- **Multi-Game From Day One** — Age of Empires II: DE, StarCraft II, Counter-Strike 2, Dota 2, and VALORANT out of the box, with game-normalized prize benchmarks and clean extensibility for any title.
- **Visual Tournament & Bracket Studio (`/studio`)** — Create and edit tournaments, seedings, match scores, maps, schedules, and custom SVG/PNG logos through a modern form with zero wikitext.
- **Deterministic Tier & Visibility Rules (`/rules`)** — Every S / A / B / C / Community tier and every homepage placement is calculated by an open, versioned formula (`v2026.1`). Inspect any event's exact score breakdown or test hypothetical events live in the sandbox.
- **One-Click Liquipedia Importer (`/import`)** — Paste a Liquipedia page URL and fetch it live, or paste existing `{{Infobox league}}` / participant / map / prize wikitext, to convert an event into structured OpenBracket data, JSON, YAML, or Markdown in seconds.
- **Embeddable Live Brackets (`/embed/[slug]`)** — Drop a responsive bracket widget onto your tournament's own website with one `<iframe>` snippet, in dark, light, or King of Europe (`koe`) themes.
- **Native Player Profiles (`/players`)** — Player and team directories with per-match history across every OpenBracket tournament, each exposed through the public Players API in JSON and Markdown.
- **Verified Organizer Portal & Public Audit Log (`/organizers`)** — Published 3-point verification criteria, instant organizer publishing, webhook notifications, and a public revision history for every edit.
- **Open API, iCal Feeds & Agent-Ready (`/api-docs`, `/llms.txt`)** — Free REST JSON API, OpenAPI 3.1 schema, RFC 5545 `.ics` calendar subscriptions (global, per-game, and per-tournament), and `Accept: text/markdown` content negotiation.

---

## Quick Start

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3200](http://localhost:3200). On first boot, OpenBracket automatically initializes a local SQLite database at `./data/openbracket.db` (powered by Drizzle ORM + libSQL) and seeds a real 2026–2027 multi-game dataset: 10 tournaments, 9 verified organizers, and 61 native player and team profiles.

### Seeded 2026–2027 dataset

| Tournament | Game | Organizer |
| --- | --- | --- |
| King of Europe 2027 | Age of Empires II | Ladislav Šulc & Kvetys |
| PGL Major Singapore 2026 | Counter-Strike 2 | PGL Esports |
| DreamLeague Season 30 | Dota 2 | ESL Gaming |
| IEM Kraków 2027 | Counter-Strike 2 | ESL Gaming |
| T90 Titans League 6 | Age of Empires II | T90Official |
| VCT 2027: EMEA Kickoff | VALORANT | Riot Games |
| The Garrison 2026 | Age of Empires II | BEING ESPORTS |
| Shanghai Esports Masters 2026 | VALORANT | Shanghai Sports Bureau |
| Kung Fu Cup 2026 Grand Finals | StarCraft II | SCBoy |
| RSL Revival: Offline Finals | StarCraft II | TastelessTV |

Every tournament ships with full participant lists, brackets, schedules, map pools, prize distributions, and broadcast crews. Each of the 61 player and team profiles (`/players`) includes bio, country, team, earnings, achievements, social links, and a derived match-by-match history across the seeded events.

### Commands

| Command | Description |
| --- | --- |
| `pnpm dev` | Start Next.js development server on port `3200` |
| `pnpm typecheck` | Run Next.js typegen and strict TypeScript check |
| `pnpm test` | Run Vitest unit test suite (rules, importer, exporter, integrations) |
| `pnpm build` | Build production Next.js bundle |
| `pnpm validate` | Run `typecheck`, `test`, and `build` in sequence |
| `pnpm db:seed` | Explicitly initialize and seed the local SQLite database |
| `pnpm cf:build` | Build the Cloudflare Workers bundle with OpenNext |
| `pnpm cf:deploy` | Build and deploy to Cloudflare Workers at `openbrackets.org` |

### Production Database

By default, OpenBracket uses local SQLite (`file:./data/openbracket.db`). Set `DATABASE_URL` (and optionally `DATABASE_AUTH_TOKEN` for Turso/libSQL) to point at any remote libSQL instance.

### Deployment

Production runs on **Cloudflare Workers** with **Cloudflare D1** as the database, deployed with OpenNext (`open-next.config.ts`, `wrangler.jsonc`). When the `DB` D1 binding is present the app switches to D1 automatically, creates the schema on first request, and seeds the same dataset if the tables are empty. Live at **[openbrackets.org](https://openbrackets.org)** (plus `www.openbrackets.org`).

```bash
pnpm cf:deploy
```

---

## Key Routes

| Route | Purpose |
| --- | --- |
| `/` | Multi-game tournament explorer, live matches, transparent homepage spotlight |
| `/games/[slug]` | Per-game hub (`aoe2`, `sc2`, `cs2`, `dota2`, `valorant`) with benchmarks & iCal |
| `/tournaments/[slug]` | Tournament detail page, interactive bracket, schedule, maps, prizes & audit log |
| `/players` | Searchable player directory, filterable by game (`?game=aoe2`) |
| `/players/[slug]` | Native player profile: bio, stats, achievements, links, and OpenBracket match history, with JSON and Markdown endpoints |
| `/api/v1/players` | Players API: list (`?game=`, `?region=`, `&q=`) and upsert (POST); `/api/v1/players/[slug]` returns a profile with history, or a Markdown dossier via `Accept: text/markdown` / `?format=markdown` |
| `/embed/[slug]` | Chromeless embeddable bracket widget with three themes: `?theme=dark\|light\|koe` and optional `&hideHeader=1` for a bracket-only frame. `koe` applies the King of Europe gold-on-navy styling |
| `/studio` | Visual Tournament & Bracket Studio (create & live edit via `/studio/[slug]`) |
| `/import` | Liquipedia migration tool: paste `{{Infobox league}}` wikitext, or paste a `liquipedia.net` page URL and fetch it live into a validated draft |
| `/rules` | Interactive Tier & Homepage Visibility Rules Sandbox |
| `/organizers` | Verified Organizer Portal & Webhook Manager |
| `/api-docs` | Interactive REST API, OpenAPI 3.1, iCal & Agent documentation |
| `/llms.txt` | Machine-readable AI agent guide |

---

## License

MIT — see [LICENSE](./LICENSE).
