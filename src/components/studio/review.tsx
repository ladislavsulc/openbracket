"use client";

import { broadcastSchedule } from "@/lib/broadcast";
import { editPath } from "@/lib/studio/policy";
import { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  CircleAlert,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  LockKeyhole,
  Pencil,
} from "lucide-react";
import { isTeam, versus } from "@/lib/lineups";
import { GAMES } from "@/lib/games";
import { calculateTier, TOURNAMENT_FORMAT_LABEL } from "@/lib/rules/tier-calculator";
import { evaluateHomepageVisibility } from "@/lib/rules/homepage-visibility";
import { diff, type Field } from "@/lib/studio/changes";
import { fieldStep, inputOf, labelFor, type Problem, type Step } from "@/lib/studio/draft";
import { download, published, rememberKey, reserveKey, releaseKey, storedKey } from "@/lib/studio/storage";
import type { TournamentInput } from "@/lib/types";
import { when } from "@/components/tournament/event-banner";
import { Text, Heading, usd } from "./fields";
import type { Editor } from "./use-draft";
import { Difference, Summary } from "./compare-changes";
import { keepReceipt } from "./contributions";
import { suggestionsPath } from "@/lib/studio/suggestions";
import type { ProfileReceipt } from "@/lib/profile-contribution";
import { correctionSchema } from "@/lib/corrections";

export type Jump = (step: Step, field?: Field) => void;

