import { afterEach, describe, expect, it, vi } from "vitest";
import { POST, PATCH, GET } from "./route";
import { listTournaments } from "@/db/repository";

process.env.DATABASE_URL = "file::memory:";
const url = "https://openbrackets.org/api/v1/corrections";
const input = {
  category: "Player",
  subject: "Example",
  change: "Please review the roster.",
  evidence: "https://example.org/event",
};
const bearer = "local-reviewer";
function request(method: string, value?: unknown, secret?: string) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json", ...(secret && { Authorization: "Bearer " + secret }) },
    body: JSON.stringify(value),
  });
}
afterEach(() => vi.unstubAllEnvs());

describe("correction intake", () => {
  it("requires a public source, deduplicates retries, and never modifies a tournament", async () => {
    const before = await listTournaments();
    expect((await POST(request("POST", { ...input, evidence: "javascript:alert(1)" }))).status).toBe(400);
    const first = await POST(request("POST", input));
    const retry = await POST(request("POST", input));
    expect(first.status).toBe(202);
    const result = await first.json();
    expect(result.id).toBeTruthy();
    expect(result.status).toBe("pending");
    expect(await retry.json()).toEqual(result);
    expect(await listTournaments()).toEqual(before);
  });
  it("fails closed and enforces a single reviewer decision", async () => {
    const saved = await (await POST(request("POST", input))).json();
    expect((await GET(request("GET"))).status).toBe(403);
    vi.stubEnv("OPENBRACKET_EDITOR_KEY", bearer);
    expect((await GET(request("GET", undefined, "wrong"))).status).toBe(403);
    const pending = await (await GET(request("GET", undefined, bearer))).json();
    expect(pending.items.map((row: { id: string }) => row.id)).toContain(saved.id);
    const action = { id: saved.id, status: "resolved" };
    expect((await PATCH(request("PATCH", action))).status).toBe(403);
    expect((await PATCH(request("PATCH", action, bearer))).status).toBe(200);
    expect((await PATCH(request("PATCH", action, bearer))).status).toBe(409);
  });
});

describe("editor queue", () => {
  async function inbox(params: Record<string, string>) {
    return GET(
      new Request(url + "?" + new URLSearchParams(params), { headers: { authorization: "Bearer " + bearer } }),
    );
  }

  it("can reach the entire queue when timestamps tie and earlier submissions are resolved", async () => {
    vi.stubEnv("OPENBRACKET_EDITOR_KEY", bearer);
    const ids: string[] = [];
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      for (let i = 0; i < 53; i++) {
        const response = await POST(
          request("POST", { ...input, category: "Country", subject: "Queue_100% " + i }),
        );
        ids.push((await response.json()).id);
      }
    } finally {
      vi.useRealTimers();
    }
    const filters = { category: "Country", kind: "report", q: "queUE_100%" };
    ids.sort();
    const response = await inbox(filters);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const page = await response.json();
    expect(page.items.map((row: { id: string }) => row.id)).toEqual(ids.slice(0, 50));
    expect((await PATCH(request("PATCH", { id: ids[49], status: "resolved" }, bearer))).status).toBe(200);
    const end = await (await inbox({ ...filters, after: page.next })).json();
    expect(end.items.map((row: { id: string }) => row.id)).toEqual(ids.slice(50));
    expect(end.next).toBeNull();
    expect((await (await inbox({ ...filters, kind: "note" })).json()).items).toHaveLength(0);
    expect((await (await inbox({ q: ids[52].slice(0, 12) })).json()).items[0].id).toBe(ids[52]);
    expect((await (await inbox({ q: "QueueX100" })).json()).items).toHaveLength(0);
  });

  it("keeps filters and continuations private and validates them before querying", async () => {
    vi.stubEnv("OPENBRACKET_EDITOR_KEY", bearer);
    expect((await GET(new Request(url + "?after=bad&kind=note"))).status).toBe(403);
    const invalid: Record<string, string>[] = [
      { after: "bad" },
      { after: "2025-01-01~" },
      { kind: "all" },
      { q: "q".repeat(161) },
      { category: "invalid" },
      { limit: "51" },
      { limit: "0" },
      { limit: "1.25" },
    ];
    for (const filters of invalid) {
      expect((await inbox(filters)).status).toBe(400);
    }
  });
});
