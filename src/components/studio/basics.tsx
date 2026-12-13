"use client";

import { releases } from "@/lib/aoe2/news";
import { ListingStart } from "./event-finder";
import { useState } from "react";
import { ArrowDownToLine, Check, FileImage, LayoutGrid, Network, Pencil, Plus, Table2, X } from "lucide-react";
import { GAME_LIST } from "@/lib/games";
import { TOURNAMENT_FORMAT_LABEL } from "@/lib/rules/tier-calculator";
import { quickSetupLink } from "@/lib/studio/policy";
import { draftIntro } from "@/lib/studio/format-guide";
import { address } from "@/lib/studio/draft";
import { isSafeLogoSvg, safeMediaUrl } from "@/lib/svg";
import {
  TOURNAMENT_FORMATS,
  TOURNAMENT_STATUSES,
  type ExternalLinks,
  type TournamentFormat,
} from "@/lib/types";
import { Area, Choice, Disclosure, Heading, Text, Toggle, title, type EditorProps } from "./fields";

const templates = [
  ["single-elimination", "Knockout", "One loss and out", Network],
  ["groups-playoffs", "Groups + playoffs", "Groups, then knockout", LayoutGrid],
  ["round-robin", "Round robin", "Everyone plays each other", Table2],
] as const;
const links: [keyof ExternalLinks, string, string][] = [
  ["website", "Event website", "https://example.com"],
  ["rulebookUrl", "Rulebook", "https://…"],
  ["twitch", "Twitch", "Channel or https://twitch.tv/…"],
  ["youtube", "YouTube", "https://youtube.com/…"],
  ["discord", "Discord", "https://discord.gg/…"],
  ["liquipediaUrl", "Liquipedia", "https://liquipedia.net/…"],
  ["matcherinoId", "Matcherino ID", "123456"],
  ["matcherinoUrl", "Matcherino", "https://matcherino.com/…"],
  ["aoeEloUrl", "AoE Tournament Elo source", "https://aoe-elo.com/tournament/…"],
];

