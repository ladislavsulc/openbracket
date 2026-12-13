import { identifyAppearance, lineupById } from "@/lib/aoe2/lineup-names";
import type { ProfileReview } from "@/lib/profile-contribution";
import { profileDiff } from "@/lib/profile-contribution";

export function ProfileChanges({ review }: { review: ProfileReview }) {
  const changes = profileDiff(review);
  return (
    <div className="mt-4 text-sm leading-6 [overflow-wrap:anywhere]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          {changes.length ? changes.length + (changes.length === 1 ? " change" : " changes") : "No changes yet"}
        </p>
        <span className="font-mono text-xs text-pewter">/players/{review.next.slug}</span>
      </div>
      {changes.map(([field, before, after]) => (
        <div key={field} className="border-t border-line py-3">
          <p className="mb-1 text-[13px] font-medium text-pewter">{field}</p>
          {before && (
            <div className="flex items-start gap-2 rounded-sm bg-red-400/5 px-2.5 py-1 text-red-200">
              <span aria-hidden>−</span>
              <span className="sr-only">Previous value</span>
              <span className="min-w-0 whitespace-pre-line">{before}</span>
            </div>
          )}
          {after && (
            <div className="flex items-start gap-2 rounded-sm bg-emerald/5 px-2.5 py-1 text-emerald">
              <span aria-hidden>+</span>
              <span className="sr-only">Proposed value</span>
              <span className="min-w-0 whitespace-pre-line">{after}</span>
            </div>
          )}
          {field === "Event lineups" &&
            [
              ...new Set([...(review.previous?.links.lineupIds ?? []), ...(review.next.links.lineupIds ?? [])]),
            ].map((id) => {
              const item = lineupById.get(id);
              return (
                item && (
                  <a
                    key={id}
                    href={item.source}
                    rel="noreferrer"
                    target="_blank"
                    className="mt-1 block min-h-8 py-1 text-amber underline underline-offset-4"
                  >
                    Verify {identifyAppearance(id)} ↗
                  </a>
                )
              );
            })}
        </div>
      ))}
    </div>
  );
}
