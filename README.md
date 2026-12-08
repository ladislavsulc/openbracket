# OpenBracket

**The open-source esports encyclopedia, tournament calendar, and interactive bracket platform.**

Zero MediaWiki wikitext. Zero secret admin debates. Zero arbitrary logo gatekeeping. Built for tournament organizers, players, casters, fans, and developers across every competitive game.

---

## Why OpenBracket?

Legacy esports wikis run on 2005 MediaWiki templates, undocumented homepage visibility exceptions, opaque tier debates, and restrictive scraping/API rules. **OpenBracket** replaces all of that with structured data and radical transparency:

- **Multi-Game From Day One** — Age of Empires II: DE, StarCraft II, Counter-Strike 2, Dota 2, and VALORANT out of the box, with game-normalized prize benchmarks and clean extensibility for any title.
- **Visual Tournament & Bracket Studio (`/studio`)** — Create and edit tournaments, seedings, match scores, maps, schedules, and custom SVG/PNG logos through a modern form with zero wikitext.
- **Deterministic Tier & Visibility Rules (`/rules`)** — Every S / A / B / C / Community tier and every homepage placement is calculated by an open, versioned formula (`v2026.1`). Inspect any event's exact score breakdown or test hypothetical events live in the sandbox.
- **One-Click Liquipedia Wikitext Importer (`/import`)** — Paste existing `{{Infobox league}}` / participant / map / prize wikitext to convert an event into structured OpenBracket data, JSON, YAML, or Markdown in seconds.
- **Embeddable Live Brackets (`/embed/[slug]`)** — Drop a responsive dark or light bracket widget directly onto your tournament's own website with one `<iframe>` snippet.
- **Verified Organizer Portal & Public Audit Log (`/organizers`)** — Published 3-point verification criteria, instant organizer publishing, webhook notifications, and a public revision history for every edit.
- **Open API, iCal Feeds & Agent-Ready (`/api-docs`, `/llms.txt`)** — Free REST JSON API, OpenAPI 3.1 schema, RFC 5545 `.ics` calendar subscriptions (global, per-game, and per-tournament), and `Accept: text/markdown` content negotiation.

---

## Quick Start

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3200](http://localhost:3200). On first boot, OpenBracket automatically initializes a local SQLite database at `./data/openbracket.db` (powered by Drizzle ORM + libSQL) and seeds 6 multi-game tournaments (including **King of Europe 2027**, **Red Bull Wololo: Citadel**, **ESL Pro Tour Katowice**, **PGL Prague Masters**, **Stockholm Winter Cup**, and **Reykjavík Invitational**) plus 5 verified organizers.

### Commands

| Command | Description |
| --- | --- |
| `pnpm dev` | Start Next.js development server on port `3200` |
| `pnpm typecheck` | Run Next.js typegen and strict TypeScript check |
| `pnpm test` | Run Vitest unit test suite (rules, importer, exporter, integrations) |
| `pnpm build` | Build production Next.js bundle |
| `pnpm validate` | Run `typecheck`, `test`, and `build` in sequence |
| `pnpm db:seed` | Explicitly initialize and seed the local SQLite database |

### Production Database

By default, OpenBracket uses local SQLite (`file:./data/openbracket.db`). Set `DATABASE_URL` (and optionally `DATABASE_AUTH_TOKEN` for Turso/libSQL) to point at any remote libSQL instance.

---

## Key Routes

| Route | Purpose |
| --- | --- |
| `/` | Multi-game tournament explorer, live matches, transparent homepage spotlight |
| `/games/[slug]` | Per-game hub (`aoe2`, `sc2`, `cs2`, `dota2`, `valorant`) with benchmarks & iCal |
| `/tournaments/[slug]` | Tournament detail page, interactive bracket, schedule, maps, prizes & audit log |
| `/embed/[slug]` | Chromeless embeddable bracket widget (`?theme=dark\|light`) |
| `/studio` | Visual Tournament & Bracket Studio (create & live edit via `/studio/[slug]`) |
| `/import` | Liquipedia wikitext-to-OpenBracket one-click migration tool |
| `/rules` | Interactive Tier & Homepage Visibility Rules Sandbox |
| `/organizers` | Verified Organizer Portal & Webhook Manager |
| `/api-docs` | Interactive REST API, OpenAPI 3.1, iCal & Agent documentation |
| `/llms.txt` | Machine-readable AI agent guide |

---

## License

MIT — see [LICENSE](./LICENSE).
