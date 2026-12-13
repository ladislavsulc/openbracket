"use client";

import { ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { countryPath, countryRows, type CountryRow } from "@/lib/aoe2/countries";
import { number } from "@/lib/aoe2/calendar";
import { CountryFlag } from "@/components/ui/country-flag";
import { Choice, Count, Filters, Pager, pageSlice, SearchBox, selectPage, useFilters } from "./directory";

const amount = (n: number) => (n ? number(n) : "–");

export function CountryIndex({ rows }: { rows: CountryRow[] }) {
  const { values, change, filtered, reset } = useFilters({
    q: "",
    region: "",
    coverage: "",
    sort: "",
    page: "1",
  });
  const regions = useMemo(() => [...new Set(rows.map((r) => r.region))].sort(), [rows]);
  const picked = useMemo(() => countryRows(rows, values), [rows, values]);
  const page = pageSlice(picked, values.page);
  const mode =
    values.sort === "ranked" || values.sort === "solos" || values.sort === "teams" ? values.sort : "profiles";
  return (
    <div id="directory" tabIndex={-1} className="focus:outline-none">
      <div className="flex flex-wrap gap-2.5">
        <SearchBox
          label="Search countries or regions"
          placeholder="Find country"
          value={values.q}
          onChange={(q) => change({ q })}
        />
        <Filters count={[values.region, values.coverage, values.sort].filter(Boolean).length}>
          <Choice
            label="Region"
            value={values.region}
            onChange={(region) => change({ region })}
            options={[["", "All regions"], ...regions]}
          />
          <Choice
            label="Coverage"
            value={values.coverage}
            onChange={(coverage) => change({ coverage })}
            options={[
              ["", "All countries"],
              ["tournament", "Tournament players"],
              ["ranked", "Ranked in tournaments"],
              ["ladder", "Active ladder accounts"],
            ]}
          />
          <Choice
            label="Sort countries"
            value={values.sort}
            onChange={(sort) => change({ sort })}
            options={[
              ["", "Most tournament players"],
              ["ranked", "Most ranked competitors"],
              ["profiles", "Most ladder accounts"],
              ["solos", "Most RM 1v1 accounts"],
              ["teams", "Most RM team accounts"],
              ["name", "Name A–Z"],
            ]}
          />
        </Filters>
      </div>
      <Count unit="country" count={picked.length} reset={filtered ? reset : undefined} />
      {!!picked.length && (
        <table className="w-full table-fixed text-left text-sm tabular-nums sm:text-[15px]">
          <caption className="sr-only">
            Tournament competitors and active ranked accounts by country or region
          </caption>
          <thead>
            <tr className="table-label border-b border-line">
              <th scope="col" className="py-2">
                Country
              </th>
              <th scope="col" className="hidden w-[16%] lg:table-cell">
                Region
              </th>
              <th scope="col" className="w-16 text-right sm:w-[13%]">
                <span className="hidden sm:inline">Tournament </span>Players
              </th>
              <th
                scope="col"
                className={
                  (mode === "ranked" ? "w-[4.3rem]" : "hidden md:table-cell") + " text-right md:w-[13%]"
                }
              >
                Ranked<span className="hidden xl:inline"> players</span>
              </th>
              <th
                scope="col"
                className={
                  (mode === "solos" ? "w-[4.3rem]" : "hidden md:table-cell") + " text-right md:w-[10%]"
                }
              >
                RM 1v1
              </th>
              <th
                scope="col"
                className={
                  (mode === "teams" ? "w-[4.3rem]" : "hidden md:table-cell") + " text-right md:w-[10%]"
                }
              >
                RM team
              </th>
              <th
                scope="col"
                className={
                  (mode === "profiles" ? "w-[4.5rem]" : "hidden md:table-cell") + " text-right md:w-[12%]"
                }
              >
                <span className="hidden xl:inline">Ladder </span>Accounts
              </th>
              <th scope="col" className="hidden w-6 sm:table-cell">
                <span className="sr-only">Details</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {page.shown.map((row) => (
              <tr key={row.code} className="row-link relative">
                <th scope="row" className="py-2.5 pr-1 text-left font-semibold">
                  <a
                    href={countryPath(row.code)}
                    className="flex min-h-8 items-center gap-2.5 after:absolute after:inset-0 hover:text-amber"
                  >
                    <CountryFlag code={row.code} size="md" />
                    <span className="row-title [overflow-wrap:anywhere]">{row.name}</span>
                  </a>
                </th>
                <td className="hidden text-sm text-pewter lg:table-cell">{row.region}</td>
                <td className={"text-right " + (!values.sort ? "text-amber" : "")}>{amount(row.entrants)}</td>
                {(["ranked", "solos", "teams", "profiles"] as const).map((field) => (
                  <td
                    key={field}
                    className={
                      "text-right " +
                      (field === mode ? "" : "hidden md:table-cell ") +
                      (values.sort === field ? " text-amber" : " text-pewter")
                    }
                  >
                    {amount(row[field])}
                  </td>
                ))}
                <td className="hidden text-pewter sm:table-cell">
                  <ChevronRight className="ml-auto" size={15} aria-hidden />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!picked.length && <p className="py-4 text-sm text-pewter">No country matches these filters.</p>}
      <Pager {...page} onChange={(next) => selectPage(next, change)} />
    </div>
  );
}
