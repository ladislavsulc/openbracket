# OpenBracket

OpenBracket is an esports calendar, competition archive and tournament editor built with Next.js, TypeScript, Drizzle and Cloudflare D1. The AoE2 hub connects historical results, public Definitive Edition ladders, team rosters, game reference pages and organizer events. Native tournament pages also support StarCraft II, Counter-Strike 2, Dota 2 and VALORANT.

## Run locally

Use Node.js 24 and pnpm. The repository includes compiled reference data. Starting the app requires no upstream tournament API requests or Cloudflare credentials.

```sh
pnpm install --frozen-lockfile
DATABASE_URL=file:./data/openbracket.db pnpm dev
```

Open [localhost on port 3200](http://localhost:3200). An explicit `file:` URL selects local SQLite even when the Cloudflare development binding is available. The first request that needs a database installs missing tables and seeds an empty database. Without a local override, the server prefers the `DB` binding and falls back to libSQL. An optional remote libSQL connection uses `DATABASE_URL` and `DATABASE_AUTH_TOKEN`.

## Explore the site

| Start here | What you can do |
| --- | --- |
| [AoE2 hub](http://localhost:3200/games/aoe2) | Check the calendar, search players and tournaments, follow players, teams, countries and events, or hide scores. |
| [Match schedule](http://localhost:3200/games/aoe2/schedule) | Switch between local time and UTC, check streams, filter by follows and download individual match times. |
| [Results](http://localhost:3200/games/aoe2/results) | Search by opponent, event or round. Open an event to trace a bracket or inspect a score. |
| [Tournament series](http://localhost:3200/games/aoe2/tournaments/series) | Separate main events, qualifiers and related announcements. |
| [Players](http://localhost:3200/games/aoe2/players) | Compare competitors and see tournament history, rivals and rating trends. |
| [Ranked DE](http://localhost:3200/games/aoe2/ladder) | Use site search for handles and DE IDs across all modes, then open a ranking. DE and tournament IDs are distinct. |
| [Stats](http://localhost:3200/games/aoe2/stats) | Explore 1v1 matchups or team combinations by map, sample and skill bracket. |
| [Maps](http://localhost:3200/games/aoe2/maps) | Build and share an ordered pool, then start a tournament with it. |
| [Civilizations](http://localhost:3200/games/aoe2/civilizations) | Compare bonuses and technologies. Check production costs in the [tech tree](http://localhost:3200/games/aoe2/tech-tree). |
| [Updates](http://localhost:3200/games/aoe2/updates) | Find official releases by build, civilization or map. |
| [Sources and coverage](http://localhost:3200/games/aoe2/coverage) | Inspect source dates, check gaps and send a sourced correction. |
| [Player records to check](http://localhost:3200/games/aoe2/coverage/players) | Check missing results against individual rosters and event sources. |
| [My contributions](http://localhost:3200/studio/community/edits) | Follow proposals submitted from this browser and open published changes. |

### Create or edit a tournament

Visit the [practice tournament](http://localhost:3200/studio/events/practice) to try the controls first. Move a seed, start the semifinals, record scores and preview the bracket. Undo a score to see how the final changes. Practice requires no key, stores nothing and clears on reload. **Create my tournament** opens your own setup without copying the example data.

[AoE2 quick setup](http://localhost:3200/studio?new=1&tool=quick) starts a separate draft. Choose a format, date and team size, then paste confirmed entrants, enable sign-ups or invite players later. For teams, put each team on its own line with the team name first, then comma-separated players in starting order. Extra players are substitutes. The preview uses the same draw generator as the full editor. Select **Review draft** to save the setup in Studio. Verify the pairings, map pool, lobby rules and any player identities before publishing.

1. Visit [Organizers](http://localhost:3200/organizers) to find existing events, adapt a listing, import material you have permission to reuse, or [start from scratch](http://localhost:3200/studio?new=1).
2. Choose a format, set dates, configure sign-ups and add participants or teams. Preview seeds before generating a draw. Plan broadcast slots in UTC or your local time zone. The preview uses the public tournament components.
3. Review the changes, resolve validation errors and publish. Back up the private edit key shown by Studio. Treat it as a password. Draft exports omit secrets. Clearing browser storage removes local drafts, saved keys, follows and receipts.
4. Return to `/studio/[slug]` for results and scheduling. Authorized owners can review proposals and load prior versions as drafts. Publish the draft to make a restoration public. The [rules calculator](http://localhost:3200/rules) explains tier and visibility decisions.
5. Use the [score desk](http://localhost:3200/studio/events/scores) to publish live scores, log games and advance winners. Hosts can issue a temporary key for one pairing or all open matches. Share keys privately, separate from the desk address.
6. For an embed, use `/embed/[slug]` with `?theme=dark`, `?theme=light` or `?theme=koe`. Append `&hideHeader=1` for a compact frame. Calendar links are on the event page.

For tournaments with several groups, choose a **Bracket section** or search by a player or team name. A member’s name also finds their team. Copy the page address to share the selected section. **Full draw** restores every round. Large rosters have their own searchable, paged list under **Participants** or **Teams**.

To enter a round from a spreadsheet, open **Bracket → Score sheet**. Download the blank CSV for current pairings, fill in both scores and upload it, or paste four columns in the order player, score, score, opponent. Check the preview for skipped rows. Each batch creates one undoable change in the draft. Download a new sheet after advancing players.

Names added manually, pasted from a roster or accepted from sign-ups stay on that event by default. To link an entrant, open their name in **Participants** and choose the matching tournament profile. You can also enable **Match unique tournament names and aliases** before reviewing a pasted list. Check every link. A ladder ID and a tournament profile have separate histories.

AoE2 hosts can set lobby rules, a fixed first map and ban counts in **Format**. Players can open the match-specific draft from the public tournament or use the [practice board](http://localhost:3200/games/aoe2/draft). A copied link captures the current turn. Share a fresh link after making further picks.

### Review policy

Studio creates owner-protected events. Legacy unverified records and API events created without an edit key remain openly editable. Verified records without an owner require a site reviewer. Editors can also review player proposals, community notes, source reports and tournament suggestions in the [review inbox](http://localhost:3200/studio/review). Use **Edit access** to rotate an owner key. The [operating guide](docs/operations.md#replace-a-key-or-hand-over-an-event) covers handoffs and lost keys. Visitors can [propose a profile](http://localhost:3200/studio/players/new) and check [their submissions](http://localhost:3200/studio/community/edits).

Set `OPENBRACKET_EDITOR_KEY` as a **server-only secret** before enabling reviewer access. Use an independent high-entropy secret for each environment. Keep it out of source, public environment variables, URLs, analytics and screenshots. Without this secret, editor-only writes (including direct player upserts) are unavailable. Existing owners can use their event keys. Read the [operations guide](docs/operations.md) before publishing.

The [API explorer](http://localhost:3200/api-docs) includes request examples, authentication and concurrency rules. See the [OpenAPI document](http://localhost:3200/api/v1/openapi.json) and [agent guide](http://localhost:3200/llms.txt). Use a scratch database for examples that change data.

Open a reference page and choose **Add a sourced note** to explain a game mechanic, rule change or competition milestone. Existing notes support revisions and removal requests. The [coverage page](http://localhost:3200/games/aoe2/coverage#recent-notes) lists recent approved notes. Numeric records and indexed data still come from the original sources.

## Development and release checks

| Command | Purpose |
| --- | --- |
| `pnpm validate` | Generate route types, check TypeScript, run Vitest and Node tests, and build Next.js. |
| `pnpm exec playwright install chromium webkit` | Install the two browser engines if they are missing. |
| `pnpm test:browser` | After a Next build, run desktop Chromium and mobile WebKit against a temporary SQLite database on port 3277. |
| `pnpm api:schema` | Regenerate request schemas from Zod after an API change. Tests catch contract drift. |
| `pnpm flags` | Rebuild supplemental SVG flags and country names from the pinned package. |
| `pnpm aoe2:status` | Inspect the local data, missing tables, stale records and source conflicts. |
| `pnpm aoe2:plan --limit 20` | Preview the tournament refresh queue without network access. |
| `pnpm aoe2:refresh` | Stage a manual data refresh, run consistency checks and write changed local files. Read the [data guide](docs/aoe2.md) first. |
| `pnpm cf:usage` | Read estimated UTC-day account usage and per-version CPU statistics using the authenticated `cf` CLI. |
| `pnpm cf:build` | Produce the OpenNext bundle and the Worker API adapter. |
| `pnpm cf:render` | Read the configured D1 database and render public pages through a temporary SQLite copy. |
| `pnpm cf:check` | Check static assets, sitemap, links, calendars, markup and iframe variants without a live database. |
| `pnpm test:edge` | After `cf:build` and `cf:render`, test the actual Worker on port 3279 with temporary local D1. |
| `pnpm cf:verify` | Check both production domains against the locally rendered build, including the King of Europe embed. |
| `pnpm cf:deploy` | **Publishes to production.** Build, render, check assets, deploy and verify both domains using `cf`. |

GitHub Actions deploys validated pushes to `main`. Check the **deploy** job for live verification. Pull requests only run validation. See [production releases](docs/operations.md#publish-and-verify).

### Local fixture events

These are development fixtures with varying degrees of detail. Verify dates, results and participants with the organizer before using them for publication. The shared database can have additional events and later edits.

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

## License and sources

The software uses the [MIT license](LICENSE). Data and artwork have their own sources and terms. See [data provenance](docs/aoe2.md), the [tech tree notice](src/content/aoe2/TECH-TREE-LICENSE.txt) and the [supplemental flag license](public/images/flags/LICENSE.txt). OpenBracket is an independent fan project.
