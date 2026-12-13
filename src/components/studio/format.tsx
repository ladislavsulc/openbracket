"use client";

import { LobbyGuide } from "./lobby-guide";
import { asPoolItem, poolLink, previewPool, readMapPool } from "@/lib/aoe2/map-pool";
import { useState } from "react";
import { Check, Plus, Search, Trash2, X } from "lucide-react";
import { MAP_CATALOG, mapSlugFromName } from "@/lib/maps";
import { MapThumbnail } from "@/components/ui/map-thumbnail";
import { QUALIFICATION_MODEL_LABEL, TOURNAMENT_FORMAT_LABEL } from "@/lib/rules/tier-calculator";
import { isTeam, ordinal, versus } from "@/lib/lineups";
import { totalPrize } from "@/lib/studio/draft";
import {
  QUALIFICATION_MODELS,
  TOURNAMENT_FORMATS,
  type MapPoolItem,
  type PrizeDistributionRow,
} from "@/lib/types";
import {
  TimeField,
  Area,
  Choice,
  Disclosure,
  Heading,
  NumberField,
  Text,
  Toggle,
  usd,
  type EditorProps,
} from "./fields";

function ImportPool({ current, apply }: { current: MapPoolItem[]; apply: (next: MapPoolItem[]) => void }) {
  const [text, setText] = useState("");
  const { add, unknown, duplicate, over } = previewPool(text, current);
  const [notice, setNotice] = useState("");
  return (
    <Disclosure label="Paste a pool link or map names">
      <Area
        label="Map pool link or list"
        placeholder="Arabia, Arena, Four Lakes"
        rows={2}
        max={3200}
        value={text}
        onChange={(v) => {
          setText(v);
          setNotice("");
        }}
        hint="Separate names with commas or line breaks. Existing maps keep their order and notes."
      />
      {!!text.trim() && (
        <>
          {!!add.length && <p className="text-sm text-chalk">{add.map((m) => m.name).join(" · ")}</p>}
          {duplicate > 0 && (
            <p className="text-sm text-pewter">Already in the pool or repeated · {duplicate}</p>
          )}
          {!!unknown.length && (
            <p className="text-sm break-all text-amber">
              Unrecognized · {unknown.join(", ")}. Add custom maps separately.
            </p>
          )}
          {over && (
            <p role="alert" className="text-sm text-amber">
              The pool can hold 64 maps. Remove a few before adding this selection.
            </p>
          )}
          <button
            className="st-link self-start"
            disabled={over || !add.length}
            onClick={() => {
              apply([...current, ...add]);
              setNotice("Added " + add.length + (add.length === 1 ? " map." : " maps."));
              setText("");
            }}
          >
            <Plus size={15} aria-hidden />
            Add {add.length} {add.length === 1 ? "map" : "maps"}
          </button>
        </>
      )}
      {notice && (
        <p role="status" className="text-sm text-pewter">
          {notice}
        </p>
      )}
    </Disclosure>
  );
}

