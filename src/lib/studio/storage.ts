import { asPoolItem, readMapPool } from "@/lib/aoe2/map-pool";
import { secureKey } from "../private-key";
export { secureKey } from "../private-key";
import {
  blank,
  draftSchema,
  forNextEdition,
  fromArchive,
  fromListing,
  inputOf,
  readDraft,
  type Step,
} from "./draft";
import { byListing } from "@/lib/aoe2/listings";
import { loadCatalog } from "@/lib/aoe2/client";
import { GAME_SLUGS, type TournamentInput, type TournamentRecord } from "../types";

const prefix = "openbracket:studio:v2:";
const recent = "openbracket:studio:last";
const owner = "openbracket:edit:";
export const stepKeys = ["basics", "format", "participants", "schedule", "bracket", "review"] as const;
export const draftKey = (id: string) => prefix + id;
export const ownerKeyName = (slug: string) => owner + slug;

export type Page = { tournament: TournamentRecord; access: "open" | "private" | "reviewer" };
export type LocalDraft = {
  id: string;
  input: TournamentInput;
  original?: TournamentInput;
  stamp?: string;
  step: Step;
  savedAt?: string;
  imported?: string;
  actor?: string;
  comment?: string;
  suggest?: boolean;
  evidence?: string;
  touched?: boolean;
};

export { download } from "../download";

export async function published(slug: string): Promise<Page> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw Error("Check the tournament address.");
  const response = await fetch("/api/v1/tournaments/" + slug + "?editing=1", { cache: "no-store" });
  if (response.status === 404) throw Error("There’s no published tournament at this address.");
  if (!response.ok) throw Error("Couldn’t load the latest version. Try again in a moment.");
  return response.json();
}

// Keep pending credentials outside draft JSON and backups. Losing the response
// or refreshing the tab after publishing must not lock the organizer out.
const pending = new Map<string, string>();
const pendingName = (id: string, slug: string) => "openbracket:pending:" + encodeURIComponent(id) + ":" + slug;
export function reserveKey(id: string, slug: string) {
  const name = pendingName(id, slug);
  const old = pending.get(name) || readValue(name);
  const key = old && /^[a-f0-9]{64}$/.test(old) ? old : secureKey();
  pending.set(name, key);
  try {
    localStorage.setItem(name, key);
    return { key, durable: true };
  } catch {
    return { key, durable: false };
  }
}

export function releaseKey(id: string, slug: string) {
  const name = pendingName(id, slug);
  pending.delete(name);
  try {
    localStorage.removeItem(name);
  } catch {
    /* Optional local storage. */
  }
}

export function storedKey(slug: string) {
  try {
    return localStorage.getItem(ownerKeyName(slug)) ?? "";
  } catch {
    return "";
  }
}

export function rememberKey(slug: string, key: string) {
  try {
    localStorage.setItem(ownerKeyName(slug), key);
    return true;
  } catch {
    return false;
  }
}

export function forgetKey(slug: string, expected: string) {
  try {
    if (storedKey(slug) !== expected) return false;
    localStorage.removeItem(ownerKeyName(slug));
    return true;
  } catch {
    return false;
  }
}

// Inventory local access by address only. Keep the keys out of React data,
// export files, search requests and any URL.
export function managedSlugs() {
  const slugs: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const name = localStorage.key(i);
      if (!name?.startsWith(owner)) continue;
      const slug = name.slice(owner.length);
      if (/^[a-z0-9-]{2,96}$/.test(slug) && /^[a-f0-9]{64}$/.test(storedKey(slug))) slugs.push(slug);
    }
  } catch {
    return [];
  }
  return slugs.sort();
}

function readValue(name: string) {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

export function loadLocal(id: string) {
  const raw = readValue(draftKey(id));
  if (!raw) return;
  try {
    const data: LocalDraft = JSON.parse(raw);
    if (data.id !== id || !Number.isInteger(data.step) || data.step < 0 || data.step > 5) throw Error();
    if (typeof data.suggest !== "boolean") delete data.suggest;
    if (typeof data.evidence !== "string" || data.evidence.length > 1200) delete data.evidence;
    if (typeof data.actor !== "string" || data.actor.length > 80) delete data.actor;
    if (typeof data.comment !== "string" || data.comment.length > 240) delete data.comment;
    data.input = draftSchema.parse(data.input);
    if (data.original) data.original = draftSchema.parse(data.original);
    if (!data.original) data.input.verifiedOrganizer = false;
    return data;
  } catch {
    throw Error("This saved draft could not be opened. Start a new draft or import a backup.");
  }
}

export function listDrafts() {
  const items: LocalDraft[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const saved = loadLocal(key.slice(prefix.length));
        if (saved) items.push(saved);
      } catch {
        /* Leave unreadable drafts intact. */
      }
    }
  } catch {
    /* Storage is optional. */
  }
  return items.sort((a, b) => (b.savedAt ?? "").localeCompare(a.savedAt ?? ""));
}

