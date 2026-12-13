"use client";

import { accountConflict, accountsByElo, accountsByProfile } from "@/lib/aoe2/accounts";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  FileSearch,
  Pencil,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { getCountryName, COUNTRY_NAMES, resolveCountryCode } from "@/lib/countries";
import { loadCatalog, type Catalog } from "@/lib/aoe2/client";
import { aliasesOf, archiveProfile, reviewedEloId } from "@/lib/aoe2/identity";
import { EO, HUB, searchText } from "@/lib/aoe2/calendar";
import { profileLink } from "@/lib/aoe2/ladder";
import { useLocalIndex } from "@/components/aoe2/local-links";
import { PageHead, PlayerFace } from "@/components/aoe2/elements";
import { CountryFlag } from "@/components/ui/country-flag";
import {
  nameAddress,
  profileBuilder,
  profileChanges,
  profileDiff,
  proposalSchema,
  proposedProfile,
  type ProfileProposal,
  type ProfileReceipt,
} from "@/lib/profile-contribution";
import {
  contribution,
  profileBase,
  profileTarget,
  restoreFields,
  type ProfileBase,
  type ProfileFields,
} from "@/lib/studio/profile-draft";
import { ProfileLineups } from "./profile-lineups";
import { ProfileChanges } from "./profile-changes";
import { keepReceipt, ReceiptCard, tracker } from "./contributions";

const names = {
  slug: "Player address",
  name: "Player handle",
  country: "Country",
  team: "Team",
  rankedId: "DE profile ID",
  website: "Website",
  bio: "Biography",
  highlights: "Highlights",
  lineups: "Event lineups",
  evidence: "Evidence link",
};
const sourceGuide =
  "Link a public roster, organizer post or player page that supports your changes. This link appears on the approved profile.";

