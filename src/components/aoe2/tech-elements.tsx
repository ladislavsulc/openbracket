import { Castle, ChevronRight, ScrollText, Swords } from "lucide-react";
import { techPath, kindLabel, costText, type TechItem } from "@/lib/aoe2/tech";

export function KindIcon({ kind }: { kind: string }) {
  const Icon = kind === "Tech" ? ScrollText : kind === "Building" ? Castle : Swords;
  return (
    <Icon
      size={20}
      className={kind === "Tech" ? "text-ice" : kind === "Building" ? "text-emerald" : "text-amber"}
      aria-hidden
    />
  );
}

export function TechRow({ item }: { item: TechItem }) {
  return (
    <a className="row-link flex items-center gap-3.5 py-3.5 sm:gap-5" href={techPath(item.kind, item.name)}>
      <KindIcon kind={item.kind} />
      <div className="min-w-0 flex-1">
        <h2 className="row-title">{item.name}</h2>
        <p className="table-label mt-0.5">
          {kindLabel(item.kind)} · {item.civilizations.length}{" "}
          {item.civilizations.length === 1 ? "civilization" : "civilizations"}
        </p>
        <p className="mt-1 text-[13px] text-pewter sm:hidden">{costText(item.variants[0])}</p>
      </div>
      <span className="hidden text-sm text-pewter tabular-nums sm:block">{costText(item.variants[0])}</span>
      <ChevronRight className="shrink-0 text-meta" size={16} aria-hidden />
    </a>
  );
}

export function UniqueLinks({ items, kind }: { items: string[]; kind: string }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {items.map((name) => (
        <a
          key={name}
          className="inline-flex items-center gap-2 py-1 text-sm font-medium hover:text-amber"
          href={techPath(kind, name)}
        >
          <KindIcon kind={kind} /> {name}
        </a>
      ))}
    </div>
  );
}
