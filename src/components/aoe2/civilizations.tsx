"use client";

import { Check, ChevronRight, Minus, Repeat2 } from "lucide-react";
import matchups from "@/content/aoe2/matchups.json";
import { stats, statsDates, statsLink, rate } from "@/lib/aoe2/stats";
import { HUB, number, searchText } from "@/lib/aoe2/calendar";
import { civPath, slugifyName } from "@/lib/aoe2/identity";
import { guides } from "@/lib/aoe2/guides";
import { techPath } from "@/lib/aoe2/tech";
import type { Civilization } from "@/lib/aoe2/catalog";
import { Choice, Count, SearchBox, useFilters } from "./directory";
import { UniqueLinks } from "./tech-elements";

export function CivilizationIndex({ civs, checks }: { civs: Civilization[]; checks: string[] }) {
  const { values, change, reset, filtered } = useFilters({ q: "", item: "" });
  const term = searchText(values.q);
  const selected = civs.filter((c) => {
    const guide = guides[c.name];
    const matches =
      !term ||
      [
        c.name,
        c.focus,
        ...c.units,
        ...c.techs,
        guide.team,
        ...guide.bonuses,
        ...Object.values(guide.research),
      ].some((s) => searchText(s).includes(term));
    return matches && (!values.item || c.available.includes(values.item));
  });
  return (
    <>
      <div className="flex flex-wrap gap-2.5">
        <SearchBox
          label="Search civilizations, units, bonuses or specialties"
          placeholder="Civ or bonus"
          value={values.q}
          onChange={(q) => change({ q })}
        />
        <Choice
          label="Available upgrade or unit"
          options={[["", "Any upgrade or unit"], ...checks.slice().sort()]}
          value={values.item}
          onChange={(item) => change({ item })}
        />
      </div>
      <Count count={selected.length} unit="civilization" reset={filtered ? reset : undefined} />
      <div className="grid gap-x-8 md:grid-cols-2 xl:grid-cols-3">
        {selected.map((civ) => (
          <a className="row-link group py-5" key={civ.name} href={civPath(civ.name)}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="row-title text-lg">{civ.name}</h2>
              <ChevronRight className="text-meta group-hover:text-amber" size={17} aria-hidden />
            </div>
            <p className="mt-1 text-[13px] text-pewter">{civ.focus}</p>
            <p className="mt-3 text-sm text-chalk/90">{civ.units.join(" · ")}</p>
          </a>
        ))}
      </div>
    </>
  );
}

function Mark({ yes }: { yes: boolean }) {
  return yes ? (
    <span className="inline-flex items-center gap-1.5 text-emerald">
      <Check size={18} aria-hidden />
      <span className="sr-only sm:not-sr-only">Available</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-pewter">
      <Minus size={18} aria-hidden />
      <span className="sr-only sm:not-sr-only">Unavailable</span>
    </span>
  );
}

