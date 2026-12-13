import assert from "node:assert/strict";
import test from "node:test";
import { verifyPage } from "./verify-live.mjs";

const url = "https://example.test/embed/king-of-europe-2027?theme=koe&hideHeader=1";
const bracket = '<div aria-label="Match details"></div>';
const page = (html, status = 200) => async () =>
  new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8" } });

test("live verification checks the exact embed URL without following redirects", async () => {
  await verifyPage(url, "current-build", (requested, options) => {
    assert.equal(requested, url);
    assert.equal(options.redirect, "error");
    return page(bracket + "current-build")();
  });
});

test("a successful response from an old release cannot pass", async () => {
  await assert.rejects(verifyPage(url, "new-build", page(bracket + "old-build")), /Expected Next.js build/);
});

test("an empty embed, error page or failed request cannot pass even with the right build", async () => {
  await assert.rejects(verifyPage(url, "current", page("current")), /Missing interactive bracket/);
  await assert.rejects(verifyPage(url, "current", page("current NEXT_HTTP_ERROR_FALLBACK")), /error page/);
  await assert.rejects(verifyPage(url, "current", page("current", 503)), /HTTP 503/);
});
