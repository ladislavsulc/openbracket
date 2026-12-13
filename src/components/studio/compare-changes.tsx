import type { TournamentInput } from "@/lib/types";
import { compareRows, valueText } from "@/lib/studio/comparison";
import type { Field } from "@/lib/studio/changes";

export function Difference({
  before,
  after,
  label,
  nextLabel = "Your draft",
}: {
  before: unknown;
  after: unknown;
  label: string;
  nextLabel?: string;
}) {
  return (
    <div className="st-compare">
      {[
        [label, valueText(before)],
        [nextLabel, valueText(after)],
      ].map(([name, value]) => (
        <div key={name}>
          <strong className="text-xs text-pewter">{name}</strong>
          <pre tabIndex={value.length > 130 || value.split("\n").length > 8 ? 0 : undefined}>{value}</pre>
        </div>
      ))}
    </div>
  );
}

export function Summary({
  field,
  base,
  draft,
  recovering,
  suggested,
}: {
  field: Field;
  base: TournamentInput;
  draft: TournamentInput;
  recovering?: boolean;
  suggested?: boolean;
}) {
  const rows = compareRows(field, base, draft);
  const labels = recovering
    ? { label: "Your draft", nextLabel: "Earlier version" }
    : { label: "Published", nextLabel: suggested ? "Suggested change" : "Your draft" };
  return (
    <div className="space-y-3">
      {rows.map((entry, i) => (
        <div key={i} className="min-w-0">
          {entry.title && (
            <p className="border-t border-line pt-3 text-xs font-semibold [overflow-wrap:anywhere]">
              {entry.title}
            </p>
          )}
          <Difference {...entry} {...labels} />
        </div>
      ))}
    </div>
  );
}
