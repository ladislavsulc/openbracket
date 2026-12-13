"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { ReceiptCard, keepReceipt, tracker } from "@/components/studio/contributions";
import type { ProfileReceipt } from "@/lib/profile-contribution";
import { categories, correctionSchema } from "@/lib/corrections";
import { dateLeads } from "@/lib/aoe2/date-leads";
import { byListing } from "@/lib/aoe2/listings";
import { loadCatalog } from "@/lib/aoe2/client";

export function CorrectionForm() {
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("Player");
  const [state, setState] = useState<"ready" | "saving" | "saved">("ready");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<ProfileReceipt>();
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const player = Number(params.get("player"));
    const event = Number(params.get("event"));
    const listing = byListing.get(params.get("listing") ?? "");
    const lead = dateLeads.find((item) => item.slug === params.get("dates"));
    if (listing || lead) {
      setCategory("Tournament");
      setSubject(lead ? lead.name + " · " + lead.field : listing!.name);
      document.getElementById("suggest")?.scrollIntoView({ behavior: "instant" });
      return;
    }
    const slug = params.get("tournament");
    if (slug && /^[a-z0-9-]{2,96}$/.test(slug)) {
      setCategory("Tournament");
      setSubject("/tournaments/" + slug);
      document.getElementById("suggest")?.scrollIntoView({ behavior: "instant" });
      return;
    }
    if (!player && !event) return;
    if (event) setCategory("Tournament");
    loadCatalog()
      .then((index) => {
        const item = (event ? index.events : index.players).find((row) => row.id === (event || player));
        const id = Number(params.get("appearance"));
        const appearance =
          player && !event && id
            ? index.events.find((e) => e.id === id && e.roster.includes(player))
            : undefined;
        const suffix = appearance ? " · Event #" + appearance.id + " · " + appearance.name : "";
        if (item)
          setSubject(
            (previous) => previous || (item.name + " (Elo ID " + item.id + ")" + suffix).slice(0, 160),
          );
      })
      .catch(() => {});
    document.getElementById("suggest")?.scrollIntoView({ behavior: "instant" });
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = correctionSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!input.success) {
      setError(input.error.issues[0]?.message);
      return;
    }
    setState("saving");
    setError("");
    try {
      const response = await fetch("/api/v1/corrections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      });
      if (!response.ok) throw Error();
      const saved = await response.json();
      keepReceipt(saved.id, input.data.subject);
      setReceipt(saved);
      setState("saved");
    } catch {
      setError("Couldn’t save your correction. Your text is still here. Please retry.");
      setState("ready");
    }
  }
  if (state === "saved" && receipt)
    return (
      <div id="suggest">
        <ReceiptCard receipt={receipt} title="Correction received" />
        <button
          className="more-link mt-3"
          type="button"
          onClick={() => {
            setSubject("");
            setState("ready");
          }}
        >
          Submit another
        </button>
      </div>
    );
  return (
    <form className="rounded-lg border border-line bg-surface p-5" id="suggest" onSubmit={submit}>
      <h2 className="section-title">Suggest a correction</h2>
      <p className="mt-2 text-sm leading-6 text-pewter">
        Report a missing page, outdated detail or incorrect result. Include a public source. Leave out
        personal contact details.
      </p>
      <fieldset className="mt-4 grid min-w-0 gap-4 text-sm font-medium" disabled={state === "saving"}>
        <label className="grid gap-1.5">
          Category
          <NativeSelect
            className="w-full"
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.map((c) => (
              <NativeSelectOption key={c}>{c}</NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-1.5">
          Page or name
          <input
            className="control"
            name="subject"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            minLength={2}
            maxLength={160}
          />
        </label>
        <label className="grid gap-1.5">
          What needs to change?
          <textarea
            className="control resize-y"
            name="change"
            required
            minLength={12}
            maxLength={1200}
            rows={4}
          />
        </label>
        <label className="grid gap-1.5">
          Evidence link
          <input
            className="control"
            name="evidence"
            required
            type="url"
            maxLength={1200}
            placeholder="https://…"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-300">
            {error}
          </p>
        )}
        <button type="submit" className="control primary justify-center">
          {state === "saving" ? "Saving…" : "Submit for review"}
          <ArrowRight size={16} aria-hidden />
        </button>
      </fieldset>
      <a href={tracker} className="quiet-link mt-4">
        Track a previous suggestion →
      </a>
    </form>
  );
}