export function Format({ data: d, change, problems, guide }: EditorProps & { guide: () => void }) {
  const [query, setQuery] = useState("");
  const [visibleMaps, showCount] = useState(6);
  const selected = new Set(d.mapPool.map((m) => mapSlugFromName(m.name)));
  const maps = MAP_CATALOG.filter(
    (m) => m.game === d.game && (m.name + " " + m.category).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const error = (key: string) => problems.find((p) => p.field === key)?.text;
  const item = (index: number, patch: Partial<PrizeDistributionRow>, group?: string) =>
    change(
      { prizeDistribution: d.prizeDistribution.map((r, i) => (i === index ? { ...r, ...patch } : r)) },
      group && group + index,
    );
  const map = (index: number, patch: Partial<MapPoolItem>, group?: string) =>
    change(
      { mapPool: d.mapPool.map((r, i) => (i === index ? { ...r, ...patch } : r)) },
      group && group + index,
    );
  const remove = (name: string) =>
    change({ mapPool: d.mapPool.filter((m) => mapSlugFromName(m.name) !== mapSlugFromName(name)) });
  const registration = d.registration;
  const payouts = totalPrize(d);
  const teams = isTeam(d);
  const sizes: [string, string][] = [
    ["1", "Individual"],
    ...Array.from(
      { length: Math.max(d.game === "aoe2" ? 4 : 8, d.teamSize ?? 1) - 1 },
      (_, i): [string, string] => [String(i + 2), versus(i + 2) + " · Teams"],
    ),
  ];
  function setSize(value: string) {
    const teamSize = Number(value) > 1 ? Number(value) : undefined;
    if (teams && !teamSize && d.participants.some((p) => p.members?.length)) {
      if (
        !window.confirm(
          "Switch to individuals? This keeps team names and the bracket, and removes the member lists. You can undo this change.",
        )
      )
        return;
      change({ teamSize, participants: d.participants.map((p) => ({ ...p, members: undefined })) });
    } else if (!teams && teamSize && d.participants.length) {
      if (
        !window.confirm(
          "Use each existing entry as a team name? Player profile links will be removed. You can undo this change.",
        )
      )
        return;
      change({
        teamSize,
        participants: d.participants.map((p) => ({
          ...p,
          avatarUrl: undefined,
          profileUrl: undefined,
          team: undefined,
          id: crypto.randomUUID(),
        })),
      });
    } else change({ teamSize });
  }
  return (
    <div className="st-stack">
      <Heading title="Format & prizes">
        Choose how entrants qualify, how they compete and what they can win.
      </Heading>
      <div className="st-two">
        <Choice
          label="Tournament format"
          hint={
            <button className="st-link" onClick={guide}>
              Compare formats and playing time
            </button>
          }
          id="st-format"
          value={d.format}
          options={TOURNAMENT_FORMATS.map((k) => [k, TOURNAMENT_FORMAT_LABEL[k]])}
          onChange={(format) => change({ format })}
        />
        <Choice
          label="Qualification"
          id="st-qualificationModel"
          value={d.qualificationModel}
          options={QUALIFICATION_MODELS.map((k) => [k, QUALIFICATION_MODEL_LABEL[k]])}
          onChange={(qualificationModel) => change({ qualificationModel })}
        />
        <Choice
          label="Players per side"
          id="st-teamSize"
          value={String(d.teamSize ?? 1)}
          options={sizes}
          onChange={setSize}
          hint={teams ? "Build lineups in Participants" : "Choose teams for doubles or larger sides"}
        />
        <NumberField
          id="st-participantCount"
          label="Field size"
          hint={teams ? "Teams, including open slots" : "Players, including open slots"}
          value={d.participantCount}
          min={2}
          max={512}
          error={error("participantCount")}
          onChange={(participantCount) => change({ participantCount }, "size")}
        />
        <NumberField
          id="st-topRankedCount"
          label="Top-ranked entrants"
          value={d.topRankedCount}
          max={Math.min(d.participantCount, 64)}
          error={error("topRankedCount")}
          hint="Confirmed top players under the tier rules"
          onChange={(topRankedCount) => change({ topRankedCount }, "rank")}
        />
      </div>
      <section className="st-block st-stack">
        <h3>Registration</h3>
        <Choice
          label="How can people enter?"
          value={registration?.mode ?? "off"}
          id="st-registration"
          options={[
            ["off", "Organizer adds entrants"],
            ["openbracket", "Apply on OpenBracket"],
            ["external", "Use an external form"],
          ]}
          onChange={(mode) => {
            if (mode === "off") return change({ registration: undefined });
            const common = { deadline: registration?.deadline ?? "", instructions: registration?.instructions };
            change({ registration: mode === "external" ? { mode, url: "", ...common } : { mode, ...common } });
          }}
          error={error("registration")}
        />
        {registration && (
          <>
            {d.qualificationModel === "invitational" && (
              <div className="st-notice text-sm">
                Invitation-only events don’t accept sign-ups.{" "}
                <button className="st-link" onClick={() => change({ qualificationModel: "mixed" })}>
                  Allow invites and open entries
                </button>
              </div>
            )}
            {registration.mode === "openbracket" ? (
              <p className="st-hint">
                Players submit public handles{teams ? " for their full team" : ""}. Review each entry before it
                joins the roster. OpenBracket won’t collect emails or send messages.
              </p>
            ) : (
              <Text
                label="Registration link"
                type="url"
                maxLength={2000}
                value={registration.url}
                placeholder="https://…"
                onChange={(url) => change({ registration: { ...registration, url } }, "registration-link")}
              />
            )}
            <TimeField
              label="Registration closes (UTC)"
              value={registration.deadline}
              local={false}
              onChange={(deadline) =>
                change({ registration: { ...registration, deadline } }, "registration-deadline")
              }
            />
            <Area
              label="Entry instructions"
              value={registration.instructions}
              max={500}
              rows={2}
              counter
              placeholder="Eligibility, where to check in, and how to reach the organizer"
              hint="Shown on the tournament page"
              onChange={(instructions) =>
                change({ registration: { ...registration, instructions } }, "instructions")
              }
            />
          </>
        )}
      </section>
      <div className="st-block st-stack" id="st-prizeDistribution">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3>Prize pool</h3>
          <Toggle
            label="Crowdfunded"
            checked={d.crowdfundingEnabled}
            onChange={(crowdfundingEnabled) =>
              change({
                crowdfundingEnabled,
                ...(!crowdfundingEnabled ? { crowdfundingGoalUsd: undefined } : {}),
              })
            }
          />
        </div>
        <div className="st-two">
          <NumberField
            label="Total prize pool (USD)"
            id="st-prizePoolUsd"
            value={d.prizePoolUsd}
            step="0.01"
            onChange={(prizePoolUsd) => change({ prizePoolUsd }, "prize")}
            error={error("prizePoolUsd")}
          />
          {d.crowdfundingEnabled ? (
            <NumberField
              label="Funding goal (USD)"
              id="st-crowdfundingGoalUsd"
              value={d.crowdfundingGoalUsd}
              step="0.01"
              optional
              error={error("crowdfundingGoalUsd")}
              onChange={(v) => change({ crowdfundingGoalUsd: Number.isNaN(v) ? undefined : v }, "goal")}
            />
          ) : (
            <p className="st-hint self-end pb-2">A community tournament can have a $0 prize pool.</p>
          )}
        </div>
        {d.prizeDistribution.map((r, i) => (
          <div key={i} className="st-payout">
            <Text
              label="Place"
              aria-label={"Place " + (i + 1)}
              value={r.placement}
              maxLength={32}
              placeholder="1st"
              onChange={(v) => item(i, { placement: v }, "place")}
            />
            <NumberField
              label={teams ? "Teams" : "Winners"}
              aria-label={(teams ? "Teams" : "Winners") + " for place " + (i + 1)}
              value={r.players}
              min={1}
              onChange={(v) => item(i, { players: v }, "winners")}
            />
            <NumberField
              label="USD each"
              aria-label={"USD each for place " + (i + 1)}
              value={r.amountUsd}
              step="0.01"
              onChange={(v) => item(i, { amountUsd: v, sharePercent: undefined }, "each")}
            />
            <button
              aria-label={"Remove prize " + (i + 1)}
              className="st-icon"
              onClick={() => change({ prizeDistribution: d.prizeDistribution.filter((_, k) => k !== i) })}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {error("prizeDistribution") && <p className="st-error">{error("prizeDistribution")}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            className="st-link"
            disabled={d.prizeDistribution.length >= 64}
            onClick={() => {
              const n = d.prizeDistribution.reduce((sum, r) => sum + r.players, 1);
              change({
                prizeDistribution: [
                  ...d.prizeDistribution,
                  {
                    placement: ordinal(n),
                    players: 1,
                    amountUsd: Math.max(0, Math.round((d.prizePoolUsd - payouts) * 100) / 100),
                  },
                ],
              });
            }}
          >
            <Plus size={16} aria-hidden /> Add payout
          </button>
          {!!d.prizeDistribution.length && (
            <span
              className={
                "text-sm " + (Math.abs(payouts - d.prizePoolUsd) < 0.01 ? "text-emerald" : "text-amber")
              }
            >
              {usd(payouts)} of {usd(d.prizePoolUsd)} allocated
            </span>
          )}
          {!d.prizeDistribution.length && d.prizePoolUsd > 0 && d.participantCount >= 3 && (
            <button
              className="st-link"
              onClick={() => {
                const cents = Math.round(d.prizePoolUsd * 100),
                  first = Math.round(cents * 0.5),
                  second = Math.round(cents * 0.3);
                change({
                  prizeDistribution: [first, second, cents - first - second].map((c, i) => ({
                    placement: ["1st", "2nd", "3rd"][i],
                    players: 1,
                    amountUsd: c / 100,
                  })),
                });
              }}
            >
              Split 50 / 30 / 20%
            </button>
          )}
        </div>
      </div>
      <section className="st-block st-stack" id="st-mapPool">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3>
            Map pool <span className="ml-1 font-mono text-sm text-pewter">{d.mapPool.length}</span>
          </h3>
          {d.game === "aoe2" && (
            <a
              className="st-link"
              target="_blank"
              rel="noreferrer"
              href={poolLink(readMapPool([...selected].join(",")))}
            >
              Explore map stats ↗
            </a>
          )}
        </div>
        {d.mapPool.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {d.mapPool.map((m, i) => (
              <button
                key={i}
                aria-label={"Remove " + m.name}
                className="st-chip"
                onClick={() => remove(m.name)}
              >
                {m.name || "Unnamed map"}
                <X size={13} aria-hidden />
              </button>
            ))}
          </div>
        )}
        <div className="relative">
          <Search size={16} className="absolute top-3.5 left-3 text-pewter" aria-hidden />
          <input
            aria-label="Find a map"
            className="st-input"
            style={{ paddingLeft: 38 }}
            maxLength={120}
            value={query}
            type="search"
            placeholder="Map or custom name"
            onChange={(e) => {
              showCount(6);
              setQuery(e.target.value);
            }}
          />
        </div>
        <div className="st-map-grid">
          {maps.slice(0, visibleMaps).map((m) => (
            <button
              key={m.slug}
              aria-pressed={selected.has(m.slug)}
              className="st-map"
              disabled={d.mapPool.length >= 64 && !selected.has(m.slug)}
              onClick={() => {
                if (selected.has(m.slug)) remove(m.name);
                else change({ mapPool: [...d.mapPool, asPoolItem(m)] });
              }}
            >
              <MapThumbnail slug={m.slug} name={m.name} game={m.game} className="aspect-[2.4] w-full" />
              <span>
                {m.name}
                {selected.has(m.slug) && <Check size={14} aria-hidden />}
              </span>
            </button>
          ))}
        </div>
        {maps.length > 6 && (
          <div className="flex flex-wrap items-center gap-4">
            {visibleMaps < maps.length && (
              <button className="st-link" onClick={() => showCount((n) => n + 18)}>
                Show {Math.min(18, maps.length - visibleMaps)} more maps
              </button>
            )}
            {visibleMaps > 6 && (
              <button className="st-link" onClick={() => showCount(6)}>
                Show fewer
              </button>
            )}
            <span className="text-xs text-pewter">
              {Math.min(visibleMaps, maps.length)} of {maps.length}
            </span>
          </div>
        )}
        {query.trim() &&
          !selected.has(mapSlugFromName(query)) &&
          !maps.some((m) => m.slug === mapSlugFromName(query)) && (
            <button
              disabled={d.mapPool.length >= 64}
              className="st-link self-start break-all"
              onClick={() => {
                change({ mapPool: [...d.mapPool, { name: query.trim(), custom: true }] });
                setQuery("");
              }}
            >
              <Plus size={15} aria-hidden />
              Add “{query.trim()}” as a custom map
            </button>
          )}
        {d.game === "aoe2" && <ImportPool current={d.mapPool} apply={(mapPool) => change({ mapPool })} />}
        {!!d.mapPool.length && (
          <Disclosure label="Map modes & notes" open={!!error("mapPool")}>
            {d.mapPool.map((m, i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-2">
                <Text
                  label={"Map " + (i + 1)}
                  maxLength={120}
                  value={m.name}
                  onChange={(name) => map(i, { name }, "mapName")}
                />
                <Text
                  label="Game mode"
                  maxLength={80}
                  value={m.mode}
                  onChange={(mode) => map(i, { mode }, "mode")}
                />
                <Text
                  className="sm:col-span-2"
                  label={"Notes for " + m.name}
                  maxLength={500}
                  value={m.note}
                  onChange={(note) => map(i, { note }, "note")}
                />
                <Toggle label="Custom map" checked={!!m.custom} onChange={(custom) => map(i, { custom })} />
              </div>
            ))}
          </Disclosure>
        )}
        <Area
          id="st-specialRules"
          label="Special rules"
          rows={3}
          max={32000}
          placeholder="One rule per line"
          value={d.specialRules.join("\n")}
          error={error("specialRules")}
          onChange={(v) => change({ specialRules: v.split("\n") }, "rules")}
        />
      </section>
      {d.game === "aoe2" && <LobbyGuide data={d} change={change} problems={problems} />}
    </div>
  );
}
