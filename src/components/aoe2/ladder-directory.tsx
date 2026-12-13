"use client";

import { accountsByProfile, linkedBoard } from "@/lib/aoe2/accounts";
import { archiveProfile } from "@/lib/aoe2/identity";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronRight, Copy, RotateCcw, X } from "lucide-react";
import { countryPath } from "@/lib/aoe2/countries";
import { getCountryName } from "@/lib/countries";
import { CountryFlag } from "@/components/ui/country-flag";
import { day, number, HUB } from "@/lib/aoe2/calendar";
import {
  boards,
  boardFor,
  boardLink,
  countryOptions,
  filterBoard,
  games,
  ladderDate,
  modeChoices,
  percentage,
  profileLink,
  publicName,
  rankedSource,
  winRate,
  type Board,
  type LadderRow,
} from "@/lib/aoe2/ladder";
import { Source } from "./elements";
import { Choice, Count, Filters, Pager, pageSlice, SearchBox, selectPage, useFilters } from "./directory";
import { PlayerForm } from "./player-form";
import { useLeaderboard } from "./use-leaderboard";
import { useRankedSearch } from "./use-ranked-search";
import { accountRanks, type AccountRank } from "@/lib/aoe2/ranked-search";

function Streak({ value }: { value: number }) {
  const Arrow = value > 0 ? ArrowUp : ArrowDown;
  if (!value) return <span className="text-pewter">0</span>;
  return (
    <span className={"inline-flex items-center gap-0.5 " + (value > 0 ? "text-emerald" : "text-red-300")}>
      <Arrow size={14} aria-hidden />
      <span className="sr-only">{value > 0 ? "Wins " : "Losses "}</span>
      {Math.abs(value)}
    </span>
  );
}