export function Resolve({ editor }: { editor: Editor }) {
  const { conflict, page, session } = editor;
  const [choices, setChoices] = useState<Partial<Record<Field, "latest" | "mine">>>({});
  if (!conflict || !page || !session) return null;
  const keys = conflict.conflicts;
  return (
    <section className="st-warning st-stack" role="alert">
      <strong>Someone published a newer version.</strong>
      <p>
        {keys.length
          ? "Choose which version to use for each overlapping change."
          : "Your changes and the latest edits affect different fields. Merge them to continue."}
      </p>
      {keys.map((key) => (
        <fieldset key={key} className="min-w-0">
          <legend className="font-semibold">{labelFor(key)}</legend>
          <Difference before={page.tournament[key]} after={session.input[key]} label="Latest version" />
          <div className="mt-2 flex flex-wrap gap-4">
            {(["latest", "mine"] as const).map((choice) => (
              <label key={choice} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={"merge-" + key}
                  value={choice}
                  className="accent-amber"
                  checked={choices[key] === choice}
                  onChange={() => setChoices({ ...choices, [key]: choice })}
                />
                {choice === "latest" ? "Use latest" : "Keep mine"}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <button
        className="st-button self-start"
        disabled={keys.some((key) => !choices[key])}
        onClick={() => editor.reconcile(keys.filter((key) => choices[key] === "latest"))}
      >
        Merge into draft
      </button>
    </section>
  );
}

export function ProblemList({ problems, jump }: { problems: Problem[]; jump: Jump }) {
  return (
    <div className="st-warning" role="alert">
      <strong className="mb-2 flex items-center gap-2">
        <CircleAlert size={16} aria-hidden />
        Check before publishing
      </strong>
      {problems.map(({ step, field, text }, index) => (
        <button key={index} className="st-problem" onClick={() => jump(step, field)}>
          <span>{text}</span>
          <ChevronRight size={16} aria-hidden />
        </button>
      ))}
    </div>
  );
}

export type Published = {
  receipt?: ProfileReceipt;
  slug: string;
  key?: string;
  stored?: boolean;
  editing: boolean;
};
export function Review({
  editor,
  draft,
  jump,
  errors,
  suggestions,
  success,
  busy,
  onBusy,
}: {
  editor: Editor;
  draft: TournamentInput;
  jump: Jump;
  errors: Problem[];
  suggestions: Problem[];
  success: (info: Published) => void;
  busy: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const session = editor.session!;
  const base = session.original;
  const access = editor.page?.access;
  const patch = base ? diff(base, draft) : null;
  const fields = Object.keys(patch ?? {}) as Field[];
  const { actor = "", comment = "" } = session;
  const [staff, setStaff] = useState(false);
  const reviewer = access === "reviewer" || (access === "private" && staff);
  const [backup, setBackup] = useState<{ slug: string; key: string }>();
  const [key, setKey] = useState(() => (base && access === "private" ? storedKey(base.slug) : ""));
  const [error, setError] = useState("");
  const [duplicate, setDuplicate] = useState(false);
  const suggest = !!base && (session.suggest ?? (access !== "open" && !key));
  const evidence = session.evidence ?? "";
  const validSource = correctionSchema.shape.evidence.safeParse(evidence).success;
  const readyToSend = validSource && comment.trim().length >= 8;
  const tier = calculateTier(draft);
  const visibility = errors.some((p) => p.field === "startDate" || p.field === "endDate")
    ? null
    : evaluateHomepageVisibility({ ...draft, tier: tier.tier });
  const ready =
    !busy &&
    !errors.length &&
    (!base || !!fields.length) &&
    !editor.conflict &&
    editor.storage !== "other" &&
    (suggest ? readyToSend : !base || access === "open" || !!key.trim());
  const blocks = broadcastSchedule(draft).length;
  const sections: [Step, string, string][] = [
    [
      0,
      "Event",
      (draft.name || "Untitled tournament") + " · " + GAMES[draft.game].shortName + " · " + draft.status,
    ],
    [0, "Dates", when(draft.startDate, draft.endDate)],
    [0, "Hosts", draft.organizers.join(" · ") || "Missing organizer"],
    [1, "Format", TOURNAMENT_FORMAT_LABEL[draft.format] + " · " + usd(draft.prizePoolUsd) + " prize pool"],
    [
      2,
      "Field",
      draft.participants.length +
        " of " +
        draft.participantCount +
        (isTeam(draft) ? " teams · " + versus(draft.teamSize!) : " listed"),
    ],
    [
      3,
      "Schedule",
      blocks ? blocks + (blocks === 1 ? " broadcast slot" : " broadcast slots") : "To be announced",
    ],
    [4, "Bracket", draft.bracket.length ? draft.bracket.length + " rounds" : "To be announced"],
  ];
  async function submit() {
    if (!ready) return;
    if (editor.flush() === false) return;
    setError("");
    setDuplicate(false);
    const reserved = base ? undefined : reserveKey(session.id, draft.slug);
    if (reserved && !reserved.durable && backup?.key !== reserved.key) {
      setBackup({ key: reserved.key, slug: draft.slug });
      setError(
        "This browser can’t store your edit key. Save a copy below, then select Publish tournament again.",
      );
      return;
    }
    onBusy(true);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const editKey = reserved?.key ?? key.trim();
    if (base) headers["If-Match"] = JSON.stringify(session.stamp);
    if (!suggest && reviewer) headers.Authorization = "Bearer " + editKey;
    else if (!suggest && editKey) headers["X-OpenBracket-Edit-Key"] = editKey;
    const body = suggest
      ? {
          stamp: session.stamp,
          evidence: evidence.trim(),
          changes: patch,
          actor: actor.trim(),
          summary: comment.trim(),
        }
      : base
        ? {
            ...patch,
            actor: actor.trim() || "Organizer",
            editSummary: comment.trim() || "Updated " + fields.map(labelFor).join(", ").slice(0, 218) + ".",
          }
        : {
            ...draft,
            verifiedOrganizer: false,
            actor: actor.trim() || draft.organizers[0]?.slice(0, 80) || "Organizer",
            action: session.imported ? "import" : "create",
          };
    try {
      const endpoint = suggest
        ? suggestionsPath(base.slug)
        : "/api/v1/tournaments" + (base ? "/" + base.slug : "");
      const response = await fetch(endpoint, {
        headers,
        body: JSON.stringify(body),
        method: base && !suggest ? "PATCH" : "POST",
      });
      if (response.status === 412 && base) {
        const current = await published(base.slug);
        if (!Object.keys(diff(inputOf(current.tournament), draft)).length) {
          if (!suggest && !reviewer && access === "private" && editKey) rememberKey(base.slug, editKey);
          editor.finish();
          success({ slug: base.slug, editing: true });
          return;
        }
        editor.setPage(current);
        document.getElementById("studio-step")?.scrollIntoView({ block: "start" });
        return;
      }
      const result = await response.json().catch(() => null);
      if (suggest) {
        if (!response.ok || !result?.id) {
          setError(result?.message || "Couldn’t send your suggestion. Check the source and try again.");
          return;
        }
        keepReceipt(result.id, base.name);
        editor.finish();
        success({ slug: base.slug, editing: true, receipt: result });
        return;
      }
      if (!response.ok || result?.slug !== draft.slug) {
        if (response.status === 409) {
          setDuplicate(true);
          if (reserved && result?.error === "already_published") {
            if (rememberKey(draft.slug, editKey)) releaseKey(session.id, draft.slug);
            setBackup({ key: editKey, slug: draft.slug });
          } else if (reserved && result?.error === "conflict") {
            releaseKey(session.id, draft.slug);
            setBackup(undefined);
          }
        }
        setError(result?.message || "Couldn’t save this tournament. Check your connection and try again.");
        return;
      }
      const stored = editKey && !reviewer ? rememberKey(draft.slug, editKey) : false;
      if (reserved && stored) releaseKey(session.id, draft.slug);
      editor.finish();
      success({ slug: draft.slug, editing: !!base, key: base ? undefined : editKey, stored });
    } catch {
      if (reserved) setBackup({ key: editKey, slug: draft.slug });
      setError("Connection lost. Your draft is still here. You can safely try again.");
    } finally {
      onBusy(false);
    }
  }
  return (
    <div className="st-stack">
      <Heading title={base ? "Review changes" : "Review & publish"}>
        {base
          ? "Check the differences before you update the public page."
          : "Check the details before adding this event to the public calendar."}
      </Heading>
      {editor.conflict && <Resolve key={editor.page?.tournament.updatedAt} editor={editor} />}
      {!!errors.length && <ProblemList problems={errors} jump={jump} />}
      {base ? (
        <div className="st-block st-stack">
          <h3>
            {fields.length ? fields.length + (fields.length === 1 ? " change" : " changes") : "No changes yet"}
          </h3>
          {fields.map((key) => (
            <details className="st-diff" key={key} open={fields.length <= 2 || undefined}>
              <summary>{labelFor(key)}</summary>
              <Summary field={key} base={base} draft={draft} />
              <button className="st-link mt-2" onClick={() => jump(fieldStep(key), key)}>
                <Pencil size={14} aria-hidden />
                Edit
              </button>
            </details>
          ))}
          {!fields.length && (
            <button className="st-link self-start" onClick={() => jump(4)}>
              Update match results <ArrowRight size={14} aria-hidden />
            </button>
          )}
        </div>
      ) : (
        <div className="st-review">
          {sections.map(([step, label, text]) => (
            <button key={label} onClick={() => jump(step)}>
              <span className="text-pewter">{label}</span>
              <span className="min-w-0 flex-1 text-left break-words">{text}</span>
              <Pencil size={14} aria-hidden />
            </button>
          ))}
        </div>
      )}
      {!!suggestions.length && (
        <div>
          <h3>Optional checks</h3>
          {suggestions.map((s, i) => (
            <button className="st-problem" key={i} onClick={() => jump(s.step, s.field)}>
              {s.text}
              <ChevronRight size={15} aria-hidden />
            </button>
          ))}
        </div>
      )}
      {visibility && (
        <div className="st-block">
          <h3>
            {tier.tier === "Community" ? "Community" : tier.tier + "-tier"} ·{" "}
            {visibility.placement === "calendar-only"
              ? "Calendar"
              : visibility.placement === "hero"
                ? "Spotlight eligible"
                : "Homepage feed"}
          </h3>
          <p className="st-hint mt-2">{visibility.reason}</p>
        </div>
      )}
      {base && (
        <fieldset className="st-block space-y-3">
          <legend className="px-1 text-sm font-semibold">How would you like to contribute?</legend>
          {([true, false] as const).map((mode) => (
            <label key={String(mode)} className="flex items-start gap-3 text-sm">
              <input
                type="radio"
                name="review-mode"
                checked={suggest === mode}
                className="mt-0.5 size-4 shrink-0 accent-amber"
                onChange={() => {
                  editor.credit({ suggest: mode });
                  setError("");
                }}
              />
              <span className="min-w-0">
                <strong className="block font-medium">{mode ? "Suggest a change" : "Publish directly"}</strong>
                <span className="st-hint">
                  {mode
                    ? "Send your edits and a source for approval. Anyone can contribute."
                    : access === "open"
                      ? "This event accepts open edits."
                      : access === "reviewer"
                        ? "For editors with a reviewer key."
                        : "For organizers with this tournament’s edit key."}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {suggest && (
        <Text
          label="Source for this change"
          type="url"
          required
          maxLength={1200}
          value={evidence}
          onChange={(evidence) => editor.credit({ evidence })}
          placeholder="https://…"
          hint="Use a public HTTPS link to a result, replay or organizer announcement. Only reviewers see this field."
          error={evidence && !validSource ? "Include a public HTTPS link." : undefined}
        />
      )}
      <Text
        label="Public edit credit"
        value={actor}
        onChange={(actor) => editor.credit({ actor })}
        maxLength={80}
        placeholder={suggest ? "Community" : base ? "Organizer" : draft.organizers[0] || "Organizer"}
        hint="Use your handle. This appears in the public history."
      />
      {base && (
        <Text
          label="Edit summary"
          value={comment}
          onChange={(comment) => editor.credit({ comment })}
          maxLength={240}
          placeholder="e.g. Fixed a semifinal score"
          required={suggest}
          hint={
            suggest
              ? "Explain your edit in at least 8 characters. This appears in the public history after approval."
              : "Leave blank to use the list of changed fields."
          }
        />
      )}
      {base && !suggest && access === "private" && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-amber"
            checked={staff}
            onChange={(e) => {
              setStaff(e.target.checked);
              setKey(e.target.checked ? "" : storedKey(base.slug));
              setError("");
            }}
          />
          Use a reviewer key instead
        </label>
      )}
      {base && !suggest && access !== "open" && (
        <Text
          type="password"
          label={reviewer ? "Reviewer key" : "Tournament edit key"}
          autoComplete="off"
          value={key}
          onChange={setKey}
          maxLength={512}
          placeholder="Paste your private key"
          hint={
            reviewer
              ? "A reviewer key works across the site. Studio never saves it."
              : "This key stays private. Studio remembers it on this device after a successful save."
          }
        />
      )}
      <p className="flex gap-2 text-[13px] leading-5 text-pewter">
        <LockKeyhole className="mt-0.5 shrink-0" size={15} aria-hidden />
        {suggest
          ? "Your suggestion stays private until an editor or organizer approves it. You’ll get a receipt to check its status."
          : base
            ? access === "open"
              ? "This event accepts open edits. Your update and edit credit will be public."
              : "Only authorized editors can update this event."
            : "You’ll get a private edit key after publishing. Save a copy to edit on another device or invite a co-organizer."}
      </p>
      {base && !suggest && access !== "open" && draft.game === "aoe2" && (
        <a className="st-link self-start" href={"/games/aoe2/coverage?tournament=" + base.slug + "#suggest"}>
          Suggest a correction without a key <ArrowRight size={14} aria-hidden />
        </a>
      )}
      {error && (
        <div role="alert" className="st-warning">
          <p>{error}</p>
          {duplicate && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <a target="_blank" rel="noreferrer" className="st-link" href={"/tournaments/" + draft.slug}>
                View existing page <ExternalLink size={14} aria-hidden />
              </a>
              {backup?.slug === draft.slug && (
                <a className="st-link" href={editPath(draft.slug)}>
                  Edit published version
                </a>
              )}
              <button className="st-link" onClick={() => jump(0, "name")}>
                Choose another address
              </button>
            </div>
          )}
        </div>
      )}
      {backup?.slug === draft.slug && <KeyActions value={backup.key} slug={draft.slug} />}
      {editor.storage === "other" && (
        <p className="st-error">Resolve the other tab’s changes before publishing.</p>
      )}
      <button className="st-button st-primary w-full" disabled={!ready} onClick={submit}>
        {busy ? "Saving…" : suggest ? "Submit for review" : base ? "Publish changes" : "Publish tournament"}{" "}
        <ArrowRight size={17} aria-hidden />
      </button>
    </div>
  );
}

export function KeyActions({
  value,
  slug,
  label = "Private edit key",
}: {
  value: string;
  slug: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [shown, show] = useState(false);
  return (
    <div className="st-block st-stack">
      <h3 className="flex items-center gap-2">
        <KeyRound size={17} aria-hidden />
        {label}
      </h3>
      <p className="st-hint">
        Anyone with this key can change this tournament. Store it privately and share it only with trusted
        co-organizers.
      </p>
      <div className="flex items-center gap-3">
        <input
          className="st-input min-w-0 flex-1 font-mono"
          aria-label={label}
          type={shown ? "text" : "password"}
          readOnly
          value={value}
          onFocus={(e) => e.currentTarget.select()}
        />
        <button className="st-link" onClick={() => show(!shown)}>
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          className="st-button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
            } catch {
              show(true);
            }
          }}
        >
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copied ? "Copied" : "Copy key"}
        </button>
        <button
          className="st-button"
          onClick={() =>
            download(
              slug + "-edit-key.txt",
              "OpenBracket · " +
                slug +
                "\n" +
                location.origin +
                editPath(slug) +
                "\n\nPrivate edit key\n" +
                value +
                "\n",
              "text/plain",
            )
          }
        >
          <Download size={15} aria-hidden />
          Download key
        </button>
      </div>
    </div>
  );
}
