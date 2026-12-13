import { AsyncLocalStorage } from "node:async_hooks";
import type { D1Database } from "@cloudflare/workers-types";
import { getD1Db, type AppDb } from "../src/db/bootstrap";

type Task = () => unknown | Promise<unknown>;
type Scope = { binding: D1Database; connection?: Promise<AppDb>; after: Task[] };
type Context = { waitUntil(job: Promise<unknown>): void };
const current = new AsyncLocalStorage<Scope>();

function scope() {
  const state = current.getStore();
  if (!state) throw Error("No API request context");
  return state;
}

// Route code gets the request's actual D1 binding, never a local fallback.
// Only share an initializing connection among calls in this same request.
export function getDb() {
  const state = scope();
  return (state.connection ??= getD1Db(state.binding));
}

export function after(task: Task) {
  scope().after.push(task);
}

export function runRequest(db: D1Database, ctx: Context, handle: () => Promise<Response>) {
  const state: Scope = { binding: db, after: [] };
  return current.run(state, async () => {
    try {
      return await handle();
    } finally {
      for (const task of state.after) ctx.waitUntil(Promise.resolve().then(task));
    }
  });
}
