import assert from "node:assert/strict";
import test from "node:test";
import { checkWorkerEditorKey } from "./worker-editor-key.mjs";

const config = { account_id: "account", name: "worker" };
const key = "test".repeat(12);
const list = (result) => async (url, init) => {
  assert.equal(url, "https://api.cloudflare.com/client/v4/accounts/account/workers/scripts/worker/secrets");
  assert.equal(init.redirect, "error");
  assert.deepEqual(init.headers, { Authorization: "Bearer token" });
  return Response.json({ success: true, result });
};

test("initialization requires a missing binding and a nonempty production secret", async () => {
  const missing = list([{ name: "OTHER" }]);
  assert.equal(await checkWorkerEditorKey(config, "token", true, key, missing), false);
  await assert.rejects(checkWorkerEditorKey(config, "token", true, "", missing), /Set a high-entropy/);
  const present = list([{ name: "OPENBRACKET_EDITOR_KEY" }]);
  assert.equal(await checkWorkerEditorKey(config, "token", false, "", present), true);
  await assert.rejects(checkWorkerEditorKey(config, "token", true, key, present), /Refusing to replace/);
});

test("failed or malformed metadata cannot authorize key replacement", async () => {
  for (const request of [
    async () => new Response(null, { status: 403 }),
    async () => Response.json({ success: false, result: [] }),
    list([{ unknown: true }]),
  ]) {
    await assert.rejects(checkWorkerEditorKey(config, "token", true, key, request), /Cannot/);
  }
});
