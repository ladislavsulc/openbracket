"use client";

import { ExternalLink, Link2Off } from "lucide-react";
import { PlayerPicker } from "@/components/aoe2/player-picker";
import type { Competitor } from "@/lib/aoe2/catalog";
import { rankedId } from "@/lib/aoe2/identity";
import { asEntrant } from "@/lib/studio/draft";
import { profileId } from "@/lib/studio/roster";
import type { Participant } from "@/lib/types";

type Identity = Pick<Participant, "name" | "country" | "profileUrl" | "eventOnly">;

export function EntrantLink({
  entry,
  players,
  exclude,
  update,
}: {
  entry: Identity;
  players: Competitor[];
  exclude: ReadonlySet<number>;
  update: (next: Identity) => void;
}) {
  const account = rankedId(entry.profileUrl);
  const archive = profileId(entry);
  return (
    <section className="space-y-2 rounded-lg border border-line bg-elevated p-3" aria-label="Profile link">
      {archive || account ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <a className="st-link min-h-9" target="_blank" rel="noreferrer" href={entry.profileUrl}>
            {account ? "DE #" + account : "Tournament profile #" + archive}
            <ExternalLink size={13} aria-hidden />
          </a>
          <button
            type="button"
            className="st-link min-h-9"
            onClick={() =>
              update({
                name: entry.name,
                country: entry.country,
                profileUrl: undefined,
                eventOnly: true,
              })
            }
          >
            <Link2Off size={14} aria-hidden />
            {account ? "Unlink account" : "Unlink profile"}
          </button>
        </div>
      ) : (
        <>
          <p className="st-label">Tournament profile</p>
          {!!players.length && (
            <PlayerPicker
              label="Link a tournament player"
              players={players}
              exclude={exclude}
              placeholder="Search a name or alias"
              clearAfterSelect
              onSelect={(p) => {
                const linked = asEntrant(p);
                update({
                  name: linked.name,
                  country: linked.country,
                  profileUrl: linked.profileUrl,
                  eventOnly: undefined,
                });
              }}
            />
          )}
          {entry.eventOnly ? (
            <p className="st-hint">
              Only the event shows this name. Choose a player above to use their handle, flag and profile.
            </p>
          ) : (
            <div className="st-hint">
              This entry can match a player by name.{" "}
              <button
                type="button"
                className="st-link"
                onClick={() =>
                  update({
                    name: entry.name,
                    country: entry.country,
                    profileUrl: undefined,
                    eventOnly: true,
                  })
                }
              >
                Keep separate
              </button>
            </div>
          )}
        </>
      )}
      {account && <p className="st-hint">Renaming this entry keeps the ranked account linked.</p>}
      {archive && (
        <p className="st-hint">
          Check this identity before saving. Changing the handle to a different name will unlink this profile.
        </p>
      )}
    </section>
  );
}
