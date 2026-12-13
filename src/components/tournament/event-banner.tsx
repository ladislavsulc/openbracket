import { RegistrationBanner } from "./registration";
import { ScoreCover } from "@/components/aoe2/follow-controls";
import { BadgeCheck, CalendarDays, ChevronDown, GitFork, MapPin, Trophy, Users } from "lucide-react";
import { range, day } from "@/lib/aoe2/calendar";
import { isTeam, versus } from "@/lib/lineups";
import { GAMES } from "@/lib/games";
import { QUALIFICATION_MODEL_LABEL, TOURNAMENT_FORMAT_LABEL } from "@/lib/rules/tier-calculator";
import { safeMediaUrl, sanitizeLogoSvg } from "@/lib/svg";
import { TierBadge } from "@/components/ui/tier-badge";
import { TournamentCrest } from "@/components/ui/tournament-crest";
import type { TournamentRecord } from "@/lib/types";

export function when(start: string, end: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(start) || !Number.isFinite(Date.parse(start))) return "Dates to be announced";
  if (!/^\d{4}-\d\d-\d\d$/.test(end) || !Number.isFinite(Date.parse(end))) return day(start);
  return range(start, end);
}

const styles = {
  live: "text-red-300 bg-red-500/15 border-red-500/40",
  completed: "text-emerald bg-emerald/10 border-emerald/40",
  upcoming: "text-amber bg-amber/10 border-amber/40",
  cancelled: "text-pewter border-line",
};
const money = (n: number) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export function EventBanner({
  tournament: t,
  preview = false,
}: {
  tournament: TournamentRecord;
  preview?: boolean;
}) {
  const logo = safeMediaUrl(t.logoUrl);
  const svg = sanitizeLogoSvg(t.logoSvg);
  const game = GAMES[t.game];
  const Name = preview ? "h2" : "h1";
  const details = [
    [CalendarDays, "Dates", when(t.startDate, t.endDate)],
    [Trophy, "Prize pool", money(t.prizePoolUsd) + " USD"],
    [
      Users,
      "Field",
      t.participantCount +
        (isTeam(t) ? " teams · " + versus(t.teamSize!) : " entrants") +
        (t.topRankedCount ? " · " + t.topRankedCount + " top ranked" : ""),
    ],
    [GitFork, "Format", TOURNAMENT_FORMAT_LABEL[t.format]],
    [
      MapPin,
      "Location",
      (t.location || "To be announced") + (t.isLan && !/LAN/i.test(t.location) ? " · LAN" : ""),
    ],
  ] as const;
  const goal = t.crowdfundingGoalUsd;
  const summary = t.summary && (
    <p className="mt-5 max-w-3xl text-sm leading-6 break-words whitespace-pre-line text-chalk/90 sm:text-[15px]">
      {t.summary}
    </p>
  );
  return (
    <div className="relative overflow-hidden rounded-t-xl">
      <div
        className="absolute inset-0 h-64 bg-cover bg-[center_49%]"
        aria-hidden
        style={{
          backgroundImage:
            t.game === "aoe2"
              ? 'linear-gradient(90deg,rgba(11,14,19,.97),rgba(11,14,19,.78) 45%,rgba(11,14,19,.09)),linear-gradient(0deg,#121720 0%,transparent 65%),url("/images/aoe2/valley.webp")'
              : "linear-gradient(145deg," + game.accentSoft + ",transparent 75%)",
        }}
      />
      <div className="relative px-4 py-5 sm:px-7 sm:py-7">
        <div className="flex items-start gap-4 sm:gap-6">
          {logo || svg ? (
            <div className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-ground/70 p-1.5 sm:size-20">
              {logo ? (
                <img alt="" src={logo} className="size-full object-contain" referrerPolicy="no-referrer" />
              ) : (
                <div
                  className="size-full [&>svg]:size-full"
                  aria-hidden
                  dangerouslySetInnerHTML={{ __html: svg! }}
                />
              )}
            </div>
          ) : (
            <div className="hidden sm:block">
              <TournamentCrest
                name={t.name || "New tournament"}
                shortName={t.shortName}
                slug={t.slug}
                game={t.game}
                size="lg"
                accentColor={t.accentColor}
              />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={"rounded-md border px-2 py-0.5 text-xs font-medium capitalize " + styles[t.status]}
              >
                {t.status === "live" ? "In progress" : t.status}
              </span>
              <TierBadge tier={t.computedTier} compact />
              <span className="text-xs text-chalk/90">
                {game.name}
                {t.gameVersion && " · " + t.gameVersion}
              </span>
            </div>
            <Name className="mt-2 max-w-[46rem] font-display text-[clamp(1.7rem,3.8vw,2.8rem)] leading-[1.1] font-bold tracking-[-.045em] break-words text-white">
              {t.name || "Untitled tournament"}
            </Name>
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-chalk/90">
              {t.verifiedOrganizer && (
                <BadgeCheck size={17} className="text-emerald" aria-label="Verified organizer" />
              )}
              <span className="break-all">{t.organizers.join(" · ") || "Organizer to be announced"}</span>
              {!preview && (
                <span className="text-xs text-pewter"> · Updated {day(t.updatedAt.slice(0, 10))}</span>
              )}
            </p>
          </div>
        </div>
        {!preview && t.game === "aoe2" && t.summary && (t.status === "completed" || t.status === "live") ? (
          <ScoreCover label="tournament summary">{summary}</ScoreCover>
        ) : (
          summary
        )}
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/15 pt-5 md:grid-cols-3 xl:grid-cols-5">
          {details.map(([Icon, key, value]) => (
            <div key={key} className="min-w-0">
              <dt className="flex items-center gap-2 text-xs text-pewter">
                <Icon size={15} aria-hidden />
                {key}
              </dt>
              <dd className="mt-1 text-[14px] font-semibold break-words text-chalk">{value}</dd>
            </div>
          ))}
        </dl>
        {!preview && t.matchRules && (
          <a
            className="mt-4 inline-flex min-h-10 items-center text-sm font-medium text-amber hover:underline"
            href="#maps-rules"
          >
            Player guide & lobby settings →
          </a>
        )}
        <RegistrationBanner tournament={t} preview={preview} />
        <details className="group mt-5 border-t border-white/10 pt-3">
          <summary className="flex list-none items-center gap-2 text-[13px] font-medium text-pewter hover:text-white [&::-webkit-details-marker]:hidden">
            <ChevronDown size={15} className="group-open:rotate-180" aria-hidden />
            Qualification, crew & prize breakdown
          </summary>
          <div className="mt-4 grid gap-5 text-sm sm:grid-cols-2">
            <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-2 break-words">
              <dt className="text-pewter">Qualification</dt>
              <dd>{QUALIFICATION_MODEL_LABEL[t.qualificationModel]}</dd>
              <dt className="text-pewter">Casters</dt>
              <dd>{t.casters.join(", ") || "To be announced"}</dd>
              <dt className="text-pewter">Admins</dt>
              <dd>{t.admins.join(", ") || "To be announced"}</dd>
              <dt className="text-pewter">Organizer</dt>
              <dd>{t.verifiedOrganizer ? "Verified" : "Community organizer"}</dd>
            </dl>
            <div>
              {t.crowdfundingEnabled && (
                <div className="mb-3">
                  Community funded{goal ? " · " + money(t.prizePoolUsd) + " of " + money(goal) + " goal" : ""}
                  {goal && goal > 0 ? (
                    <progress
                      className="block h-2 w-full accent-amber"
                      aria-label="Crowdfunding progress"
                      value={Math.min(goal, t.prizePoolUsd)}
                      max={goal}
                    />
                  ) : null}
                </div>
              )}
              {t.prizeDistribution.length ? (
                <table className="w-full text-right tabular-nums">
                  <thead className="text-xs text-pewter">
                    <tr>
                      <th className="text-left">Place</th>
                      <th>Entrants</th>
                      <th>USD each</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.prizeDistribution.map((r, i) => (
                      <tr key={i} className="border-b border-line">
                        <td className="py-2 text-left">{r.placement}</td>
                        <td>{r.players}</td>
                        <td>{money(r.amountUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-pewter">Prize distribution to be announced.</p>
              )}
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
