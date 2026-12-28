# Keeping the AoE2 encyclopedia current

OpenBracket combines several catalogs. There is no single definitive list of competitors or tournaments. Report coverage against an identified source and date. A missing entry, a selective results table and a checked empty table have different meanings.

## Source and identity rules

| Source | Published material | Review required |
| --- | --- | --- |
| [AoE Tournament Elo](https://aoe-elo.com/api) | Numeric player and event IDs, tournament ratings and teams, public match facts, dated standings and aliases | [Scope and reuse policy](https://aoe-elo.com/about). The archive is selective and spans earlier versions of AoE2. Smaller events and qualifying rounds can be absent. |
| [World’s Edge calendar](https://www.ageofempires.com/eventscalendar/) | Official esports listings, dates and links | Organizers sometimes publish more precise timings, entry requirements and prize breakdowns. Link the original and retain both measures where they differ. |
| [AoE II Companion bulk data](https://www.aoe2companion.com/more/api) | Dated ladder positions by mode and aggregates of public match records | One person can have multiple DE accounts. Some accounts have no country. Use the bulk downloads and identify the project on requests. |
| [Official release archive](https://www.ageofempires.com/news/category/releases/?game=aoeiide) | Build numbers, dates and references to game updates | A topic heading indicates coverage in an article. It does not establish a buff, nerf or the size of a change. |
| [Siege Engineers tech tree](https://github.com/SiegeEngineers/aoe2techtree) | Pinned base costs, values, names and availability | Keep the [MIT notice](../src/content/aoe2/TECH-TREE-LICENSE.txt). Review bonus notes and research effects manually for each game build. |
| Organizer pages and proposals | Brackets, maps, confirmed entrants, streams and corrections | Verify the speaker, public source, event, date, game and division before accepting. A fan’s display name is a credit, not proof of identity. |

The [King of Europe 2027 pool](https://kingofeurope.site/#maps) uses sample layouts from [King of Europe Maps by TWest6709](https://www.ageofempires.com/mods/details/615693/). The nine PNGs in `public/images/tournaments/king-of-europe-2027` come from the event repository’s `public/images/maps`. Its `src/lib/map-pool.ts` defines the order, terrain labels and lobby settings. Update the hosted record as well as the seed when the organizer changes the pool.

- A tournament player ID, a ranked DE profile number, a native OpenBracket slug and a team identifier occupy different namespaces. Keep separate accounts separate. Never transfer wins, nationality or a team from a matching name alone.
- New manual entries and pasted names in AoE2 use `eventOnly` until the organizer chooses a profile. This prevents a matching handle from inheriting a flag, image, history or Elo rank. A participant may have a profile link or be event-only. A ranked signup keeps its DE account number separate from Tournament Elo. Older records preserve their existing identity behavior until edited.
- The [DE release date](https://www.ageofempires.com/news/age-of-empires-ii-now-available/) divides eras on November 14, 2019. Event filters use the start day. Match filters use the match day, then the event year when no day is recorded. Undated 2019 matches have no era. This groups records by period only. Identify the game build separately when known.
- Use a source link plus the ID to map an existing organizer event to an archive event. Look for separate qualifiers, secondary divisions, preliminary phases and team sizes before merging. See `src/lib/aoe2/identity.ts` and `calendar.ts`.
- `src/lib/aoe2/tournament-series.ts` explicitly lists the main editions, related events and notices for each family. Main-event title totals cover these editions only. A qualifier win must not count as winning the main tournament.
- The wikitext importer is a one-event draft tool. Check permission for the material. The [Liquipedia API](https://liquipedia.net/api) and [MediaWiki terms](https://liquipedia.net/api-terms-of-use) do not provide this project a general replication license. The refresh commands do not mirror Liquipedia.
- Keep the publication limited to game facts, attributed links and your own writing. Do not copy biographies, event descriptions, photos, logos or private contact details without rights.

## Review and refresh

Start with the local reports. `status` and `plan` need no authentication or network.

```sh
pnpm aoe2:status
pnpm aoe2:status --json
pnpm aoe2:plan --limit 20
```

1. Inspect `invalid`, `checks`, `announcements`, `dateChecks` and `review`. The status command returns an error on inconsistent records. Add `--strict` to fail on overdue checks as well, or `--all` for the full text queue.
2. Run `pnpm aoe2:refresh` for a manual update. It refreshes both competition indexes and standings, collects up to 50 due result tables, checks the official calendar and release list, and rebuilds the ladder and 28-day match window. Keep one working copy responsible for downloads. A fresh machine will have to fetch the daily match files for the full window.
3. Inspect changes to `src/content/aoe2`, `public/aoe2` and the status report. Read any `Skipped` message. Run `pnpm validate` and the [release checks](operations.md). Updating local files does not publish to the live site.
4. Check recently announced and ongoing tournaments with their organizers. Repeat after finals. Correct old dates, missing qualifiers, new aliases and roster discrepancies in the appropriate editorial file. For an organizer page, use Studio so the changes have a revision and can be restored.

Use **Sources & coverage → Dates to confirm** for competing event dates. Check the organizer’s channel, [GoodGame registrations](https://goodgame.ru/cups) and [Esports Charts listings](https://escharts.com/tournaments/aoe) for new stages. Record conflicting links and dates in `src/lib/aoe2/date-leads.ts`. Search will surface the question, but the calendar and iCal exports omit the event. When an organizer confirms the date, remove the question, publish the sourced listing in `src/lib/aoe2/listings.ts`, check the relevant tournament series and resolve any matching reports. Only add an exact match time when the time zone is clear.

The player coverage report compares each player’s last activity with rosters, scored series and undated pairings. Open **Coverage → Check player records and missing results** or read `playerRecords` in the JSON report. An unexplained ID missing from every roster is a refresh warning. A missing result or date is a research lead. Check published evidence before entering a score. A player can have a team history without individual tournament results.

### Useful variations

| Command | Behavior |
| --- | --- |
| `pnpm aoe2:refresh --dry-run --changes` | Inspect new tournaments, roster and date changes, revised results, player identities, official listings and new patches with source links. |
| `pnpm aoe2:refresh --dry-run` | Fetch and validate in a temporary directory. Retain the source cache and request log, leaving release files untouched. |
| `pnpm aoe2:refresh --only competition --limit 12` | Refresh the Elo indexes and standings plus a bounded event batch. |
| `pnpm aoe2:refresh --only calendar` | Check official listings and compare Rusaoc Cup dates with the public registration list. |
| `pnpm aoe2:discover` | Read [GoodGame](https://goodgame.ru/cups) once to find new, changed or absent Rusaoc registrations. This report never adds or removes an event. Use `--json` for all comparisons or `--strict` to fail on issues and outages. |
| `pnpm aoe2:refresh --only ranked` | Update ladder files, country tables and match statistics together. |
| `pnpm aoe2:refresh --only releases` | Check the publisher for new releases. Use `pnpm aoe2:patches --history` for a deliberate full historical pass. |
| `pnpm aoe2:refresh --cached --dry-run` | Validate a local competition cache without downloading. Requires previously collected lists. |
| `pnpm aoe2:refresh --cached` | Publish only the previously fetched competition data into local release files. |
| `pnpm aoe2:tech` | Recompile the pinned tree directly into the working copy. Review the pin and guide text first. |

Use the change list to inspect recently added tournaments even when the event happened months ago. A score revision or removed outcome is marked **REVIEW**. Switching the order of the two players with the same winner and score does not count as a correction. Changes are compared with the current working files. Inspect them before writing the new files, or save the command output for later.

`refresh` stages generated output, verifies asset digests and cross-references, checks for concurrent edits and restores changed files on a write failure. A source outage or incomplete upstream response can stop a batch. Keep the last complete release while investigating. A failed daily match download shortly after midnight usually means yesterday’s file needs checking. Confirm it exists before retrying. Do not advance the displayed date to compensate for a missing file.

## Team standings and event lineups

The [team history](https://openbrackets.org/games/aoe2/teams/history) tracks selected finished competitions. Each entry in `src/content/aoe2/team-events.json` records the results URL, actual competitive period, prize pool, team size or mixed format, placements and check date. A division can share a listing with another division. Give it a distinct division number. Only set `field` when the total entrant count is known. A partial set of prizes can omit lower placements. National sides use the country at the event.

Use a numeric player ID only for a reviewed tournament identity. Keep unconfirmed handles as text until verified. A published lineup can include reserves. Set an archive ID for mixed events with rated 1v1 games, then recompile the catalog. This keeps individual series and suppresses singles titles for the team result. The League final also has game-by-game results from a [community match report](https://www.reddit.com/r/aoe2/comments/1y7y9uw/the_league_grand_final_post_match_discussion/). The individual map lineups remain unknown.

Each plain handle is searchable in **Players → Event lineups**. Its identity includes the event, division and exact handle. **Suggest profile** opens a private proposal with the source attached. The contributor must select each appearance individually. To match a different spelling, open the established profile and use **Find another handle**. The reviewer checks the public roster and supporting identity evidence, including aliases. Approving a link adds it to the player page, directory and that edition only. Clearing it in a later approved edit frees that appearance without changing any tournament results, ranked accounts or Elo history.

Run `pnpm aoe2:status` and the team history tests when updating this file. The report checks for repeated IDs, vanished players, incorrect standings and source age. Follow the event source for corrections. Historical club pages and current affiliations are separate. A team alias has to be confirmed in `src/lib/aoe2/team-history.ts` before older squads can appear under a club.

## How freshness works

A release contains a dated, searchable snapshot. The homepage counts players and civilizations in that release and merges its calendar with current hosted events. It only downloads the search index when someone searches. On Cloudflare, page visits can check two public competition lists at most once per hour each. An additional budget allows up to five eligible active event score sheets per rolling hour. D1 leases suppress overlapping work. Pages fall back to their last validated data if a response fails. A new source record can link to its provider before its own static page ships. The website does not rewrite the repository or publish third-party scores into an organizer’s bracket.

The collector uses a shared rolling limit of **86 requests per hour** with at least 2.5 seconds between reads. That leaves space under the provider’s 100-per-hour limit for the site and manual investigation. Multiple machines do not share the local log. Do not start overlapping copies or remove the log to bypass a wait. The ignored `data/aoe2-cache` directory holds that state, including `requests.json` and `collect.lock`. Treat it as operator state, never as a public asset.

Check the queue daily and after major event days. Changed dates, first checks near an event and a confirmation after the final take priority. Recently active events become eligible again after six hours or a new UTC day. Archive review starts after 60 days and becomes overdue after 90. The collector reserves capacity for older entries. An initial backfill can take many hours. `pnpm aoe2:collect --results --limit 100` saves individual successful results without changing release files. Re-run the plan to see what remains.

## Comparing source coverage

The competition refresh compares the [public sitemap](https://aoe-elo.com/sitemap.xml) with both API lists by numeric ID. See `sourceAudit` in `pnpm aoe2:status --json` for IDs missing on either side. A report covers these two indexes only. It cannot measure tournaments unknown to both. One additional sitemap request shares the collector’s rolling limit.

When a site-only page is empty, check its dates, format and edition against the existing events. Record the source ID, exact path, heading and target IDs in `scripts/aoe2/source-audit.mjs` only after review. The collector rechecks these pages after 60 days and stops if players, standings or results appear. Changed paths, missing targets and expired proof remove the exception. Never alias a new competition by title alone.

## Resolving exceptions

The **Hosted tournaments** panel in **Sources & coverage** compares linked pages with their source dates, prize pools and recorded series totals. An organizer may include more stages than the rating source, or exclude qualifiers. Equal counts do not verify the individual results. Select **Review source scores** to check each pairing in Studio.

For a completed event that lists only the final, Studio can offer missing stages when the final date, both opponents, result, series length and any ruling agree. Choose the missing scores to add in a private draft. Review round order and check the full match list before submission. This preserves the final and its existing URL, schedule, game log and notes. If sources disagree or a round is ambiguous, review the record manually.

**Community notes.** Readers can propose a short sourced note on a map, civilization, unit, technology, building, team, country, tournament or event series. Open the published page, select **Add a sourced note** or **Edit note**, and cite one to four public HTTPS sources. Use the spoiler option for outcomes. Only the text and citations go public after review. The private reason and any supporting link for removal stay in the editorial inbox. Recent updates are linked from the coverage page. To correct official data, change the relevant source record or import and validate a new snapshot.

**Changed result tables.** Losing a pairing or replacing an outcome with a blank score stops compilation. Live updates also preserve the previous number of results for each pair of opponents. Reversed sides, corrections and additional meetings remain valid. Compare the last released sheet, the cached rows and the organizer’s public evidence. If a pairing really was removed or reassigned, run `pnpm aoe2:refresh --cached --accept-pair-changes 123 --dry-run` with that event’s actual numeric ID. Repeat without `--dry-run` only after review. The exception applies solely to the named event for that run.

**Parsing failures.** Inspect the ignored `review-<id>.html` as text. Use a small, synthetic fixture in `scripts/aoe2/results.test.mjs` for a changed layout. `pnpm aoe2:collect --results --reparse --limit 10` retries stored failures offline. Keep the original check time. Test the parser, compile the cache in a dry run, and inspect counts before publishing.

**Score provenance.** The player record and head-to-head view start with archive results and verified organizers. Readers can include community scores. The general feed labels organizer scores and offers a source filter. Only the rating provider sets Elo. Avoid counting a series twice when the same players meet in linked records. A distinct championship following a group or semifinal pairing may be added before the ratings archive catches up. A 0–0 result without a winner or decision stays on the event sheet only.

**Uncertain dates and stages.** The catalog leaves a match undated when its source date is more than 90 days outside the listed event. Tournament dates can cover the main competition alone, so a nearby qualifier can be valid. Each original outlier goes into `heldFields` alongside any unparsed round markers. The event lists questionable dates for review. A fresh score sheet replaces the exceptions, and the next rebuild rechecks them. Confirm the day with the organizer before changing it.

**Conflicting placements.** A lower-bracket final can be mistaken for the tournament final. Review the reported pair, the actual grand final, any map advantage or ruling and an independent standings page. Keep conflicts out of title totals. Add a verified decision to `scripts/aoe2/confirmed.mjs` with both Elo IDs, the final’s day, a source link, the actual review date and any date caveat. The decision expires if the underlying outcome or finalists change. Keep the original standings available for audit.

**Match schedule.** The site combines match starts and broadcast blocks from the organizer feed with timed listings. Check the original time and UTC offset before confirming a match. Keep day-only announcements on the tournament calendar. When a bracket and a broadcast block cover the same pairing, the schedule favors the match and its direct link. A published live match signal lasts at most 24 hours from the latest event revision. The schedule refreshes in a visible tab during live play. It never uses the event date range alone to mark a match live. Downloaded calendars are snapshots.

**Calendar identity.** A community organizer can paste the rating source URL to compare scores in Studio. In the public local feed, `sourceEventId` is a proposed match. It cannot replace an archive record, redirect its follows or take over an announcement. For a merge, check the event, game, division, dates and host before approving the organizer or adding a reviewed link. The individually checked legacy bracket is bound to the existing record and event details so a reused slug does not inherit the link.

When an archive record and an unlinked announcement share a name and start date, `pnpm aoe2:status` flags a possible link. They keep separate pages until review. For a confirmed match, set the listing’s `archive` ID, redirect the previous announcement URL in `next.config.ts` and update the tournament series. Move a qualifier from `notices` to `other` so it counts once and stays outside main title totals.

**Community tournaments.** Add a linked announcement to `src/lib/aoe2/listings.ts` for a qualifier, team event or organizer announcement missing from official sources. Preserve month-only precision and unknown end times. Link an existing archive record when it is the same event. Keep the date of the details review separate from an automated calendar date check. The public coverage page flags due reviews. OpenBracket organizers can maintain the full event through Studio.

**Ranked account links.** The curated numeric pairs in `src/content/aoe2/account-links.json` have an AoE Tournament Elo ID, a single DE account, a line in the pinned [Siege Engineers player reference](https://github.com/SiegeEngineers/aoc-reference-data) and a short digest of the checked public handle and country. `pnpm aoe2:accounts` verifies those exact pairs against that revision. It stores no raw player file. The normal refresh recalculates the display from the dated ladder files. If a handle or country changes, the account is held for review. An inactive account keeps its ID reserved. Never assign a second account or an ID listed for two people. To revise a link, inspect both current public records, verify the primary ID and competition record, then update the review and check it again. The handle check is the first 12 hexadecimal characters of SHA-256 over the NFC handle, a vertical bar and uppercase country code.

**Build changes.** Compare the official numbered release with the tree pin in `scripts/aoe2/civilizations.mjs`. Check English labels, IDs, new units and variants at the same revision. Review `src/lib/aoe2/guides.ts` and its `guideBuild` before changing the declared version. Review `src/content/aoe2/map-keys.json` and `src/lib/aoe2/maps.ts` for previously unknown map identifiers. Map diagrams illustrate strategy and geography. Actual generated map layouts vary.

## Searching ranked accounts

Global search uses an index of all active ladder accounts. Search for a handle, a tagged name or a DE ID such as `DE #199325`. Accounts with identical names remain separate. A profile leaving all ranked ladders can still have a tournament history. Use the competition directory for that record.

A ladder refresh regenerates `public/aoe2/search` and `src/content/aoe2/ranked-search.json`. Run `pnpm aoe2:search` to rebuild just this index from the published ladder files. The browser requests a numbered file for a name prefix or profile ID and filters locally. A bare number can match a name and a profile number. No query text goes to the data provider. Each file contains public handles, DE IDs, country codes, modes, ranks and ratings.

## Match samples

The public ranked summaries use completed Random Map games of at least two minutes. The rolling windows end on a complete UTC day. A ranked 1v1 mirror contributes to usage but does not award one civilization an advantage over itself. Team comparisons require equal sides of two, three or four. A repeated civilization on the same side counts once. Teammate pairs are unordered. Several different pairings can come from one team. Unranked lobby activity uses its own counts. Always show the sample size, filter and date alongside a win rate.

The local daily cache stores reduced records. The published files contain summary tables and compressed per-mode and per-profile projections. Keep raw bulk downloads, Steam identifiers, credentials and submission payloads out of the repository. The public coverage report shows source dates and links. Never describe these counts as every person who has played the game.
