import { parseArgs } from "node:util";
import { listings } from "../../src/lib/aoe2/listings";
import { checkCups, cupsUrl } from "./cups";

const { values } = parseArgs({ options: { strict: { type: "boolean" }, json: { type: "boolean" } } });
async function discover() {
  // A single public registration page. No sign-in, detail pages or registration writes.
  const response = await fetch(cupsUrl, {
    headers: { "User-Agent": "https://openbrackets.org" },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html"))
    throw Error("Registration list unavailable (" + response.status + ").");
  const checked = new Date().toISOString().slice(0, 10);
  const cups = checkCups(await response.text(), listings, checked);
  const review = cups.filter((row) => row.reason);
  if (values.json) console.log(JSON.stringify({ checked, cups, issues: review.length }));
  else {
    console.log("Rusaoc Cup ·", cups.length, "registration checks ·", review.length, "need review ·", checked);
    for (const row of review)
      console.log(
        "REVIEW",
        row.reason,
        row.source,
        "· listed",
        row.expected ?? "—",
        "· observed",
        row.dates.join(", ") || "—",
      );
  }
  if (values.strict && review.length) process.exitCode = 1;
}
discover().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Could not check the registration page.";
  if (values.json) console.log(JSON.stringify({ error: message, source: cupsUrl }));
  else console.error("DUE Check GoodGame registrations manually.", message, cupsUrl);
  if (values.strict) process.exitCode = 1;
});
