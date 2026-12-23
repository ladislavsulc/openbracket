import { readFileSync } from "node:fs";

// Check names only. A deployment must never silently rotate a reviewer's key.
export async function checkWorkerEditorKey(config, token, initialize, key, request = fetch) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${config.account_id}/workers/scripts/${config.name}/secrets`;
  const response = await request(url, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw Error(`Cannot check Worker secrets (HTTP ${response.status}).`);
  const { success, result } = await response.json();
  if (!success || !Array.isArray(result) || result.some((item) => typeof item?.name !== "string"))
    throw Error("Cannot verify Worker secret names.");
  const present = result.some(({ name }) => name === "OPENBRACKET_EDITOR_KEY");
  if (initialize) {
    if (present) throw Error("Worker already has OPENBRACKET_EDITOR_KEY. Refusing to replace it.");
    if (!key || key.trim() !== key || key.length < 32)
      throw Error("Set a high-entropy OPENBRACKET_EDITOR_KEY in the production environment first.");
  }
  return present;
}

if (import.meta.main) {
  const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  const { CLOUDFLARE_API_TOKEN, INITIALIZE_EDITOR_KEY, OPENBRACKET_EDITOR_KEY } = process.env;
  const initialize = INITIALIZE_EDITOR_KEY === "true";
  const present = await checkWorkerEditorKey(config, CLOUDFLARE_API_TOKEN, initialize, OPENBRACKET_EDITOR_KEY);
  console.log(`Worker reviewer key: ${present ? "present" : "absent"}.`);
  if (!initialize) console.warn("::warning::Configure OPENBRACKET_EDITOR_KEY in GitHub production for hosted sync.");
}
