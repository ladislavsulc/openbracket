"use client";

import { ArchiveLineups } from "./appearance-links";
import { editPath } from "@/lib/studio/policy";
import { useState, useEffect } from "react";
import { ArrowRight, Pencil, Plus } from "lucide-react";
import type { PlayerRecord } from "@/lib/types";
import { byListing, listingMatches } from "@/lib/aoe2/listings";
import { day, searchText } from "@/lib/aoe2/calendar";
import type { LocalIndex } from "@/lib/aoe2/local";

let included: Promise<LocalIndex> | undefined;
export function useLocalIndex(enabled = true) {
  const [data, setData] = useState<LocalIndex>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    included ??= fetch("/api/v1/aoe2/local").then((res) => {
      if (!res.ok) throw Error("Tournament index unavailable.");
      return res.json() as Promise<LocalIndex>;
    });
    included
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        included = undefined;
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return { data, error };
}

export function ProfileLinks({ id, linked }: { id: number; linked?: number }) {
  const { data, error } = useLocalIndex();
  const events = data?.events.filter((t) => t.entrants.includes(id));
  const profile = data?.profiles?.find((p) => p.archiveId === id);
  const [detail, setDetail] = useState<PlayerRecord>();
  useEffect(() => {
    if (!profile?.reviewed) return;
    const controller = new AbortController();
    fetch("/api/v1/players/" + profile.slug, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((result) => {
        if (!controller.signal.aborted && result?.player) setDetail(result.player);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [profile]);
  if (error) return <p className="text-sm text-pewter">Organizer pages are temporarily unavailable.</p>;
  if (!events?.length && !profile) return null;
  return (
    <section>
      {profile && (
        <div className="mb-5 text-sm leading-6 [overflow-wrap:anywhere]">
          <h2 className="small-title mb-2">Player profile</h2>
          {detail && <p className="text-pewter whitespace-pre-line">{detail.bio}</p>}
          <div className="mt-2 flex flex-wrap gap-3">
            <a className="more-link" href={"/players/" + profile.slug}>
              OpenBracket profile <ArrowRight size={14} aria-hidden />
            </a>
            {profile.rankedId && profile.rankedId !== linked && (
              <a className="more-link" href={"/games/aoe2/ladder?mode=rm_1v1&profile=" + profile.rankedId}>
                DE #{profile.rankedId}
              </a>
            )}
          </div>
        </div>
      )}
      <ArchiveLineups ids={profile?.lineupIds} />
      {!!events?.length && <h2 className="small-title mb-2">Organizer pages</h2>}
      {events?.map((row) => (
        <a
          key={row.href}
          href={row.href}
          className="row-link flex items-center justify-between gap-3 py-3 text-sm"
        >
          <span>
            <span className="row-title">{row.name}</span>
            <span className="table-label mt-1 block">
              {day(row.start)} · {row.verified ? "Verified organizer" : "Community"}
            </span>
          </span>
          <ArrowRight size={15} className="shrink-0 text-amber" aria-hidden />
        </a>
      ))}
    </section>
  );
}

function CommunityLink({ href }: { href?: string }) {
  if (!href) return null;
  return (
    <a className="control" href={href}>
      Community page <ArrowRight size={16} aria-hidden />
    </a>
  );
}

export function EventActions({ id, name, start }: { id: number; name: string; start: string }) {
  const { data, error } = useLocalIndex();
  const event = data?.events.find((row) => row.eloId === id);
  const related = data?.events.find(
    (row) => row.sourceEventId === id && row.start === start && searchText(row.name) === searchText(name),
  );
  if (error) return <p className="text-sm text-pewter">Organizer pages are temporarily unavailable.</p>;
  if (!data) return null;
  return event?.slug ? (
    <div className="flex flex-wrap gap-2">
      <a className="control primary" href={event.href}>
        {event.verified ? "Organizer page" : "Community page"} <ArrowRight size={16} aria-hidden />
      </a>
      <a className="control" href={editPath(event.slug)}>
        <Pencil size={15} aria-hidden /> Edit
      </a>
    </div>
  ) : (
    <div className="flex flex-wrap gap-2">
      <CommunityLink href={related?.href} />
      <a className="control" href={"/studio?from=elo&id=" + id}>
        <Plus size={16} aria-hidden /> <span>Create event page</span>
      </a>
    </div>
  );
}

export function ListingActions({ slug }: { slug: string }) {
  const { data, error } = useLocalIndex();
  const item = byListing.get(slug);
  if (!item) return null;
  if (error) return <p className="text-sm text-pewter">Organizer pages are temporarily unavailable.</p>;
  if (!data)
    return (
      <p className="text-sm text-pewter" role="status">
        Checking for a bracket…
      </p>
    );
  const page = data.events.find((t) => listingMatches(item, t));
  const related = data.events.find(
    (t) => !t.verified && t.start === item.start && searchText(t.name) === searchText(item.name),
  );
  return page?.slug ? (
    <div className="space-y-3">
      <h2 className="small-title">Organizer page</h2>
      <a className="control primary" href={page.href}>
        View tournament <ArrowRight size={15} />
      </a>
      <a className="more-link ml-3" href={editPath(page.slug)}>
        <Pencil size={14} /> Edit in Studio
      </a>
    </div>
  ) : (
    <div className="space-y-3">
      <h2 className="small-title">Add a bracket</h2>
      <p className="text-sm leading-6 text-pewter">
        Start with the listed dates and source. Add the field, rules and scores in a private draft.
      </p>
      <CommunityLink href={related?.href} />
      <a className="control" href={"/studio?from=listing&id=" + slug}>
        <Plus size={16} aria-hidden /> Create in Studio
      </a>
    </div>
  );
}
