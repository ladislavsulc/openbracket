# Running OpenBracket

## Accounts and ownership

OpenBracket uses scoped keys. A typed actor name is public attribution. It does not grant access. Keep keys out of links, logs, project files and webhooks.

| Credential | Scope and recovery |
| --- | --- |
| Event key | Studio generates a random 32-byte key. Back it up from the publish screen or the editor. An event owner can manage the event, restore versions, review suggestions and handle registrations. The database stores a hash. The original key cannot be recovered from it. |
| Reviewer key | Configure `OPENBRACKET_EDITOR_KEY` through the server’s secret store for the target environment. A reviewer has site-wide editorial authority. Enter the key only on the correct HTTPS host, or use a local development secret on localhost. Rotation affects all reviewers. |
| Scorekeeper key | Allows scoring of one pairing or all open matches for 1–72 hours. Revoke it from the score desk. The server stores its digest and the volunteer session stays in memory. |
| Entry key | A submitter’s private receipt for one registration. Required to check or withdraw the pending entry. It grants no roster editing rights. |
| Webhook management key | Returned once when a subscription is created. Store it separately from `OPENBRACKET_WEBHOOK_SECRET`, the optional server-side payload signing secret. Removal requires the management key or a reviewer. |
| Correction ID | A status receipt. The public check omits submission details. Keep it to track an edit from another device. |

Existing unverified events without owner hashes allow direct edits. This also applies to API-created tournaments if the client omitted the optional edit key. Use a new random key for every API-created event. Owner protection does not prove organizer identity. Verification changes, edits to verified organizer attribution, deletion of verified events, direct player writes and approval of profile proposals require reviewer privileges. With no reviewer secret, those actions fail closed. Public suggestions and corrections can still be submitted.

An owner key is device-local unless backed up. Use **Organizers** on another device and enter the event address and its saved key. If the owner has lost all copies, independently confirm control of the event before a reviewer assists. There is no email reset and no public claim-by-name flow.

### Hosted tournament sync

The Worker and the GitHub Actions `production` environment need the same `OPENBRACKET_EDITOR_KEY`. If the Worker already has one, copy the existing value from the approved password manager into the GitHub environment secret. For a first installation, generate a random 32-byte key, save it securely and set the GitHub environment secret. Run **CI** on `main` with **Initialize editor key** selected. The upload checks Cloudflare secret names and refuses to replace an existing key. Regular deployments leave the Worker key alone.

Preview pending updates with `pnpm aoe2:sync-hosted --dry-run` without any credentials. Run **AoE2 Refresh** on `main` with `only=hosted` to retry just the hosted updates. The sync checks reviewer access with a bearer token before writing. Missing or rejected credentials fail the job. A concurrent edit skips that tournament until the next run. Check the update count and public revision history.

## Replace a key or hand over an event

1. Open **Edit access** in Studio. Verify the event name and use **Check access** with the current owner key. If the event has no owner or all copies are lost, a site reviewer must first confirm the organizer through a trusted channel. Reviewer credentials stay in memory.
2. Check active scorekeeper access and coordinate the timing with volunteers. **Prepare new key** creates a fresh random key on the device. Privately save the new key before proceeding. When helping someone else, leave local storage off.
3. **Activate new key** changes the owner key and revokes all scorekeeper keys together. Previous page versions, entries and tournament details remain intact. Other open editors need the new key and latest version. Give the new organizer the key privately. Reissue only the scoring permissions that are still needed.
4. If the response is lost, **Verify new key** checks whether the server accepted the change. Keep both backups until a check succeeds. **Forget key on this device** removes only the local copy.

## Lobby rules and match drafts

In an AoE2 event, open **Format** and select **Set lobby & draft rules**. Check the game version, settings, first map, maximum series length and number of bans. Preview the player guide before publishing. Open the pairing from **Matches** to confirm both competitors and the pool.

Each shared draft is a snapshot of the selections. One drafter can share a screen, or both sides can pass the latest link between turns. Reloading a link rechecks the pairing and pool. If those changed, start over from the current match. The link can be read and edited by anyone who receives it. It grants no scoring or organizer access.

## Review a change

Open `/studio/review` with the site reviewer key. Search by page name or receipt ID, choose a change type and category, then press **Search**. Submissions appear oldest first. **Load more submissions** continues from the last item even as reviewers make decisions. **Refresh** starts over with the same filters. Lock the inbox before leaving a shared screen. Keep the key and any private submission details out of shared links.

For a reference note, use **Compare note** to see the current and proposed versions. Check all citations, publication rights, wording, spoiler selection and whether a record correction is also needed. Confirm the comparison and approve the note or removal. Each approval increments the version, including a removal. Competing proposals from an older version require fresh review. Check the public page and the contributor’s receipt after publishing.

