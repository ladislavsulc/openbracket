"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { storedKey, type Page } from "@/lib/studio/storage";

export type Credential = { reviewer: boolean; key: string };
export function reviewHeaders(auth: Credential): Record<string, string> {
  return auth.reviewer ? { Authorization: "Bearer " + auth.key } : { "X-OpenBracket-Edit-Key": auth.key };
}

export function useReviewAccess(page: Page) {
  return useState<Credential | null>(() => {
    const key = page.access === "private" && storedKey(page.tournament.slug);
    return key ? { reviewer: false, key } : null;
  });
}

export function ReviewAccess({
  page,
  submit,
  error,
  history,
  entries,
}: {
  page: Page;
  submit: (auth: Credential) => void;
  error: string;
  history?: boolean;
  entries?: boolean;
}) {
  const [reviewer, setReviewer] = useState(page.access !== "private");
  const [key, setKey] = useState("");
  return (
    <form
      className="st-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (key.trim()) submit({ key: key.trim(), reviewer });
      }}
    >
      <p className="st-hint">
        {entries
          ? "The registration queue is private to the tournament organizer and reviewers."
          : history
            ? "Previous versions can include removed details. Only the tournament owner and reviewers can read them."
            : "Only the tournament owner and reviewers can see submissions. To suggest an edit, change a field in Studio and choose Suggest a change at the review step."}
      </p>
      {page.access === "private" && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-amber"
            checked={reviewer}
            onChange={(e) => {
              setKey("");
              setReviewer(e.target.checked);
            }}
          />
          Use a reviewer key
        </label>
      )}
      <label className="st-field">
        {reviewer ? "Reviewer key" : "Private edit key"}
        <input
          type="password"
          autoComplete="off"
          className="st-input"
          value={key}
          maxLength={512}
          onChange={(e) => setKey(e.target.value)}
        />
      </label>
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
      <button className="st-button st-primary self-start" disabled={!key.trim()}>
        <KeyRound size={15} />
        {entries ? "Open registrations" : history ? "Unlock history" : "Open suggestions"}
      </button>
    </form>
  );
}
