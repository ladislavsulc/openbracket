"use client";

import { useDeferredValue, useMemo } from "react";
import { getCountryName } from "@/lib/countries";
import { countryPath, countryOptions } from "@/lib/aoe2/countries";
import { countryOf } from "@/lib/aoe2/identity";
import { playerSearch } from "@/lib/aoe2/client";
import { searchText } from "@/lib/aoe2/calendar";
import type { Competitor } from "@/lib/aoe2/catalog";
import {
  Choice,
  Count,
  DirectoryResults,
  Filters,
  Pager,
  pageSlice,
  SearchBox,
  selectPage,
  useCatalog,
  useFilters,
} from "./directory";
import { playersInEra, eras, isEra } from "@/lib/aoe2/eras";
import { gameCalendar } from "@/lib/aoe2/listings";
import { findLineupNames, lineupDirectory } from "@/lib/aoe2/lineup-names";
import { LineupNames } from "./lineup-names";
import { EraNote } from "./era-note";
import { useLocalIndex } from "./local-links";
import { RankingTable, Source } from "./elements";

export function PlayerIndex({ initial, count, asOf }: { initial: Competitor[]; count: number; asOf: string }) {
  const { data, warning } = useCatalog("players");
  const { values, change, reset, filtered } = useFilters({
    q: "",
    view: "",
    status: "",
    era: "",
    team: "",
    country: "",
    sort: "",
    page: "1",
  });
  const players = data?.players ?? initial;
  const teams = useMemo(
    () => Array.from(new Set(players.map((p) => p.team).filter((t): t is string => !!t))).sort(),
    [players],
  );
  const countries = useMemo(() => countryOptions(players), [players]);
  const selectedCountry = countries.find(([c]) => c === values.country.toUpperCase());
  const { data: local } = useLocalIndex();
  const eraRoster = useMemo(
    () =>
      data && isEra(values.era)
        ? playersInEra(values.era, gameCalendar(data.events, local?.events ?? []))
        : null,
    [data, local, values.era],
  );
  const q = useDeferredValue(values.q);
  const results = useMemo(() => {
    const tokens = q.trim().split(/\s+/).map(searchText).filter(Boolean);
    const selected = players.filter((p) => {
      if (eraRoster && !eraRoster.has(p.id)) return false;
      if (values.status === "ranked" && !p.rank) return false;
      if (values.status === "unranked" && p.rank) return false;
      if (values.team && p.team !== values.team) return false;
      if (values.country && countryOf(p) !== values.country.toUpperCase()) return false;
      if (!tokens.length) return true;
      const name = playerSearch(p);
      return tokens.every((token) => name.includes(token));
    });
    const text = searchText(q);
    return selected.sort((a, b) => {
      if (values.sort === "name") return a.name.localeCompare(b.name, "en");
      if (values.sort === "last") return (b.lastPlayed ?? "").localeCompare(a.lastPlayed ?? "");
      if (values.sort === "peak") return (b.peak ?? 0) - (a.peak ?? 0);
      if (values.sort === "elo") return (b.elo ?? 0) - (a.elo ?? 0);
      return (
        Number(searchText(b.name) === text) - Number(searchText(a.name) === text) ||
        (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
        (b.elo ?? 0) - (a.elo ?? 0)
      );
    });
  }, [players, q, eraRoster, values.status, values.team, values.country, values.sort]);
  const lineups = useMemo(() => findLineupNames(q, values.era), [q, values.era]);
  const byLineups = values.view === "lineups";
  const page = pageSlice(results, values.page);
  const namesPage = pageSlice(lineups, values.page);
  const extras =
    !!q && values.page === "1" && !values.team && !values.status && !values.country && lineups.length > 0;
  if (byLineups)
    return (
      <div id="directory" tabIndex={-1} className="focus:outline-none">
        <div className="mb-3">
          <button className="more-link min-h-9" type="button" onClick={() => change({ view: "" }, true)}>
            ← Back to player profiles
          </button>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <SearchBox
            label="Search lineups by player, team or event"
            placeholder="Player or team"
            value={values.q}
            onChange={(q) => change({ q })}
          />
          <Choice
            label="Tournament era"
            value={values.era}
            onChange={(era) => change({ era })}
            options={[["", "All eras"], ...eras]}
          />
        </div>
        <EraNote value={values.era} by="rosters" />
        <Count
          count={lineups.length}
          unit="appearance"
          reset={q || values.era ? () => change({ q: "", era: "" }) : undefined}
        />
        <LineupNames rows={namesPage.shown} />
        <Pager {...namesPage} onChange={(next) => selectPage(next, change)} />
      </div>
    );
  const community = local?.profiles?.filter(
    (p) =>
      !p.archiveId &&
      !isEra(values.era) &&
      values.status !== "ranked" &&
      (!values.team || p.team === values.team) &&
      (!values.country || p.country === values.country.toUpperCase()) &&
      q
        .trim()
        .split(/\s+/)
        .every((t) =>
          searchText([p.name, p.team, p.country, getCountryName(p.country)].join(" ")).includes(searchText(t)),
        ),
  );
  return (
    <div id="directory" tabIndex={-1} className="focus:outline-none">
      <div className="flex flex-wrap gap-2.5">
        <SearchBox
          label="Search players, aliases or teams"
          placeholder="Player or team"
          value={values.q}
          onChange={(q) => change({ q })}
        />
        <Filters
          count={[values.status, values.era, values.team, values.country, values.sort].filter(Boolean).length}
        >
          <Choice
            label="Rank status"
            value={values.status}
            onChange={(status) => change({ status })}
            options={[
              ["", "All players"],
              ["ranked", "Ranked"],
              ["unranked", "Unranked"],
            ]}
          />
          <Choice
            label="Tournament era"
            value={values.era}
            onChange={(era) => change({ era })}
            options={[["", "All eras"], ...eras]}
          />
          <Choice
            label="Team"
            value={values.team}
            onChange={(team) => change({ team })}
            options={[["", "All teams"], ...teams]}
          />
          <Choice
            label="Country"
            value={values.country.toUpperCase()}
            onChange={(country) => change({ country })}
            options={[["", "All countries"], ...countries]}
          />
          <Choice
            label="Sort players"
            value={values.sort}
            onChange={(sort) => change({ sort })}
            options={[
              ["", "By rank"],
              ["elo", "Highest Elo"],
              ["peak", "Highest peak"],
              ["last", "Recently played"],
              ["name", "Name A–Z"],
            ]}
          />
        </Filters>
      </div>
      <EraNote value={values.era} by="rosters" />
      {warning}
      <DirectoryResults name="players" waiting={!data && !warning} reset={filtered ? reset : undefined}>
        <Count
          count={data || filtered ? results.length : count}
          unit="player"
          reset={filtered ? reset : undefined}
        >
          <Source date={data?.playersChecked?.slice(0, 10) ?? data?.asOf ?? asOf} />
        </Count>
        {selectedCountry && (
          <a className="more-link mb-1" href={countryPath(selectedCountry[0])}>
            Explore {selectedCountry[1]} →
          </a>
        )}
        {!!results.length && <RankingTable players={page.shown} />}
        {!!community?.length && values.page === "1" && (
          <section className="mt-6">
            <h2 className="small-title">Community profiles</h2>
            <p className="mt-1 mb-2 text-xs text-pewter">
              These players have a profile outside the tournament standings.
            </p>
            {community.slice(0, 8).map((p) => (
              <a
                key={p.slug}
                href={"/players/" + p.slug}
                className="row-link flex items-center justify-between gap-2 py-2 text-sm"
              >
                <span className="row-title">{p.name}</span>
                <span className="text-pewter">
                  {[p.team, getCountryName(p.country)].filter(Boolean).join(" · ")}
                </span>
              </a>
            ))}
            {community.length > 8 && (
              <a className="more-link mt-2" href={"/players?game=aoe2&q=" + encodeURIComponent(values.q)}>
                Full player directory →
              </a>
            )}
          </section>
        )}
        {extras && (
          <div className="mt-6">
            <LineupNames rows={lineups.slice(0, 4)} />
            {lineups.length > 4 && (
              <button className="more-link my-2" onClick={() => change({ view: "lineups" }, true)}>
                See all {lineups.length} appearances →
              </button>
            )}
          </div>
        )}
        {!values.q && (
          <a className="more-link mr-5 mt-3" href={lineupDirectory}>
            Explore names from team and guest lineups →
          </a>
        )}
        {!values.q && (
          <a className="more-link mt-3" href="/games/aoe2/coverage/players">
            Help complete player records →
          </a>
        )}
        {values.q && (
          <a className="more-link mt-3" href={"/games/aoe2/ladder?q=" + encodeURIComponent(values.q)}>
            Search this name on the ranked ladder →
          </a>
        )}
        <Pager {...page} onChange={(next) => selectPage(next, change)} />
      </DirectoryResults>
    </div>
  );
}
