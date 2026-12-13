"use client";

import { useDeferredValue, useMemo } from "react";
import { countryOptions, playersByCountry } from "@/lib/aoe2/countries";
import { Star, X } from "lucide-react";
import { HUB, searchText } from "@/lib/aoe2/calendar";
import { followsEvent, followedPlayers } from "@/lib/aoe2/follow";
import { seriesPeriod, seasonOptions } from "@/lib/aoe2/eras";
import { EraNote } from "./era-note";
import { seriesType, seriesTypes, indexMatches, matchFeed } from "@/lib/aoe2/timeline";
import type { Match } from "@/lib/aoe2/series";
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
import { usePreferences } from "./follow-controls";
import { useLocalIndex } from "./local-links";
import { useResults } from "./use-results";
import { SeriesList } from "./series-list";
import { Source } from "./elements";

export function ResultsIndex({
  initial,
  total,
  checked,
}: {
  initial: Match[];
  total: number;
  checked: string;
}) {
  const { data, warning } = useCatalog();
  const local = useLocalIndex();
  const { data: preferences } = usePreferences();
  const { results, unavailable, retry } = useResults();
  const { values, change, reset, filtered } = useFilters({
    q: "",
    year: "",
    country: "",
    kind: "",
    source: "",
    page: "1",
  });
  const ready = !!data && !!results;
  const matches = useMemo(
    () =>
      indexMatches(
        data && results ? matchFeed(data.events, data.players, results, local.data) : initial,
        data?.players ?? [],
      ),
    [data, results, local.data, initial],
  );
  const years = useMemo(
    () => [...new Set(matches.flatMap((m) => (m.year ? [m.year] : [])))].sort().reverse(),
    [matches],
  );
  const regions = useMemo(() => countryOptions(data?.players ?? []), [data]);
  const countryName = regions.find(([code]) => code === values.country.toUpperCase())?.[1];
  const regionIds = useMemo(
    () =>
      values.country
        ? new Set(
            playersByCountry(data?.players ?? [])
              .get(values.country.toUpperCase())
              ?.map((p) => p.id),
          )
        : null,
    [data, values.country],
  );
  const query = useDeferredValue(values.q);
  const selected = useMemo(() => {
    const words = query
      .split(/\s+/)
      .map(searchText)
      .filter((t) => t && !["vs", "v"].includes(t));
    const follows = new Set(preferences?.follows);
    const people = followedPlayers(data?.players ?? [], follows);
    const watched = new Set(local.data?.events.filter((e) => followsEvent(e, follows)).map((e) => e.href));
    return matches
      .filter(({ match: m, terms }) => {
        if (regionIds && !regionIds.has(m.left.id) && !regionIds.has(m.right.id)) return false;
        if (!seriesPeriod(values.year, m) || !seriesType(values.kind, m)) return false;
        if (values.source === "verified" && m.origin === "community") return false;
        if (values.source === "community" && m.origin !== "community") return false;
        if (values.source === "local" && !m.href.startsWith("/tournaments/")) return false;
        if (
          values.source === "following" &&
          !people.has(m.left.id) &&
          !people.has(m.right.id) &&
          !watched.has(m.href) &&
          !(m.eventId && followsEvent({ eloId: m.eventId }, follows))
        )
          return false;
        return words.every((word) => terms.includes(word));
      })
      .map((entry) => entry.match);
  }, [matches, query, regionIds, values.year, values.kind, values.source, preferences, data, local.data]);

  const page = pageSlice(selected, values.page);
  return (
    <div id="directory" tabIndex={-1} className="focus:outline-none">
      <div className="flex flex-wrap gap-2.5">
        <SearchBox
          label="Search players, event or round"
          placeholder="Player or event"
          value={values.q}
          onChange={(q) => change({ q })}
        />
        <Filters count={[values.year, values.kind, values.country, values.source].filter(Boolean).length}>
          <Choice
            label="Show results"
            value={values.source}
            onChange={(source) => change({ source })}
            options={[
              ["", "All results"],
              ["following", "Following"],
              ["local", "Organizer scores"],
              ["verified", "Archive & verified"],
              ["community", "Community scores"],
            ]}
          />
          <Choice
            label="Series type"
            value={values.kind}
            onChange={(kind) => change({ kind })}
            options={seriesTypes}
          />
          <Choice
            label="Country"
            value={values.country.toUpperCase()}
            onChange={(country) => change({ country })}
            options={[["", "All countries"], ...regions]}
          />
          <Choice
            label="Year"
            value={values.year}
            onChange={(year) => change({ year })}
            options={seasonOptions(years)}
          />
        </Filters>
      </div>
      {countryName && (
        <button
          type="button"
          className="control mt-3"
          aria-label={"Remove " + countryName + " filter"}
          onClick={() => change({ country: "" })}
        >
          {countryName}
          <X size={15} aria-hidden />
        </button>
      )}
      <EraNote value={values.year} by="series" />
      {warning}
      {unavailable && (
        <p role="alert" className="my-4 text-sm text-pewter">
          Showing a sample. The full results archive is unavailable.{" "}
          <button className="more-link" type="button" onClick={retry}>
            Try again
          </button>
        </p>
      )}
      {local.error && (
        <p role="status" className="my-4 text-sm text-pewter">
          Organizer results are temporarily unavailable.
        </p>
      )}
      <DirectoryResults
        name="results"
        waiting={!ready && !warning && !unavailable}
        reset={filtered ? reset : undefined}
      >
        <Count
          count={ready || filtered ? selected.length : total}
          unit="series"
          reset={filtered ? reset : undefined}
        >
          <Source date={checked}>Archive scores</Source>
        </Count>
        {!selected.length && values.source === "following" && (
          <a className="control" href={HUB + "/following"}>
            <Star size={16} /> Manage following
          </a>
        )}
        <SeriesList
          key={[values.source, values.kind, values.year, values.country, page.current, query].join("-")}
          matches={page.shown}
          context="feed"
        />
        {ready && <Pager {...page} onChange={(next) => selectPage(next, change)} />}
      </DirectoryResults>
    </div>
  );
}