export function PlayerBuilder() {
  const [base, setBase] = useState<ProfileBase>();
  const [catalog, setCatalog] = useState<Catalog>();
  const [issue, setIssue] = useState("");
  useEffect(() => {
    let cancelled = false;
    async function init() {
      const target = profileTarget(location.search);
      const data = await loadCatalog();
      const archived = data.players.find((p) => p.id === target.elo);
      let record = null;
      if (target.slug) {
        const response = await fetch(profileChanges + "?slug=" + target.slug, {
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.message || "Couldn’t load the current profile.");
        record = result.profile;
      }
      if (!cancelled) {
        setBase(profileBase(target, record, archived));
        setCatalog(data);
      }
    }
    void init().catch((e) => {
      if (!cancelled) setIssue(e instanceof Error ? e.message : "Couldn’t load this profile.");
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <>
      <PageHead
        back={[HUB + "/players", "Players & rankings"]}
        title={base?.locked ? "Edit player profile" : "Add a player"}
        actions={
          <a className="control" href={tracker}>
            <FileSearch size={16} /> My contributions
          </a>
        }
      >
        Write a short AoE2 profile using public sources. An editor checks every suggestion.
      </PageHead>
      {issue ? (
        <section role="alert" className="space-y-4 rounded-lg border border-line p-6 text-sm">
          <p>{issue}</p>
          <button className="control mr-3" onClick={() => location.reload()}>
            Retry
          </button>
          <a className="more-link" href={profileBuilder}>
            Start fresh
          </a>
        </section>
      ) : base && catalog ? (
        <Editor base={base} catalog={catalog} />
      ) : (
        <p role="status" className="text-sm text-pewter">
          Checking existing profiles…
        </p>
      )}
    </>
  );
}

function Editor({ base, catalog }: { base: ProfileBase; catalog: Catalog }) {
  const [restored] = useState(() => {
    try {
      return restoreFields(localStorage.getItem(base.key), base);
    } catch {
      return;
    }
  });
  const [entry, setEntry] = useState<ProfileFields>(restored?.entry ?? base.original);
  const [conflicts, setConflicts] = useState(restored?.conflicts ?? []);
  const [custom, setCustom] = useState(entry.slug !== nameAddress(entry.name));
  const [saved, setSaved] = useState(restored ? "Draft restored" : "Private draft");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<ProfileProposal>();
  const [receipt, setReceipt] = useState<ProfileReceipt>();
  const [reset, setReset] = useState(false);
  const message = useRef<HTMLParagraphElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { data: local, error: offline } = useLocalIndex();
  const link = base.archived;
  const verified = link && accountsByElo.get(link.id);
  const relatedAccount = accountsByProfile.get(Number(entry.rankedId));
  const mismatch = accountConflict(link?.id, Number(entry.rankedId));
  const query = searchText(entry.name);
  const duplicate =
    !base.locked && (reviewedEloId(entry.slug) || local?.profiles?.some((p) => p.slug === entry.slug));
  const earlier =
    !base.locked && local?.profiles?.find((p) => p.rankedId && p.rankedId === Number(entry.rankedId));
  const matches =
    !base.locked && query.length
      ? catalog.players
          .filter((p) => [p.name, ...aliasesOf(p)].some((name) => searchText(name).includes(query)))
          .sort((a, b) => Number(searchText(b.name) === query) - Number(searchText(a.name) === query))
          .slice(0, 4)
      : [];
  const related =
    !base.locked && query
      ? local?.profiles?.filter((p) => !p.archiveId && searchText(p.name).includes(query)).slice(0, 3)
      : [];
  const locationName = getCountryName(resolveCountryCode(entry.country));
  const details = contribution(base, entry);
  const country = resolveCountryCode(entry.country);
  const reviewData = review && { previous: base.record, next: proposedProfile(review, base.record) };

  function update(field: keyof ProfileFields, value: string) {
    const next = { ...entry, [field]: value };
    if (field === "slug") setCustom(!!value);
    if (field === "name" && !base.locked && !custom) next.slug = nameAddress(value);
    setEntry(next);
    setError("");
    setReset(false);
    try {
      localStorage.setItem(base.key, JSON.stringify({ original: base.original, entry: next }));
      setSaved("Saved on this device");
    } catch {
      setSaved("Device storage unavailable");
    }
  }

  function showError(text: string) {
    setError(text);
    requestAnimationFrame(() => message.current?.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!review) {
      if (mismatch) return showError("Check the existing DE account link or send a sourced correction first.");
      if (duplicate)
        return showError(
          "That player address is taken. Edit the existing profile or choose a distinct address.",
        );
      if (
        details.lineupIds?.some((id) =>
          local?.profiles?.some((p) => p.slug !== entry.slug && p.lineupIds?.includes(id)),
        )
      )
        return showError(
          "That event appearance is already linked. Check the existing player in Event lineups.",
        );
      if (earlier)
        return showError("This DE account already has an approved profile. Open it above to suggest changes.");
      if (conflicts.length) return showError("Review the conflicting fields first.");
      if (entry.rankedId && !Number.isInteger(details.rankedId))
        return showError("Use the numeric DE profile ID.");
      const parsed = proposalSchema.safeParse(details);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field =
          issue.path[0] === "achievements"
            ? "highlights"
            : issue.path[0] === "lineupIds"
              ? "lineups"
              : (issue.path[0] as keyof ProfileFields);
        return showError((names[field] || "Profile") + " — " + issue.message);
      }
      if (!profileDiff({ previous: base.record, next: proposedProfile(parsed.data, base.record) }).length)
        return showError("Change at least one field before sending this profile.");
      setReview(parsed.data);
      setError("");
      requestAnimationFrame(() => heading.current?.focus());
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(profileChanges, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(review),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.message || "Couldn’t send this proposal. Try again.");
      keepReceipt(result.id, review.name);
      try {
        const current = restoreFields(localStorage.getItem(base.key), base);
        if (JSON.stringify(current?.entry) === JSON.stringify(entry)) localStorage.removeItem(base.key);
      } catch {
        /* A retry with the same details returns the same receipt. */
      }
      setReceipt(result);
      window.scrollTo(0, 0);
    } catch (e) {
      showError(e instanceof Error ? e.message : "Couldn’t send the proposal. Your text is still here.");
    } finally {
      setBusy(false);
    }
  }

  if (receipt)
    return (
      <div className="max-w-2xl">
        <ReceiptCard receipt={receipt} title="Player profile submitted" />
        <div className="mt-5 flex flex-wrap gap-4">
          <a className="more-link" href={profileBuilder}>
            Add another player
          </a>
          <a className="quiet-link" href={link ? archiveProfile(link.id) : HUB + "/players"}>
            Return to {link?.name || "players"}
          </a>
        </div>
      </div>
    );

  function input(
    field: keyof ProfileFields,
    options: {
      placeholder?: string;
      hint?: string;
      rows?: number;
      required?: boolean;
      type?: string;
      list?: string;
    } = {},
  ) {
    const id = "profile-" + field;
    const props = {
      name: field,
      id,
      value: entry[field],
      required: options.required,
      "aria-describedby": options.hint ? id + "-hint" : undefined,
      placeholder: options.placeholder,
      maxLength:
        field === "bio"
          ? 1000
          : field === "highlights"
            ? 15100
            : field === "slug"
              ? 64
              : options.type === "url"
                ? 1200
                : field === "rankedId"
                  ? 10
                  : 80,
      className: "control w-full resize-y",
      onChange: (e: { target: { value: string } }) => update(field, e.target.value),
    };
    return (
      <div className="grid min-w-0 content-start gap-1.5">
        <label htmlFor={id} className="font-medium">
          {names[field]}
          {options.required && (
            <span className="text-amber" aria-hidden>
              {" "}
              *
            </span>
          )}
        </label>
        {options.rows ? (
          <textarea {...props} rows={options.rows} />
        ) : (
          <input
            {...props}
            type={options.type ?? "text"}
            inputMode={field === "rankedId" ? "numeric" : undefined}
            list={options.list}
          />
        )}
        {options.hint && (
          <span id={id + "-hint"} className="text-[13px] leading-5 text-pewter">
            {options.hint}
          </span>
        )}
      </div>
    );
  }

  const edit = profileBuilder + "?slug=";
  return (
    <form className="split text-sm" onSubmit={submit} autoComplete="off">
      <section>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="profile-editor" className="section-title outline-none" tabIndex={-1} ref={heading}>
            {review ? "Review your changes" : "Player details"}
          </h2>
          <a className="more-link lg:hidden!" href="#profile-preview">
            Preview ↓
          </a>
          <span className="flex items-center gap-1.5 text-[13px] text-pewter">
            <Check size={14} className="text-emerald" />
            {saved}
          </span>
        </header>
        {reviewData ? (
          <div className="rounded-xl border border-line bg-surface p-4 sm:p-6">
            <p className="leading-6 text-pewter">
              Check the player, account and public source. Removed details appear with a minus sign. An editor
              can publish exactly these changes.
            </p>
            <ProfileChanges review={reviewData} />
          </div>
        ) : (
          <div className="space-y-6">
            {conflicts.length > 0 && (
              <div role="alert" className="rounded-lg border border-amber/40 bg-amber/5 p-4">
                <h3 className="small-title mb-2">The profile changed since your last edit</h3>
                {conflicts.map((field) => (
                  <div key={field} className="border-t border-line py-3">
                    <p className="font-semibold">{names[field]}</p>
                    <p className="my-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      Now published · {base.original[field] || "Empty"}
                    </p>
                    <p className="my-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      Your draft · {entry[field] || "Empty"}
                    </p>
                    <button
                      type="button"
                      className="control mr-2"
                      onClick={() => setConflicts(conflicts.filter((f) => f !== field))}
                    >
                      Keep my draft
                    </button>
                    <button
                      type="button"
                      className="control"
                      onClick={() => {
                        update(field, base.original[field]);
                        setConflicts(conflicts.filter((f) => f !== field));
                      }}
                    >
                      Use published
                    </button>
                  </div>
                ))}
              </div>
            )}
            <fieldset
              className="grid min-w-0 gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5"
              disabled={!!conflicts.length}
            >
              <div className="flex items-center gap-2 font-semibold">
                <UserRound size={17} className="text-amber" aria-hidden />
                Identity
              </div>
              {link && (
                <a className="more-link" target="_blank" rel="noreferrer" href={archiveProfile(link.id)}>
                  {link.name} · Tournament Elo #{link.id} <ArrowUpRight size={14} />
                </a>
              )}
              {mismatch && (
                <div className="rounded-lg border border-amber/40 p-3 text-sm leading-6" role="status">
                  <p>This ID conflicts with a reviewed tournament account.</p>
                  {relatedAccount && relatedAccount.id !== link?.id && (
                    <a className="more-link mr-4" href={profileBuilder + "?elo=" + relatedAccount.id}>
                      Edit the linked player →
                    </a>
                  )}
                  <a
                    className="more-link"
                    href={HUB + "/coverage" + (relatedAccount ? "?player=" + relatedAccount.id : "")}
                  >
                    Report a mismatch →
                  </a>
                </div>
              )}
              {input("name", {
                required: true,
                placeholder: "Public handle",
                hint: base.locked ? undefined : "Start with a handle or alias to check for existing profiles.",
              })}
              {(!!matches.length || !!related?.length || earlier || duplicate) && (
                <div className="rounded-lg border border-line bg-ground/60 p-3">
                  <p className="mb-2 text-[13px] text-pewter">
                    Already here? Open the matching player to suggest an edit.
                  </p>
                  {earlier && (
                    <a className="more-link my-1" href={edit + earlier.slug}>
                      {earlier.name} · Linked DE account →
                    </a>
                  )}
                  {duplicate && (
                    <a className="more-link my-1" href={edit + entry.slug}>
                      Edit /players/{entry.slug} →
                    </a>
                  )}
                  {matches.map((p) => (
                    <a
                      key={p.id}
                      className="row-link flex items-center gap-2.5 py-2"
                      href={profileBuilder + "?elo=" + p.id}
                    >
                      <PlayerFace player={p} size={28} />
                      <span className="row-title">{p.name}</span>
                      <span className="ml-auto text-xs text-pewter">Elo ID {p.id}</span>
                      <Pencil size={14} aria-hidden />
                    </a>
                  ))}
                  {related?.map((p) => (
                    <a
                      key={p.slug}
                      href={edit + p.slug}
                      className="row-link flex items-center justify-between gap-2 py-2"
                    >
                      <span className="row-title">{p.name}</span>
                      <span className="text-xs text-pewter">Community profile →</span>
                    </a>
                  ))}
                </div>
              )}
              {offline && (
                <p className="text-pewter">
                  Local profiles are temporarily unavailable. The server will check the address before accepting
                  a new page.
                </p>
              )}
              {!base.locked &&
                input("slug", {
                  required: true,
                  placeholder: "player-handle",
                  hint: "Use a short, unique address. Only lowercase letters, digits and hyphens.",
                })}
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                {input("country", { list: "profile-countries", placeholder: "Country or code" })}
                {input("team", { placeholder: "Current team" })}
              </div>
              <datalist id="profile-countries">
                {Object.entries(COUNTRY_NAMES).map(([code, country]) => (
                  <option value={country} key={code}>
                    {code}
                  </option>
                ))}
              </datalist>
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                {input("rankedId", {
                  placeholder: verified ? "Linked separately" : "Numeric DE ID",
                  hint: verified
                    ? "The tournament profile already lists DE #" +
                      verified.profile +
                      ". You can leave this field empty."
                    : "Only add an account if the source confirms who plays on it.",
                })}
                {input("website", {
                  type: "url",
                  placeholder: "https://…",
                  hint: "Player’s public site or social profile.",
                })}
              </div>
            </fieldset>
            <ProfileLineups
              entry={entry}
              aliases={link ? [link.name, ...aliasesOf(link)] : []}
              profiles={local?.profiles}
              disabled={!!conflicts.length}
              change={(value) => update("lineups", value)}
            />
            <fieldset
              className="grid min-w-0 gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5"
              disabled={!!conflicts.length}
            >
              {input("bio", {
                required: true,
                rows: 4,
                placeholder: "What is this player known for?",
                hint: "Write in your own words. Leave out contact details and private information.",
              })}
              {input("highlights", {
                rows: 3,
                placeholder: "2026 · Reached the quarterfinals of …",
                hint: "One result or milestone per line, up to 300 characters each.",
              })}
              {input("evidence", { required: true, type: "url", placeholder: "https://…", hint: sourceGuide })}
            </fieldset>
          </div>
        )}
        {error && (
          <p className="mt-4 text-sm leading-6 text-red-300" role="alert" tabIndex={-1} ref={message}>
            {error}{" "}
            {error.includes("changed") && (
              <button type="button" className="underline" onClick={() => location.reload()}>
                Load latest profile
              </button>
            )}
          </p>
        )}
        <div className="sticky bottom-0 z-10 mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-ground py-3 lg:static">
          {review ? (
            <button
              className="control"
              type="button"
              disabled={busy}
              onClick={() => {
                setReview(undefined);
                setError("");
                heading.current?.focus();
              }}
            >
              <ChevronLeft size={16} /> Back to edit
            </button>
          ) : (
            <button
              type="button"
              className="quiet-link min-h-10"
              onClick={() => {
                if (!reset) {
                  setReset(true);
                  return;
                }
                try {
                  localStorage.removeItem(base.key);
                } catch {
                  /* Reset the in-memory draft too. */
                }
                setEntry(base.original);
                setConflicts([]);
                setCustom(base.locked);
                setReset(false);
                setError("");
                setSaved("Private draft");
              }}
            >
              {reset ? "Confirm discard" : "Discard draft"}
            </button>
          )}
          <button type="submit" className="control primary" disabled={busy || !!conflicts.length}>
            {busy ? "Sending…" : review ? "Send for review" : "Review changes"} <ArrowRight size={16} />
          </button>
        </div>
      </section>
      <aside className="min-w-0">
        <div className="sticky top-24 space-y-5">
          <h2 className="section-title" id="profile-preview" tabIndex={-1}>
            Profile preview
          </h2>
          <article className="overflow-hidden rounded-xl border border-line bg-surface [overflow-wrap:anywhere]">
            <header className="flex items-center gap-3 border-b border-line bg-[linear-gradient(90deg,rgba(13,17,25,.96),rgba(13,17,25,.52)),url('/images/aoe2/valley.webp')] bg-cover bg-center p-5">
              <PlayerFace player={{ id: link?.id ?? 0, name: entry.name || "?" }} size={50} />
              <div className="min-w-0">
                <h3 className="font-display text-xl font-bold">{entry.name || "Player handle"}</h3>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
                  {locationName && country && <CountryFlag code={country} />}
                  {[locationName, entry.team].filter(Boolean).join(" · ") || "Age of Empires II"}
                </p>
              </div>
            </header>
            <div className="space-y-4 p-5 leading-6">
              <p tabIndex={0} className="max-h-48 overflow-auto whitespace-pre-line text-pewter">
                {entry.bio || "Your biography and tournament highlights will appear here."}
              </p>
              {details.achievements.length > 0 && (
                <ul
                  tabIndex={0}
                  aria-label="Profile highlights"
                  className="max-h-40 list-disc overflow-auto pl-4 marker:text-amber"
                >
                  {details.achievements.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              )}
              {entry.slug && <p className="font-mono text-xs text-pewter">/players/{entry.slug}</p>}
            </div>
          </article>
          <a className="more-link lg:hidden!" href="#profile-editor">
            ↑ Back to editor
          </a>
          <div className="space-y-2 text-sm leading-6 text-pewter">
            <h3 className="small-title flex items-center gap-2 text-chalk">
              <ShieldCheck size={17} className="text-amber" />
              Check your sources
            </h3>
            <p>
              Use a public handle. Keep tournament Elo and DE account IDs separate. Two people can play under
              the same name.
            </p>
            {link && (
              <a className="more-link mr-3" href={EO + link.path} target="_blank" rel="noreferrer">
                Tournament record <ArrowUpRight size={14} />
              </a>
            )}
            {details.rankedId ? (
              <a className="more-link" href={profileLink(details.rankedId)} target="_blank" rel="noreferrer">
                Check DE #{details.rankedId} <ArrowUpRight size={14} />
              </a>
            ) : (
              <a
                className="more-link"
                href={HUB + "/ladder?q=" + encodeURIComponent(entry.name)}
                target="_blank"
                rel="noreferrer"
              >
                Find a DE account <ArrowUpRight size={14} />
              </a>
            )}
          </div>
        </div>
      </aside>
    </form>
  );
}