export type TreeRow = { name: string; kind: string; civs: number[] };
export function CivilizationComparison({
  civs,
  items,
  checks,
}: {
  civs: Civilization[];
  items: TreeRow[];
  checks: string[];
}) {
  const { values, change } = useFilters({ a: "", b: "", q: "", show: "key", different: "" });
  const first = civs.find((c) => c.name === values.a) ?? civs.find((c) => c.name === "Britons") ?? civs[0];
  const second =
    civs.find((c) => c.name === values.b && c !== first) ??
    civs.find((c) => c.name === "Franks" && c !== first) ??
    civs[0];
  const ids = [civs.indexOf(first), civs.indexOf(second)];
  const [a, b] = [stats.civs.indexOf(first.name), stats.civs.indexOf(second.name)];
  const left = matchups.pairTotals[a]?.[b] ?? 0;
  const right = matchups.pairTotals[b]?.[a] ?? 0;
  const total = left + right;
  const rows = items.filter((item) => {
    const [a, b] = ids.map((id) => item.civs.includes(id));
    if (values.different && a === b) return false;
    if (!a && !b && values.show !== "key") return false;
    if (values.show === "key" && !checks.includes(item.name)) return false;
    if (values.show !== "key" && values.show !== "all" && values.show !== item.kind) return false;
    return searchText(item.name).includes(searchText(values.q));
  });
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 min-[390px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-4">
        <Choice
          label="First civilization"
          options={civs.filter((c) => c !== second).map((c) => c.name)}
          value={first.name}
          onChange={(a) => change({ a, b: second.name })}
        />
        <button
          type="button"
          className="control row-span-2 min-[390px]:row-span-1"
          aria-label="Swap civilizations"
          onClick={() => change({ a: second.name, b: first.name })}
        >
          <Repeat2 size={17} className="max-[390px]:rotate-90" aria-hidden />
        </button>
        <Choice
          label="Second civilization"
          options={civs.filter((c) => c !== first).map((c) => c.name)}
          value={second.name}
          onChange={(b) => change({ a: first.name, b })}
        />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 border-b border-line py-5 sm:gap-9">
        {[first, second].map((civ) => (
          <div className="min-w-0" key={civ.name}>
            <a className="small-title hover:text-amber" href={civPath(civ.name)}>
              {civ.name} <ChevronRight size={14} aria-hidden />
            </a>
            <p className="mt-1 mb-3 text-sm text-pewter">{civ.focus}</p>
            <UniqueLinks kind="Unit" items={civ.units} />
            <UniqueLinks kind="Tech" items={civ.techs} />
            <h2 className="table-label mt-3 !text-emerald">Team bonus</h2>
            <p className="mt-1 text-sm leading-relaxed">{guides[civ.name].team}</p>
          </div>
        ))}
      </div>
      <details className="mb-5 -mt-3 text-sm">
        <summary className="w-fit py-2 font-semibold hover:text-amber">
          Compare bonuses and technologies
        </summary>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:gap-9">
          {[first, second].map((civ) => (
            <section key={civ.name}>
              <h2 className="table-label">{civ.name}</h2>
              <ul className="mt-3 list-disc space-y-2 pl-4 leading-relaxed marker:text-amber">
                {guides[civ.name].bonuses.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
              {Object.entries(guides[civ.name].research).map(([name, effect]) => (
                <p key={name} className="mt-3 leading-relaxed">
                  <a className="block text-ice underline underline-offset-4" href={techPath("Tech", name)}>
                    {name}
                  </a>
                  {effect}
                </p>
              ))}
            </section>
          ))}
        </div>
      </details>
      {total > 0 && (
        <section className="mb-6" aria-label="Ranked matchup">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="small-title">Ranked 1v1 · {number(total)} games</h2>
            <a className="more-link" href={statsLink(first.name)}>
              All {first.name} matchups <ChevronRight size={15} />
            </a>
          </div>
          <p className="mt-1 text-[13px] text-pewter">
            Random Map · {statsDates()} · All ratings{total < 100 && " · Small sample"}
          </p>
          <div className="mt-3 flex justify-between gap-4 text-sm tabular-nums">
            <span>
              <strong className="text-amber">{first.name}</strong> · {number(left)} wins
              {total >= 10 && " (" + rate(left, total) + ")"}
            </span>
            <span className="text-right">
              <strong className="text-ice">{second.name}</strong> · {number(right)} wins
              {total >= 10 && " (" + rate(right, total) + ")"}
            </span>
          </div>
          {total >= 10 && (
            <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-sm bg-ice">
              <div className="h-full bg-amber" style={{ width: (100 * left) / total + "%" }} />
            </div>
          )}
        </section>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchBox
          value={values.q}
          label="Find a unit or upgrade"
          placeholder="Unit or tech"
          onChange={(q) => change({ q, show: q && values.show === "key" ? "all" : values.show })}
        />
        <Choice
          label="Show"
          value={values.show}
          onChange={(show) => change({ show })}
          options={[
            ["key", "Key upgrades & units"],
            ["all", "Both tech trees"],
            ["Unit", "Units"],
            ["Tech", "Technologies"],
            ["Building", "Buildings"],
          ]}
        />
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-amber"
            checked={!!values.different}
            onChange={(e) => change({ different: e.target.checked ? "1" : "" })}
          />
          Differences only
        </label>
      </div>
      <table className="w-full table-fixed text-center text-sm">
        <thead className="sticky top-[60px] z-[1] bg-ground">
          <tr className="border-b border-line">
            <th className="w-[44%] py-3 text-left font-semibold" scope="col">
              Item ({rows.length})
            </th>
            <th className="break-words" scope="col">
              {first.name}
            </th>
            <th className="break-words" scope="col">
              {second.name}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => (
            <tr className="row-link" key={item.kind + item.name}>
              <th scope="row" className="py-3 text-left font-medium">
                <a className="hover:text-amber" href={techPath(item.kind, item.name)}>
                  {item.name}
                </a>
              </th>
              {ids.map((id) => (
                <td key={id}>
                  <Mark yes={item.civs.includes(id)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="py-6 text-sm text-pewter">No tech tree entries match these filters.</p>}
    </>
  );
}

export function Availability({ choices }: { choices: { label: string; exists: boolean; kind: string }[] }) {
  return (
    <div className="mt-2 grid gap-x-8 md:grid-cols-2">
      {choices.map(({ label, exists, kind }) => (
        <a
          key={slugifyName(label)}
          className="row-link flex items-center justify-between gap-3 py-3 text-sm"
          href={techPath(kind, label)}
        >
          <span className="row-title">{label}</span>
          <Mark yes={exists} />
        </a>
      ))}
      <a className="more-link mt-3" href={HUB + "/tech-tree"}>
        Browse the complete tech tree →
      </a>
    </div>
  );
}