export function saveLocal(item: LocalDraft, previous?: string) {
  const key = draftKey(item.id);
  const old = localStorage.getItem(key);
  if ((old ? JSON.parse(old).savedAt : undefined) !== previous) return false;
  const stamp = new Date(Math.max(Date.now(), Date.parse(previous || "") + 1 || 0)).toISOString();
  localStorage.setItem(key, JSON.stringify({ ...item, savedAt: stamp }));
  // If quota is reached writing the recent shortcut, the draft itself is
  // already durable. Return its timestamp so the next save can still succeed.
  if (!item.original) {
    try {
      localStorage.setItem(recent, item.id);
    } catch {
      /* Optional shortcut. */
    }
  }
  return stamp;
}

export function removeDraft(id: string, stamp?: string) {
  try {
    const recorded = loadLocal(id);
    if (recorded?.savedAt !== stamp) return false;
    localStorage.removeItem(draftKey(id));
    if (localStorage.getItem(recent) === id) localStorage.removeItem(recent);
    return true;
  } catch {
    return false;
  }
}

export function storeImport(data: TournamentInput, imported: string) {
  const id = crypto.randomUUID();
  const input = readDraft(JSON.stringify(data));
  if (!saveLocal({ id, step: 0, input, imported, touched: true })) throw Error("Couldn’t save the draft.");
  return "/studio?draft=" + id;
}

export async function initialSession(pathname: string, search: string, editSlug?: string) {
  const query = new URLSearchParams(search);
  const slug = editSlug ?? pathname.match(/^\/studio\/([a-z0-9-]+)$/)?.[1] ?? query.get("edit");
  const savedId = query.get("draft");
  const copy = query.get("copy");
  const elo = query.get("from") === "elo" ? query.get("id") : null;
  let page: Page | undefined,
    draft: LocalDraft | undefined,
    message = "";
  if (slug) {
    page = await published(slug);
    const original = inputOf(page.tournament);
    draft = loadLocal("edit-" + slug);
    if (!draft?.original || draft.original.slug !== slug || draft.input.slug !== slug) {
      draft = { id: "edit-" + slug, input: original, original, stamp: page.tournament.updatedAt, step: 0 };
    } else message = "Recovered your unpublished changes.";
  } else if (query.get("from") === "listing") {
    const item = byListing.get(query.get("id") ?? "");
    if (!item) throw Error("This listing isn’t in the published calendar.");
    draft = loadLocal("listing-" + item.slug) ?? {
      id: "listing-" + item.slug,
      step: 0,
      touched: true,
      imported: item.sourceName,
      input: fromListing(item, new Date().toISOString().slice(0, 10)),
    };
    message =
      "Started from " +
      item.sourceName +
      ". Check the dates, status, format, field size and any missing details before publishing.";
  } else if (elo) {
    draft = loadLocal("elo-" + elo);
    if (!draft) {
      const catalog = await loadCatalog();
      const event = catalog.events.find((item) => String(item.id) === elo);
      if (!event) throw Error("This event is missing from the current catalog.");
      draft = {
        id: "elo-" + elo,
        step: 0,
        imported: "AoE Tournament Elo",
        touched: true,
        input: fromArchive(event, catalog.players, new Date().toISOString().slice(0, 10)),
      };
    }
    message =
      "Imported from AoE Tournament Elo. Check the status, dates, prize pool, format and roster before publishing.";
  } else if (copy) {
    const source = await published(copy);
    draft = { id: crypto.randomUUID(), input: forNextEdition(source.tournament), step: 0, touched: true };
    message = "Reused the format, hosts, links and rules. Add the new edition’s name, dates and entrants.";
  } else {
    const id = savedId || (!query.has("new") && !query.has("game") ? readValue(recent) : null);
    if (id) {
      draft = loadLocal(id);
      if (draft?.original) throw Error("Open this draft from the tournament’s edit page.");
      if (draft)
        message = draft.imported
          ? "Review the imported " + draft.imported + " details before publishing."
          : "Recovered your local draft.";
      if (savedId && !draft) throw Error("This draft isn’t saved in this browser.");
    }
  }
  const game = GAME_SLUGS.find((g) => query.get("game") === g);
  if (!draft) {
    draft = { id: crypto.randomUUID(), input: blank(game), step: 0 };
    if (game === "aoe2" && query.has("new") && query.has("pool")) {
      const maps = readMapPool(query.get("pool") ?? "");
      if (maps.length) {
        draft.input.mapPool = maps.map(asPoolItem);
        draft.touched = true;
        message = `Added ${maps.length} ${maps.length === 1 ? "map" : "maps"} to the draft. Edit the pool in Format & prizes.`;
      }
    }
  }
  const step = stepKeys.findIndex((key) => key === query.get("step"));
  if (step >= 0) draft.step = step as Step;
  return { page, draft, message };
}