function Record({ row }: { row: LadderRow }) {
  const rate = percentage(winRate(row));
  return (
    <div className="flex items-center justify-end gap-3 tabular-nums">
      <span aria-hidden className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-[#40495a] xl:block">
        <span className="block h-full bg-emerald" style={{ width: rate }} />
      </span>
      <span className="w-[4.25rem] text-right">{rate}</span>
    </div>
  );
}

function OtherBoards({ profile, mode }: { profile: number; mode: string }) {
  const [results, setResults] = useState<AccountRank[]>();
  const summary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (results) summary.current?.focus();
  }, [results]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function check() {
    setBusy(true);
    setFailed(false);
    try {
      const ranks = await accountRanks(profile);
      setResults(ranks.filter((rank) => rank.board.mode !== mode));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  if (!results)
    return (
      <>
        <button type="button" className="more-link" disabled={busy} onClick={check}>
          {busy
            ? "Checking other ladders…"
            : failed
              ? "Retry other ladders"
              : "Find this account on other ladders"}{" "}
          <ChevronRight size={14} aria-hidden />
        </button>
        {failed && (
          <p role="status" className="text-sm text-pewter">
            The other rankings couldn’t load. Try again or refresh the page.
          </p>
        )}
      </>
    );
  return (
    <div
      className="mt-1 rounded focus-visible:outline-2 focus-visible:outline-amber"
      ref={summary}
      tabIndex={-1}
      role="region"
      aria-label="Other rankings"
    >
      {!results.length && (
        <p className="text-sm text-pewter">No other rankings found for this account in the ladders checked.</p>
      )}
      {results.map(({ rank, rating, board }) => (
        <a
          key={board.mode}
          className="row-link flex flex-wrap items-center gap-2 py-2 text-sm"
          href={boardLink(board.mode, profile)}
        >
          <span className="row-title mr-auto">{board.label}</span>
          <span className="text-pewter">#{number(rank)}</span>
          <span className="min-w-14 text-right font-mono text-amber">{rating}</span>
          <ChevronRight size={15} aria-hidden />
        </a>
      ))}
    </div>
  );
}

function OtherAccounts({ query, current, country }: { query: string; current: string; country: string }) {
  const hits = useRankedSearch(query)?.filter(
    (account) =>
      (!country || country === account.country) && account.ranks.every((item) => item.board.mode !== current),
  );
  if (!hits?.length) return null;
  return (
    <section aria-label="On other ladders" className="mt-5 space-y-1">
      <h3 className="small-title">On other ladders</h3>
      {hits.map(({ handle, country, id, ranks, href }) => (
        <a key={id} href={href} className="row-link flex flex-wrap items-center gap-2 py-3 text-sm">
          {country && <CountryFlag code={country} decorative={false} />}
          <span className="mr-auto flex min-w-0 flex-col">
            <bdi className="row-title [overflow-wrap:anywhere]">{handle}</bdi>
            <span className="text-xs text-pewter">DE #{id}</span>
          </span>
          <span className="text-pewter">
            {ranks[0].board.label} · #{number(ranks[0].rank)}
          </span>
          <ChevronRight size={14} aria-hidden />
        </a>
      ))}
    </section>
  );
}

function Profile({ row, board, close }: { row: LadderRow; board: Board; close: () => void }) {
  const [rank, id, , country, rating, peak, wins, losses, streak, date] = row;
  const [copied, setCopied] = useState<"idle" | "copied" | "manual">("idle");
  const link = boardLink(board.mode, id);
  const title = publicName(row);
  const archived = accountsByProfile.get(id);
  return (
    <section
      className="mt-4 rounded-lg border border-amber/40 bg-surface p-4 sm:p-6"
      aria-label="Ranked account"
    >
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="table-label mb-1">
            {board.label} · DE #{id}
          </p>
          <h2 className="section-title flex items-center gap-2.5">
            {country && <CountryFlag code={country} decorative={false} />}
            <bdi className="[overflow-wrap:anywhere]">{title}</bdi>
          </h2>
          {country && (
            <a className="more-link mt-1" href={countryPath(country)}>
              {getCountryName(country)} →
            </a>
          )}
        </div>
        <button className="control" aria-label="Close ranked profile" onClick={close}>
          <X size={16} aria-hidden />
        </button>
      </header>
      <dl className="my-4 grid grid-cols-2 gap-4 border-y border-line py-4 text-base tabular-nums sm:grid-cols-4 lg:grid-cols-7">
        {[
          ["World rank", "#" + number(rank)],
          ["Rating", rating],
          ["Peak", peak],
          ["Games", number(games(row))],
          ["Win rate", percentage(winRate(row))],
          ["Streak", <Streak key="streak" value={streak} />],
          ["Last played", day(date)],
        ].map(([label, value]) => (
          <div key={String(label)}>
            <dt className="table-label mb-1">{label}</dt>
            <dd className={"font-semibold " + (label === "Rating" ? "text-amber" : "")}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-pewter">
          <strong className="font-medium text-chalk">{number(wins)} wins</strong> · {number(losses)} losses ·{" "}
          {number(board.count)} ranked accounts
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="control"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(location.origin + link);
                setCopied("copied");
              } catch {
                setCopied("manual");
              }
            }}
          >
            {copied === "copied" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
            {copied === "copied" ? "Link copied" : "Copy profile link"}
          </button>
          {archived ? (
            <>
              <a className="control primary" href={archiveProfile(archived.id)}>
                Tournament profile <ChevronRight size={15} aria-hidden />
              </a>
              <a className="control" href={"/studio/players/new?elo=" + archived.id}>
                Suggest profile edit
              </a>
            </>
          ) : (
            <a
              className="control"
              href={"/studio/players/new?profile=" + id + "&name=" + encodeURIComponent(title)}
            >
              Suggest player profile
            </a>
          )}
          <a className="control" href={profileLink(id)} rel="noreferrer" target="_blank">
            AoE II Companion <ArrowUpRight size={16} aria-hidden />
          </a>
        </div>
      </div>
      {copied === "manual" && (
        <input
          readOnly
          aria-label="Profile link"
          className="control mb-3 w-full"
          defaultValue={location.origin + link}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      {(board.mode === "rm_1v1" || board.mode === "rm_team") && (
        <PlayerForm key={board.mode + id} profile={id} team={board.mode === "rm_team"} />
      )}
      <OtherBoards profile={id} mode={board.mode} />
    </section>
  );
}

export function LadderDirectory() {
  const { values, change } = useFilters({
    mode: boards[0].mode,
    linked: "",
    q: "",
    country: "",
    recent: "",
    sort: "",
    page: "1",
    profile: "",
  });
  const board = boardFor(values.mode);
  const linked = values.linked === "1";
  const filters = [linked, values.country, values.recent, values.sort].filter(Boolean).length;
  const filtered = !!(filters || values.q);
  const profile = Number(values.profile);
  const complete =
    filtered || Number(values.page) > 1 || (!!values.profile && !board.first.some((row) => row[1] === profile));
  const state = useLeaderboard(board, !linked && complete);
  const known = useMemo(() => linkedBoard(board.mode), [board.mode]);
  const rows = linked ? known : state.rows;
  const { loading, error, retry } = state;
  const full = linked || state.full;
  const countries = useMemo(() => countryOptions(board), [board]);
  const q = useDeferredValue(values.q);
  const { country, sort, recent } = values;
  const results = useMemo(
    () =>
      filterBoard(
        rows,
        { country, q, sort, recent },
        linked ? (id) => accountsByProfile.get(id)?.player : undefined,
      ),
    [country, rows, q, sort, recent, linked],
  );
  const page = pageSlice(results, values.page);
  const selected = profile && rows.find((row) => row[1] === profile);
  const region = useRef<HTMLDivElement>(null);
  const last = useRef<HTMLButtonElement | null>(null);
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    if (moved && selected) {
      region.current?.focus({ preventScroll: true });
      region.current?.scrollIntoView({ block: "start" });
      setMoved(false);
    }
  }, [moved, selected]);
  function close() {
    change({ profile: "", page: values.page });
    (last.current?.isConnected ? last.current : document.getElementById("directory"))?.focus();
  }
  const reset = { linked: "", country: "", recent: "", sort: "", q: "", profile: "" };
  return (
    <div id="directory" tabIndex={-1} className="focus:outline-none">
      <div className="flex flex-wrap gap-2.5">
        <Choice
          label="Ranked ladder"
          options={modeChoices}
          value={board.mode}
          onChange={(mode) =>
            change(
              { mode, profile: "", country: boardFor(mode).countries.includes(country) ? country : "" },
              true,
            )
          }
        />
        <SearchBox
          label="Search handle or profile ID"
          placeholder="Handle or ID"
          value={values.q}
          onChange={(q) => change({ q, profile: "" })}
        />
        <Filters count={filters}>
          <Choice
            label="Country"
            value={country}
            options={[["", "All countries"], ...countries]}
            onChange={(country) => change({ country, profile: "" })}
          />
          <Choice
            label="Last game"
            value={recent}
            options={[
              ["", "Any activity"],
              ["7", "Last 7 days"],
              ["30", "Last 30 days"],
            ]}
            onChange={(recent) => change({ recent, profile: "" })}
          />
          <Choice
            label="Sort accounts"
            value={sort}
            onChange={(sort) => change({ sort, profile: "" })}
            options={[
              ["", "By rank"],
              ["peak", "Highest peak"],
              ["win", "Highest win rate"],
              ["games", "Most games"],
              ["streak", "Winning streak"],
              ["last", "Last played"],
            ]}
          />
        </Filters>
      </div>
      {(known.length > 0 || linked) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            className={
              "inline-flex min-h-9 items-center gap-2 text-sm font-medium hover:underline " +
              (linked ? "text-amber" : "text-pewter")
            }
            aria-pressed={linked}
            onClick={() => change({ linked: linked ? "" : "1", profile: "" }, true)}
          >
            <span
              aria-hidden
              className={
                "grid size-4 place-items-center rounded border " +
                (linked ? "border-amber bg-amber text-ground" : "border-pewter/60")
              }
            >
              {linked && <Check size={14} />}
            </span>
            Linked tournament players ({known.length})
          </button>
          {linked && (
            <a className="more-link text-xs" href={HUB + "/coverage"}>
              How we link IDs →
            </a>
          )}
        </div>
      )}
      <div ref={region} tabIndex={-1} className="scroll-mt-24 focus:outline-none">
        {selected ? (
          <Profile key={board.mode + profile} row={selected} board={board} close={close} />
        ) : (
          values.profile &&
          full && (
            <p role="status" className="mt-4 text-sm text-pewter">
              {linked
                ? "That profile is outside the linked player list."
                : "That profile has no active rank on this ladder."}{" "}
              {/^[1-9]\d{0,9}$/.test(values.profile) && (
                <a className="more-link mr-2" href={profileLink(profile)} target="_blank" rel="noreferrer">
                  Check on AoE II Companion ↗
                </a>
              )}
              <button className="more-link" onClick={close}>
                Clear profile
              </button>
            </p>
          )
        )}
      </div>
      <Count
        unit="account"
        count={filtered ? results.length : board.count}
        reset={filtered ? () => change(reset) : undefined}
      >
        <Source href={rankedSource} date={ladderDate}>
          AoE II Companion
        </Source>
      </Count>
      {board.countries.includes(country) && (
        <a href={countryPath(country)} className="more-link mb-3">
          Explore {getCountryName(country)} →
        </a>
      )}
      {loading && (
        <p className="py-6 text-sm text-pewter" role="status">
          Loading {board.label}…
        </p>
      )}
      {error && (
        <p role="alert" className="mb-3 text-sm text-pewter">
          The full ladder couldn’t load. Showing matches from the first {board.first.length} only.{" "}
          <button className="more-link" onClick={retry}>
            <RotateCcw size={14} aria-hidden /> Retry
          </button>
        </p>
      )}
      {!loading && !!page.shown.length && (
        <table className="w-full table-fixed text-left text-sm tabular-nums sm:text-[15px]">
          <caption className="sr-only">{board.label} rankings</caption>
          <thead>
            <tr className="table-label border-b border-line">
              <th className="w-12 py-2 sm:w-16" scope="col">
                Rank
              </th>
              <th scope="col">Player</th>
              <th className="w-16 text-right sm:w-20" scope="col">
                Rating
              </th>
              <th className="hidden w-20 text-right sm:table-cell" scope="col">
                Peak
              </th>
              <th className="hidden w-20 text-right md:table-cell" scope="col">
                Games
              </th>
              <th className="hidden w-20 text-right min-[400px]:table-cell xl:w-44" scope="col">
                Win rate
              </th>
              <th className="hidden w-24 text-right lg:table-cell" scope="col">
                Streak
              </th>
              <th className="hidden w-32 text-right lg:table-cell" scope="col">
                Last played
              </th>
              <th className="w-6" scope="col">
                <span className="sr-only">Details</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {page.shown.map((row) => {
              const [rank, id, , flag, rating, peak, , , streak, date] = row;
              return (
                <tr key={id} className={"row-link relative " + (id === profile ? "bg-amber/5" : "")}>
                  <td className="py-3 text-pewter">{number(rank)}</td>
                  <th className="py-2.5 text-left font-medium" scope="row">
                    <button
                      type="button"
                      aria-expanded={profile === id}
                      onClick={(e) => {
                        if (profile === id) {
                          close();
                          return;
                        }
                        last.current = e.currentTarget;
                        change({ profile: String(id), page: values.page }, true);
                        setMoved(true);
                      }}
                      className="row-title flex w-full items-center gap-2 text-left after:absolute after:inset-0"
                    >
                      {flag && <CountryFlag code={flag} decorative={false} />}
                      <span className="min-w-0">
                        <bdi className="block [overflow-wrap:anywhere]">{publicName(row)}</bdi>
                        <span className="block text-xs font-normal text-pewter">
                          #{id}
                          {accountsByProfile.has(id) && (
                            <span className="text-amber [overflow-wrap:anywhere]">
                              {" "}
                              · {accountsByProfile.get(id)?.player}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </th>
                  <td className="text-right font-mono font-medium text-amber">{rating}</td>
                  <td className="hidden text-right text-pewter sm:table-cell">{peak}</td>
                  <td className="hidden text-right md:table-cell">{number(games(row))}</td>
                  <td className="hidden min-[400px]:table-cell">
                    <Record row={row} />
                  </td>
                  <td className="hidden text-right lg:table-cell">
                    <Streak value={streak} />
                  </td>
                  <td className="hidden text-right text-pewter lg:table-cell">{day(date)}</td>
                  <td>
                    <ChevronRight size={15} className="ml-auto text-pewter" aria-hidden />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {!loading &&
      !selected &&
      !linked &&
      !recent &&
      values.page === "1" &&
      results.length < 6 &&
      (profile || values.q) ? (
        <OtherAccounts query={profile ? "#" + profile : values.q} current={board.mode} country={country} />
      ) : null}
      {!loading && !error && !results.length && (
        <p className="py-4 text-sm text-pewter">
          Try another ladder or look in the{" "}
          <a className="text-amber underline" href={HUB + "/players?q=" + encodeURIComponent(values.q)}>
            tournament archive
          </a>
          .
        </p>
      )}
      {!loading && (
        <Pager
          {...page}
          pages={full || filtered || error ? page.pages : Math.ceil(board.count / 25)}
          onChange={(next) => selectPage(next, (patch) => change({ ...patch, profile: "" }, true))}
        />
      )}
    </div>
  );
}
