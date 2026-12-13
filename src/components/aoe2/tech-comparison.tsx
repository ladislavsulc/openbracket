"use client";

import { Check, Copy, Repeat2, Search, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import tree from "@/content/aoe2/tech-tree.json";
import { number, searchText } from "@/lib/aoe2/calendar";
import { civPath } from "@/lib/aoe2/identity";
import { uniqueResearch } from "@/lib/aoe2/guides";
import {
  costText,
  displayStat,
  kindLabel,
  production,
  resources,
  techPath,
  techSlug,
  techStats,
  type TechItem,
} from "@/lib/aoe2/tech";
import { Choice, SearchBox, useFilters, useInteractive } from "./directory";
import { KindIcon } from "./tech-elements";

const slug = (item: TechItem) => techSlug(item.kind, item.name);
const itemIndex = new Map(tree.map((t) => [slug(t), t]));
const examples = {
  Unit: ["unit-crossbowman", "unit-knight"],
  Building: ["building-watch-tower", "building-castle"],
  Tech: ["tech-thumb-ring", "tech-bracer"],
};
type Column = "a" | "b";
const position = (id: Column) => (id === "a" ? "first" : "second");
const names = { Unit: "Units", Building: "Buildings", Tech: "Technologies" };

function Picker({
  id,
  current,
  choose,
  dismiss,
}: {
  id: Column;
  current: TechItem;
  choose: (slug: string) => void;
  dismiss: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const term = searchText(q);
  const items = tree.filter((t) => (!kind || t.kind === kind) && searchText(t.name).includes(term));
  items.sort(
    (a, b) =>
      Number(searchText(b.name).startsWith(term)) - Number(searchText(a.name).startsWith(term)) ||
      Number(b.kind === current.kind) - Number(a.kind === current.kind),
  );
  useLayoutEffect(() => {
    const node = box.current!;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    node.querySelector("input")?.focus();
    return () => {
      node.close();
      document.body.style.overflow = original;
    };
  }, []);
  return (
    <dialog
      ref={box}
      aria-labelledby="item-picker-title"
      className="m-auto w-[min(94vw,34rem)] rounded-xl border border-line bg-ground text-chalk shadow-xl backdrop:bg-black/70"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="item-picker-title" className="small-title">
            Choose {position(id)} item
          </h2>
          <button
            type="button"
            className="grid size-10 place-items-center rounded-lg hover:bg-surface"
            aria-label="Close"
            onClick={dismiss}
          >
            <X size={20} />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <SearchBox label="Search all items" value={q} onChange={setQ} />
          <Choice
            label="Item type"
            options={[["", "All types"], ...(Object.entries(names) as [string, string][])]}
            value={kind}
            onChange={setKind}
          />
        </div>
        <p className="table-label mt-3" role="status">
          {items.length === 1 ? "1 result" : items.length + " results"}
        </p>
        <div
          className="mt-1 h-[min(50dvh,26rem)] overflow-y-auto overscroll-contain p-1"
          key={term + "/" + kind}
        >
          {items.map((t) => (
            <button
              key={slug(t)}
              type="button"
              className="row-link flex min-h-14 w-full items-center gap-3 py-2 pr-1 text-left"
              aria-pressed={t === current}
              onClick={() => choose(slug(t))}
            >
              <KindIcon kind={t.kind} />
              <span className="min-w-0 flex-1">
                <span className="row-title text-sm">{t.name}</span>
                <span className="table-label block">
                  {kindLabel(t.kind)} · {costText(t.variants[0])}
                </span>
              </span>
              {t === current && <Check size={18} className="text-amber" aria-hidden />}
            </button>
          ))}
          {!items.length && (
            <p className="py-4 text-sm text-pewter">Try another name or change the item type.</p>
          )}
        </div>
      </div>
    </dialog>
  );
}

type Production = ReturnType<typeof production>;
type Measurement = [string, number | undefined, number | undefined, string?];

function Row({ cell: [label, left, right, unit = ""] }: { cell: Measurement }) {
  const delta = left == null || right == null ? null : Number((right - left).toFixed(3));
  return (
    <tr className="row-link">
      <th scope="row" className="py-3 text-left font-medium text-pewter">
        {label}
      </th>
      <td>{displayStat(left, unit) ?? "—"}</td>
      <td>{displayStat(right, unit) ?? "—"}</td>
      <td className="text-pewter">
        {delta == null
          ? "—"
          : delta === 0
            ? "="
            : (delta > 0 ? "+" : "−") + displayStat(Math.abs(delta), unit)}
      </td>
    </tr>
  );
}

function Summary({
  id,
  data,
  count,
  onCount,
  onVariant,
  open,
}: {
  id: Column;
  data: Production;
  count: string;
  onCount: (v: string) => void;
  onVariant: (v: string) => void;
  open: () => void;
}) {
  const { item, values, variant } = data;
  const interactive = useInteractive();
  const research = item.kind === "Tech" && uniqueResearch.get(item.name);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <button
        className="control relative w-full !items-start !gap-2 !px-1.5 text-left min-[375px]:!px-2.5 sm:!items-center sm:!px-4"
        type="button"
        disabled={!interactive}
        onClick={(e) => {
          e.currentTarget.focus();
          open();
        }}
      >
        <span className="sr-only">Choose {position(id)} item, currently </span>
        <span className="row-title flex-1 max-[375px]:!text-sm">
          <span className={(id === "a" ? "text-amber" : "text-ice") + " mr-1.5 uppercase max-[375px]:block"}>
            {id}{" "}
          </span>
          {item.name}
        </span>
        <Search
          className="shrink-0 text-pewter max-[375px]:absolute max-[375px]:end-2 max-[375px]:top-2.5"
          size={16}
          aria-hidden
        />
      </button>
      <a
        className="flex w-fit items-center gap-2 py-1 text-[13px] text-pewter hover:text-white"
        href={techPath(item.kind, item.name)}
      >
        <KindIcon kind={item.kind} />
        <span className="underline underline-offset-4">{kindLabel(item.kind)} details</span>
      </a>
      {item.variants.length > 1 && (
        <Choice
          label={item.name + " variant"}
          value={variant}
          onChange={onVariant}
          options={item.variants.map((_, i) => [String(i + 1), "Variant " + (i + 1)])}
        />
      )}
      <p className="text-[13px] text-pewter sm:text-sm">{costText(values) || "No resource cost listed"}</p>
      {research && <p className="text-sm">{research.effect}</p>}
      {item.kind !== "Tech" && (
        <label className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 text-[13px] text-pewter sm:gap-3 sm:text-sm">
          Qty
          <input
            className="control w-[5rem] !px-2 text-center"
            aria-label={position(id) + " quantity"}
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            step={1}
            disabled={!interactive}
            value={count}
            onChange={(e) => {
              const value = e.target.value;
              if (!value || /^\d+$/.test(value))
                onCount(value && String(Math.max(1, Math.min(Number(value), 500))));
            }}
            onBlur={() => {
              if (!Number(count)) onCount("1");
            }}
          />
        </label>
      )}
    </div>
  );
}

function ShareComparison() {
  const [result, setResult] = useState("");
  return (
    <div className="flex max-w-full flex-wrap items-center gap-2">
      <button
        className="more-link !min-h-10"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(location.href);
            setResult("ok");
            window.setTimeout(() => setResult(""), 3000);
          } catch {
            setResult(location.href);
          }
        }}
      >
        <Copy size={14} aria-hidden />
        <span aria-live="polite">{result === "ok" ? "Link copied" : "Copy comparison link"}</span>
      </button>
      {result.startsWith("http") && (
        <input
          className="control"
          readOnly
          aria-label="Comparison link"
          value={result}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}

export function TechComparison() {
  const { values, change } = useFilters({ a: "", b: "", qa: "1", qb: "1", va: "1", vb: "1", different: "" });
  const first = itemIndex.get(values.a) ?? itemIndex.get("unit-knight")!;
  const options = examples[first.kind as keyof typeof examples];
  const second = itemIndex.get(values.b) ?? itemIndex.get(options.find((s) => s !== slug(first))!)!;
  const a = production(first, values.va, values.qa);
  const b = production(second, values.vb, values.qb);
  function fieldValue(data: Production, value: string) {
    return value === "" ? "" : String(data.count);
  }
  const [editing, setEditing] = useState<Column | null>(null);
  const shared = first.civilizations.filter((name) => second.civilizations.includes(name));
  const costs: Measurement[] = resources
    .filter((r) => a.cost(r) || b.cost(r))
    .map((r) => [r, a.cost(r), b.cost(r)]);
  costs.push(["Resources", a.total, b.total], ["Time", a.totalTime, b.totalTime, " s"]);
  const stats: Measurement[] = techStats
    .filter(([key]) => a.values[key] != null || b.values[key] != null)
    .map(([key, label, unit]) => [label, a.values[key], b.values[key], unit]);
  const filter = ([, l, r]: Measurement) => !values.different || l !== r;
  const columns = [
    ["a", a],
    ["b", b],
  ] as const;
  const selection = { a: slug(first), b: slug(second) };
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2 sm:gap-5">
        {columns.map(([id, data]) => (
          <div key={id} className="contents">
            {id === "b" && (
              <button
                className="control self-start !px-2 sm:!px-3"
                aria-label="Swap items"
                type="button"
                onClick={() =>
                  change({
                    a: selection.b,
                    b: selection.a,
                    va: b.variant,
                    vb: a.variant,
                    qa: values.qb,
                    qb: values.qa,
                  })
                }
              >
                <Repeat2 size={17} aria-hidden />
              </button>
            )}
            <Summary
              id={id}
              data={data}
              count={fieldValue(data, id === "a" ? values.qa : values.qb)}
              onCount={(n) => change({ [id === "a" ? "qa" : "qb"]: n })}
              onVariant={(v) => change({ [id === "a" ? "va" : "vb"]: v })}
              open={() => setEditing(id)}
            />
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-amber"
            checked={!!values.different}
            onChange={(e) => change({ different: e.target.checked ? "1" : "" })}
          />
          Differences only
        </label>
        <ShareComparison key={JSON.stringify(values)} />
      </div>
      <table className="mt-2 w-full table-fixed text-right text-[12px] tabular-nums min-[375px]:text-[13px] sm:text-sm">
        <caption className="sr-only">
          Total production cost and base statistics. Difference is the second value minus the first.
        </caption>
        <thead className="sticky top-[60px] z-[1] bg-ground">
          <tr className="border-b border-line">
            <th className="w-[25%] py-3 min-[400px]:w-[30%] text-left font-semibold" scope="col">
              Totals
            </th>
            {columns.map(([id, { item, count }]) => (
              <th
                scope="col"
                key={id}
                className={"row-title py-3 pl-1 " + (id === "a" ? "text-amber" : "text-ice")}
              >
                {count !== 1 ? count + " × " : ""}
                <span className="uppercase min-[440px]:hidden">{id}</span>
                <span className="max-[439px]:sr-only">{item.name}</span>
              </th>
            ))}
            <th scope="col" className="w-[25%] break-words min-[400px]:w-[21%] pl-1 font-medium text-pewter">
              <span className="sm:hidden">Diff.</span>
              <span className="hidden sm:inline">Difference</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {costs.filter(filter).map((cell) => (
            <Row key={cell[0]} cell={cell} />
          ))}
          {!costs.some(filter) && (
            <tr>
              <td className="py-3 text-left text-pewter" colSpan={4}>
                Totals are the same.
              </td>
            </tr>
          )}
        </tbody>
        {!!stats.length && (
          <tbody>
            <tr>
              <th
                className="border-b border-line pt-6 pb-3 text-left font-semibold"
                scope="rowgroup"
                colSpan={4}
              >
                Base stats per item
              </th>
            </tr>
            {stats.filter(filter).map((cell) => (
              <Row key={cell[0]} cell={cell} />
            ))}
            {!stats.some(filter) && (
              <tr>
                <td className="py-3 text-left text-pewter" colSpan={4}>
                  Base values are the same.
                </td>
              </tr>
            )}
          </tbody>
        )}
      </table>
      <p className="mt-4 text-[13px] leading-5 text-pewter">
        Time assumes one production queue or one builder. Values exclude upgrades and civilization bonuses.
        Differences show the second value minus the first. A dash means a value is unavailable or does not
        apply.
      </p>
      <details className="mt-6 border-t border-line text-sm">
        <summary className="py-4 font-semibold">
          Civilizations with both items ({number(shared.length)})
        </summary>
        {!shared.length ? (
          <p className="text-pewter">No civilization has both in its tech tree.</p>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4">
            {shared.map((name) => (
              <a key={name} href={civPath(name)} className="row-link py-3 hover:text-amber">
                {name}
              </a>
            ))}
          </div>
        )}
      </details>
      {editing && (
        <Picker
          id={editing}
          current={editing === "a" ? first : second}
          dismiss={() => setEditing(null)}
          choose={(newSlug) => {
            if (selection[editing] !== newSlug)
              change({
                ...selection,
                [editing]: newSlug,
                [editing === "a" ? "va" : "vb"]: "1",
                [editing === "a" ? "qa" : "qb"]: "1",
              });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