export function Basics({
  data: d,
  change,
  problems,
  editing,
  guide,
}: EditorProps & { editing: boolean; guide: () => void }) {
  const [custom, setCustom] = useState(!editing && !!d.slug && d.slug !== address(d.name));
  const [advanced, setAdvanced] = useState(!templates.some((row) => row[0] === d.format));
  const [fileError, setFileError] = useState("");
  const error = (key: string) => problems.find((p) => p.field === key)?.text;
  const choose = (format: TournamentFormat) => change({ format });
  const image = safeMediaUrl(d.logoUrl);
  const svg =
    d.logoSvg && isSafeLogoSvg(d.logoSvg)
      ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(d.logoSvg)
      : "";
  const locked = editing && d.verifiedOrganizer;
  const intro = !d.summary.trim() && draftIntro(d);
  const organizers = d.organizers.length ? d.organizers : [""];
  return (
    <div className="st-stack">
      <Heading title="Event basics">
        Set the details fans will see first.{" "}
        {!editing && d.game === "aoe2" ? (
          <a href={quickSetupLink} className="st-link">
            Start a new event with quick setup →
          </a>
        ) : (
          "You can add results and broadcast times later."
        )}
      </Heading>
      <fieldset id="st-template">
        <legend className="st-label w-full">
          <span className="flex flex-wrap items-center justify-between gap-1">
            Format template
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              <button type="button" className="st-link" onClick={guide}>
                Help me choose
              </button>
              {!advanced && templates.some((t) => t[0] === d.format) && (
                <button className="st-link" onClick={() => setAdvanced(true)}>
                  More formats
                </button>
              )}
            </span>
          </span>
        </legend>
        <div className="st-templates">
          {templates.map(([key, name, sub, Icon]) => (
            <label key={key} className="st-template">
              <input
                type="radio"
                name="format"
                className="sr-only"
                checked={key === d.format}
                onChange={() => choose(key)}
              />
              <Icon aria-hidden size={23} strokeWidth={1.75} />
              <span className="min-w-0">
                <strong>{name}</strong>
                <small>{sub}</small>
              </span>
              <span className="st-radio" aria-hidden />
            </label>
          ))}
        </div>
        {(advanced || !templates.some((t) => t[0] === d.format)) && (
          <Choice
            label="All formats"
            className="mt-3"
            value={d.format}
            options={TOURNAMENT_FORMATS.map((k) => [k, TOURNAMENT_FORMAT_LABEL[k]])}
            onChange={choose}
          />
        )}
      </fieldset>
      <div>
        <Text
          id="st-name"
          label="Tournament name"
          autoComplete="off"
          maxLength={140}
          placeholder="e.g. King of Europe 2027"
          value={d.name}
          onChange={(name) => change({ name, ...(!editing && !custom ? { slug: address(name) } : {}) }, "name")}
          error={error("name")}
        />
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-pewter">
          <span className="min-w-0 font-mono break-all">
            openbrackets.org/tournaments/<span className="text-chalk">{d.slug || "your-tournament"}</span>
          </span>
          {!editing && (
            <button
              className="st-link"
              onClick={() => {
                if (custom) change({ slug: address(d.name) });
                setCustom(!custom);
              }}
            >
              {custom ? (
                "Use name"
              ) : (
                <>
                  <Pencil size={12} aria-hidden /> Edit
                </>
              )}
            </button>
          )}
        </div>
        {!editing && (custom || error("slug")) && (
          <Text
            label="Page address"
            id="st-slug"
            className="mt-2"
            maxLength={96}
            value={d.slug}
            error={error("slug")}
            onChange={(slug) => {
              setCustom(true);
              change({ slug: slug.toLowerCase().replace(/\s/g, "-") }, "slug");
            }}
          />
        )}
        {!editing && d.game === "aoe2" && (
          <ListingStart name={d.name} slug={d.slug} linked={!!(d.links.aoeEloUrl || d.links.website)} />
        )}
      </div>
      <div className="st-two">
        <Choice
          label="Game"
          value={d.game}
          id="st-game"
          options={GAME_LIST.map((g) => [g.slug, g.name])}
          onChange={(game) => {
            if (
              game !== d.game &&
              (d.participants.length || d.mapPool.length || d.bracket.length || d.matchRules) &&
              !window.confirm(
                "Change game? Your existing roster and maps will need review. AoE2 profile links and lobby settings will be removed.",
              )
            )
              return;
            change({
              game,
              matchRules: undefined,
              participants: d.participants.map((p) =>
                p.profileUrl?.startsWith("/games/aoe2/") ? { ...p, profileUrl: undefined } : p,
              ),
              links: { ...d.links, aoeEloUrl: undefined },
            });
          }}
        />
        <div className="min-w-0">
          {organizers.map((name, i) => (
            <div key={i} className={"flex items-end gap-1 " + (i ? "mt-2" : "")}>
              <Text
                id={i ? undefined : "st-organizers"}
                label={i ? "Co-organizer " + i : "Organizer"}
                placeholder="Name or organization"
                maxLength={120}
                className="flex-1"
                value={name}
                disabled={locked}
                error={!i ? error("organizers") : undefined}
                onChange={(v) => {
                  const next = organizers.map((old, j) => (i === j ? v : old));
                  const auto = !d.organizerSlug || d.organizerSlug === address(organizers[0]);
                  change(
                    { organizers: next, ...(!i && auto ? { organizerSlug: address(v) } : {}) },
                    "host" + i,
                  );
                }}
              />
              {!locked &&
                (i > 0 ? (
                  <button
                    className="st-icon"
                    aria-label={"Remove co-organizer " + i}
                    onClick={() => change({ organizers: organizers.filter((_, k) => i !== k) })}
                  >
                    <X size={16} />
                  </button>
                ) : (
                  organizers.length < 16 && (
                    <button
                      className="st-icon"
                      title="Add co-organizer"
                      aria-label="Add co-organizer"
                      onClick={() => change({ organizers: [...organizers, ""] })}
                    >
                      <Plus size={17} />
                    </button>
                  )
                ))}
            </div>
          ))}
          {locked && (
            <p className="st-hint flex gap-1">
              <Check size={14} className="text-emerald" aria-hidden />
              Verified organizer
            </p>
          )}
        </div>
      </div>
      <div className="st-two">
        <Text
          label="Start date"
          id="st-startDate"
          type="date"
          value={d.startDate}
          error={error("startDate")}
          onChange={(startDate) =>
            change(
              { startDate, ...(!d.endDate || d.endDate === d.startDate ? { endDate: startDate } : {}) },
              "start",
            )
          }
        />
        <Text
          label="End date"
          id="st-endDate"
          type="date"
          min={d.startDate}
          value={d.endDate}
          error={error("endDate")}
          onChange={(endDate) => change({ endDate }, "end")}
        />
      </div>
      <Area
        label="Summary"
        placeholder="Who’s competing, what’s at stake and where can fans watch?"
        rows={3}
        id="st-summary"
        value={d.summary}
        onChange={(summary) => change({ summary }, "summary")}
        counter
        error={error("summary")}
        hint={
          intro ? (
            <button
              className="st-link"
              onClick={() => {
                change({ summary: intro });
                document.getElementById("st-summary")?.focus();
              }}
            >
              Draft from event details
            </button>
          ) : (
            "At least 10 characters"
          )
        }
      />
      <Disclosure label="More options" open={!!(error("location") || error("organizerSlug"))}>
        <div className="st-two">
          <Choice
            id="st-status"
            label="Event status"
            value={d.status}
            options={TOURNAMENT_STATUSES.map((k) => [k, title(k)])}
            onChange={(status) => change({ status })}
          />
          <Text
            label="Short name"
            value={d.shortName}
            maxLength={64}
            onChange={(shortName) => change({ shortName }, "short")}
          />
          <Text
            label="Game version"
            value={d.gameVersion}
            maxLength={80}
            list={d.game === "aoe2" ? "aoe2-versions" : undefined}
            onChange={(gameVersion) => change({ gameVersion }, "version")}
            hint={
              d.game === "aoe2" ? (
                <a href="/games/aoe2/updates" className="text-amber" target="_blank" rel="noreferrer">
                  Check official builds ↗
                </a>
              ) : undefined
            }
          />
          {d.game === "aoe2" && (
            <datalist id="aoe2-versions">
              {releases.map((row) => (
                <option key={row.version} value={row.version}>
                  {row.kind} · {row.date}
                </option>
              ))}
            </datalist>
          )}
          <Text
            label="Organizer address"
            id="st-organizerSlug"
            value={d.organizerSlug}
            maxLength={96}
            disabled={locked}
            error={error("organizerSlug")}
            onChange={(organizerSlug) => change({ organizerSlug }, "hostSlug")}
          />
          <Text
            label="Location"
            id="st-location"
            value={d.location}
            maxLength={160}
            error={error("location")}
            onChange={(location) => change({ location }, "location")}
          />
          <div className="self-end">
            <Toggle
              checked={d.isLan}
              label="In-person LAN event"
              onChange={(isLan) =>
                change({ isLan, location: isLan && d.location === "Online" ? "" : d.location })
              }
            />
          </div>
          <Text
            label="Casters"
            hint="Separate names with commas"
            value={d.casters.join(",")}
            onChange={(v) => change({ casters: v.split(",").slice(0, 32) }, "casters")}
          />
          <Text
            label="Admins"
            hint="Separate names with commas"
            value={d.admins.join(",")}
            onChange={(v) => change({ admins: v.split(",").slice(0, 32) }, "admins")}
          />
        </div>
      </Disclosure>
      <Disclosure label="Broadcast, rulebook & links" id="st-links" open={!!error("links")}>
        {error("links") && <p className="st-error">{error("links")}</p>}
        <div className="st-two">
          {links
            .filter(([k]) => k !== "aoeEloUrl" || d.game === "aoe2")
            .map(([k, label, placeholder]) => (
              <Text
                key={k}
                label={label}
                value={d.links[k]}
                placeholder={placeholder}
                maxLength={k === "matcherinoId" ? 64 : k === "twitch" ? 200 : 2000}
                onChange={(v) => change({ links: { ...d.links, [k]: v || undefined } }, k)}
              />
            ))}
        </div>
      </Disclosure>
      <Disclosure label="Logo & colors" open={!!(error("logoSvg") || error("accentColor") || error("logoUrl"))}>
        <div className="flex flex-wrap items-center gap-3">
          {svg || image ? (
            <img
              alt="Logo preview"
              width={60}
              height={60}
              src={svg || image!}
              referrerPolicy="no-referrer"
              className="size-16 rounded-lg bg-elevated object-contain p-1"
            />
          ) : (
            <FileImage size={34} aria-hidden className="text-pewter" />
          )}
          <label className="st-button">
            <ArrowDownToLine size={15} aria-hidden /> Upload SVG
            <input
              type="file"
              className="sr-only"
              accept=".svg,image/svg+xml"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  if (file.size > 200000) throw Error("Use an SVG under 200 KB.");
                  const value = await file.text();
                  if (!isSafeLogoSvg(value)) throw Error("Use a plain SVG without scripts or external assets.");
                  change({ logoSvg: value, logoUrl: undefined });
                  setFileError("");
                } catch (e) {
                  setFileError((e as Error).message);
                }
              }}
            />
          </label>
          {(svg || image) && (
            <button className="st-link" onClick={() => change({ logoSvg: undefined, logoUrl: undefined })}>
              Remove logo
            </button>
          )}
          {fileError && (
            <p role="alert" className="st-error">
              {fileError}
            </p>
          )}
        </div>
        <Text
          label="Image URL"
          id="st-logoUrl"
          value={d.logoUrl}
          placeholder="https://…"
          maxLength={2000}
          onChange={(logoUrl) => change({ logoUrl, logoSvg: undefined }, "logoUrl")}
          error={error("logoUrl")}
        />
        <Area
          id="st-logoSvg"
          label="Or paste SVG"
          max={200000}
          rows={3}
          value={d.logoSvg}
          error={error("logoSvg")}
          onChange={(logoSvg) => change({ logoSvg, logoUrl: undefined }, "logoSvg")}
        />
        <div className="flex items-end gap-3">
          <Text
            label="Accent color"
            id="st-accentColor"
            placeholder="#e5a93b"
            value={d.accentColor}
            maxLength={7}
            error={error("accentColor")}
            onChange={(accentColor) => change({ accentColor }, "color")}
          />
          <input
            aria-label="Pick accent color"
            type="color"
            className="size-11 cursor-pointer"
            value={/^#[0-9a-f]{6}$/i.test(d.accentColor ?? "") ? d.accentColor : "#e5a93b"}
            onChange={(e) => change({ accentColor: e.target.value }, "color")}
          />
        </div>
      </Disclosure>
    </div>
  );
}