For tournament changes, follow these steps.

1. Inspect the event’s revision history, latest announcement and source. Match player IDs, game, division, tournament edition and UTC dates. Treat pasted URLs as untrusted. Never supply a site credential to a linked page.
2. Open **Suggestions** in the event editor or the central inbox at `/studio/review`. Compare the old and proposed values. Look for unintended removals, changed organizer attribution and missing results. An editorial source report can be closed separately. A structured proposal needs an explicit publication decision.
3. Accept or decline the submission. Check the public event or profile and receipt after an acceptance. A stale tournament proposal must be compared with the current event again. Keep conflicting edits in a local draft and request a replacement proposal where necessary.
4. **Version history** lists up to 20 previous tournament bodies for trusted reviewers and owners. Loading one changes only the draft. Inspect its effect on results, sign-ups and scheduled series before publishing. Restoration creates a revision. It does not restore deleted private entries, keys or webhooks.

For a player proposal with **Event lineups**, follow every **Verify** link and check the entrant’s identity at that specific edition. If a link is wrong, remove it in a reviewed edit on the old profile before assigning it to the right one. Two profiles cannot hold the same event appearance. A similar name alone is insufficient evidence.

The API exposes the current tournament’s quoted `ETag`. Include that value as `If-Match` on changes. HTTP 412 means the version has changed. Read the current record and reconcile the edits. Retrying an interrupted creation with the same protected payload and key is safe. Avoid changing the payload until you know whether the original request succeeded.

## Enter a batch of scores

An organizer working from a spreadsheet can open **Bracket → Score sheet** in Studio. The CSV lists the current unscored matches with two known opponents. Preserve its match ID, round and format columns for rematches. Enter both scores as integers and use **Check results**. A fixed-length series can end in a draw. A best-of series needs a winner. For a forfeit or administrative decision use the individual match editor.

The preview shows every skipped row with a reason. Name matches are exact apart from case and Unicode normalization, and swapping opponents swaps the scores. Duplicate matches, live matches, existing results, game logs and byes are protected. New opponents in later rounds need a fresh sheet. Selecting **Apply** changes only the draft. Review the bracket, undo the batch if needed, then publish.

## Run the score desk

Before a broadcast, volunteers can visit `/studio/events/practice` without a key. Try a live score, log maps, finish a match and check the next pairing in the page preview. The practice draw uses the score desk controls and stores results only in page memory. **Undo last score** is available during practice. For a published correction, contact the event organizer.

1. Publish the draw and open **Score desk** from the editor or the organizer workspace. Set the tournament status in Studio. Posting a score updates the match and its dependents while the host controls the overall event status.
2. Open **Scorekeepers** and create a key. Give it a label you can recognize. Choose a single pairing whenever possible. A key for all open matches covers later rounds as opponents advance. At most 16 keys may be active at once.
3. Copy the address and the one-time key separately. Send the key privately. A volunteer opens `/studio/events/scores?event=<slug>` and enters the key. Reloading or leaving the desk clears their session.
4. Publish game scores with the plus and minus controls, or log AoE2 games in order with their maps and winners. Saving a game log updates the unpublished score. Review and confirm the result to publish it. Correct a completed match or a forfeit in Studio.
5. If another scorer changes the event, compare the latest result. You can keep an unpublished score when the pairing and its result are unchanged. Reload the draw if they differ. Revoke unneeded keys immediately, including any you suspect were shared.

## Registrations and notifications

Use OpenBracket sign-ups only on a verified or key-protected event. Review privacy wording and deadline before opening. Ask for public in-game handles, team membership and optional country or DE profile IDs. Keep personal contact information out of public fields. A pending entry is private to its submitter, owner and reviewers. Approving publishes the selected participants. Declines and withdrawals clear the submission payload. Previously accepted entrants remain on the roster until explicitly edited. Close outstanding requests when sign-ups end.

Webhook URLs can contain secret paths. The public directory hides those values. A configured signing secret signs the timestamp and exact serialized payload. Receivers should check the signature before parsing and use the delivery ID to handle duplicates. The app limits active subscriptions to 24 and dispatches notifications separately from publication. Verify delivery independently when it matters.

## Cloudflare release

The root configuration describes the Worker, production domains and D1 binding. `edge/cloudflare.config.ts` adapts that configuration for the `cf` CLI. Use the root workspace commands with Node.js 24 and pnpm. Run `pnpm exec cf auth login` if needed, or use a scoped token in the environment. Confirm the account, database, domains and current Worker version. Record the version and confirm D1 recovery is available before a live schema change. Set the reviewer secret separately for each deployment environment.

### Preflight

