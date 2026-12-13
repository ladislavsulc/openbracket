"use client";

import { CalendarDays, Check, ChevronRight, Circle, CircleCheck, Trophy, Users } from "lucide-react";
import { EventBanner, when } from "@/components/tournament/event-banner";
import dynamic from "next/dynamic";
import { isTeam, versus } from "@/lib/lineups";
import { GAMES } from "@/lib/games";
import { calculateTier } from "@/lib/rules/tier-calculator";
import { fieldStep, type Problem } from "@/lib/studio/draft";
import type { Field } from "@/lib/studio/changes";
import type { TournamentInput } from "@/lib/types";
import { safeMediaUrl, sanitizeLogoSvg } from "@/lib/svg";
import { Modal, title, usd } from "./fields";
import type { Jump } from "./review";

const TournamentDetailTabs = dynamic(
  () => import("@/components/tournament/tournament-detail-tabs").then((m) => m.TournamentDetailTabs),
  {
    loading: () => (
      <p role="status" className="st-hint">
        Loading preview…
      </p>
    ),
  },
);

const cards: [Field, string, Field[]][] = [
  ["name", "Name & address", ["name", "slug"]],
  ["organizers", "Organizer", ["organizers", "organizerSlug"]],
  ["startDate", "Dates", ["startDate", "endDate"]],
  ["summary", "Summary", ["summary"]],
  [
    "format",
    "Format & prizes",
    ["format", "teamSize", "participantCount", "prizePoolUsd", "qualificationModel", "prizeDistribution"],
  ],
  ["participants", "Participants", ["participants"]],
  ["bracket", "Bracket", ["bracket"]],
];

export function SidePreview({
  draft,
  errors,
  jump,
}: {
  draft: TournamentInput;
  errors: Problem[];
  jump: Jump;
}) {
  const evaluation = calculateTier(draft);
  const completed = cards.filter(
    ([field, , keys]) =>
      !errors.some((e) => keys.includes(e.field)) &&
      (field !== "name" || !!draft.slug) &&
      (field !== "participants" || draft.participants.length > 0) &&
      (field !== "bracket" || draft.bracket.length > 0),
  );
  const game = GAMES[draft.game];
  const image = safeMediaUrl(draft.logoUrl);
  const svg = sanitizeLogoSvg(draft.logoSvg);
  return (
    <aside className="st-preview" aria-label="Tournament preview and checklist">
      <h2>Page preview</h2>
      <div className="st-mini">
        <div
          className="st-cover"
          style={
            draft.game === "aoe2"
              ? undefined
              : { backgroundImage: "linear-gradient(120deg," + game.accentSoft + ",#293243)" }
          }
        >
          {svg || image ? (
            <img
              className="size-14 rounded-lg border border-white/15 bg-ground/70 object-contain p-1.5"
              alt=""
              referrerPolicy="no-referrer"
              src={image || "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg!)}
            />
          ) : (
            draft.game !== "aoe2" && <span className="font-display text-xl font-bold">{game.name}</span>
          )}
        </div>
        <div className="st-mini-info">
          <span className="st-state" data-state={draft.status}>
            {title(draft.status)}
          </span>
          <h3>{draft.name || "Untitled tournament"}</h3>
          <p>
            <CalendarDays size={16} aria-hidden />
            {when(draft.startDate, draft.endDate)}
          </p>
          <p>
            <Users size={16} aria-hidden />
            {draft.participantCount || 0} {isTeam(draft) ? "teams · " + versus(draft.teamSize!) : "entrants"}
          </p>
          <p>
            <Trophy size={16} aria-hidden />
            {usd(draft.prizePoolUsd)} prize pool
          </p>
        </div>
      </div>
      <div className="st-checklist">
        <div className="flex items-center justify-between gap-2">
          <h2>Page checklist</h2>
          <span className="text-sm text-pewter">
            {completed.length} of {cards.length}
          </span>
        </div>
        <progress aria-label="Page completeness" value={completed.length} max={cards.length} />
        {cards.map((card) => {
          const [field, label] = card;
          const done = completed.includes(card);
          return (
            <button key={field} onClick={() => jump(fieldStep(field), field)}>
              {done ? (
                <CircleCheck size={17} className="text-emerald" aria-label="Complete" />
              ) : (
                <Circle size={16} className="text-pewter" aria-label="Incomplete" />
              )}
              <span>{label}</span>
              {["participants", "bracket"].includes(field) && !done && (
                <span className="ml-auto text-xs text-pewter">Optional</span>
              )}
              <ChevronRight className="st-check-arrow" size={14} aria-hidden />
            </button>
          );
        })}
      </div>
      <details className="st-tier">
        <summary>
          Tier estimate{" "}
          <span>
            {evaluation.tier}
            {evaluation.tier !== "Community" && "-tier"} · {evaluation.totalScore}/100
          </span>
        </summary>
        {evaluation.criteria.map((c) => (
          <div key={c.id} className="mt-3 flex justify-between gap-2 text-xs text-pewter">
            <span>{c.label}</span>
            <strong>
              {c.score}/{c.maxScore}
            </strong>
          </div>
        ))}
        <a href="/rules" target="_blank" rel="noreferrer" className="st-link mt-3">
          How tiers work
        </a>
      </details>
    </aside>
  );
}

export function Preview({
  draft,
  onClose,
  backLabel = "Back to editor",
}: {
  draft: TournamentInput;
  onClose: () => void;
  backLabel?: string;
}) {
  const tier = calculateTier(draft);
  const tournament = {
    ...draft,
    id: "preview",
    computedTier: tier.tier,
    tierScore: tier.totalScore,
    updatedAt: "",
    createdAt: "",
  };
  return (
    <Modal title="Page preview" wide onClose={onClose}>
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <EventBanner tournament={tournament} preview />
      </div>
      <TournamentDetailTabs tournament={tournament} revisions={[]} preview />
      <button className="st-button self-end" onClick={onClose}>
        <Check size={16} aria-hidden />
        {backLabel}
      </button>
    </Modal>
  );
}