```sh
pnpm aoe2:status
pnpm validate
pnpm test:browser
pnpm cf:usage
pnpm cf:build
pnpm cf:render
pnpm cf:check
pnpm test:edge
(cd edge && pnpm exec cf deploy --dry-run)
```

- Browser checks use fresh temporary databases and separate output folders. Next runs on port 3277 and the local Worker on 3279. Complete the builds first, as the Cloudflare build regenerates the Next output. The included tests intercept third-party score refreshes to protect the provider’s request allowance.
- `cf:render` uses `cf d1 query` to read public records, a revision fingerprint and team sizes. It runs a production server against a temporary SQLite copy, skips seeding and removes the copy at the end. A changed fingerprint during the copy stops rendering. Review generated content before deployment.
- `cf:check` scans generated HTML, internal paths and assets. It exercises all theme and header combinations through the release router using a stubbed D1 revision. It does not validate remote redirects, execute links in client-only UI or measure production CPU.
- `cf deploy --dry-run` measures the upload. Check the [current Workers limits](https://developers.cloudflare.com/workers/platform/limits/) for file count, per-file size, uncompressed Worker size, CPU time and subrequests. Inspect [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) for daily row allowances. Tests and bundle size alone cannot guarantee CPU behavior on real requests.

### Publish and verify

The CI workflow publishes pushes to `main` after validation. Pull requests only validate. GitHub queues production runs so uploads cannot overlap. The deploy job checks the current branch head before publishing and refuses to redeploy an older commit. The GitHub `production` environment permits only the `main` branch. Keep `CLOUDFLARE_API_TOKEN` in that environment. Only the snapshot and upload steps receive it.

A successful **deploy** job means the public homepage, AoE2 players, Studio, King of Europe tournament and its headerless embed returned the expected Next.js build on both domains. The verifier retries lagging URLs during propagation. A failure after upload can mean production has already changed. Check the URL errors and active Worker version before retrying. To retry a release, run **CI** on the latest `main` from GitHub Actions. To revert a code change, revert it on `main` and let CI publish the new revision.

For a manual release outside an active CI run, `pnpm cf:deploy` builds, renders, checks, publishes and verifies. To publish an already checked build, run `pnpm exec cf deploy` in `edge`, then `pnpm cf:verify` at the repository root using the same build files. Do not deploy the unwrapped OpenNext output. Avoid overlapping deployments or editing source during a build.

Check the active version with `pnpm exec cf workers get openbracket`. Verify both domains, then check the homepage, an existing event, a headerless embed, a player, a map, a calendar, the organizer workspace and the editor without saving production test data. Check headers using HTTP GET or HEAD. For a fresh snapshot expect `X-OpenBracket-Render: snapshot`. Other valid values include `current` for updated D1 pages, `database` for direct reads, `api` for route handlers and `editor` for the editor shell. Public files served before the Worker have no such header.

The first database initialization creates missing tables and indexes. The first snapshot read installs triggers for player, tournament and revision changes. A public edit invalidates snapshots. Requests can then use HTML templates populated with current D1 values. The [Cloudflare Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/) can retain that public HTML for 15 minutes under the build, public revision, UTC day, host and page variant. Each eligible lookup reads the revision first. An edit changes the revision immediately. A reuse returns `X-OpenBracket-Cache: hit` and the browser still receives `private, no-store`. This cache excludes management, authenticated and API requests. Static reference pages use the data from the last release. Dated snapshots cover 31 UTC days. Deploy fresh assets when publishing new source data and before that window expires. Advance the schema revision in `src/db/bootstrap.ts` whenever initialization changes. Never edit the generated assets or revision marker in place to conceal a mismatch.

### Check the Free plan

`pnpm cf:usage --hours 1` reads Worker analytics for the last hour and account totals since UTC midnight. The default Worker interval is 24 hours. Add `--json` for a machine-readable report or `--strict` to return an error on warnings. The CLI needs analytics read access. The report uses [Cloudflare’s automatic SQL sample weights](https://developers.cloudflare.com/analytics/sql-api/sql-reference/functions/), including explicit weights for CPU percentiles.

- Compare the deployed version separately from previous releases. An `exceededResources` outcome represents an actual interruption. A request at or above the CPU allowance is a warning, even if it succeeded. The data is sampled and may arrive late.
- Daily totals are account-wide estimates. The report flags usage at 80% of a daily allowance. That threshold is an OpenBracket warning, not a Cloudflare setting. A low request count does not protect a CPU-heavy request.
- On a regression, check the exact route, response status, version and render header. Confirm the current D1 revision and build belong together. Pause further releases, preserve logs without credentials or personal data, and use the known working Worker version if a rollback is warranted. A Worker rollback does not revert D1 edits. Older versions can have different authorization rules. Verify their compatibility and access policy before rollback.
