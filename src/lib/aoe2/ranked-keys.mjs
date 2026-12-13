// The same DE profile can play on several ladders. Index every public
// handle once per lookup shard, without associating it to a tournament ID.
export const shardCount = 128;

function words(text) {
  const name = text
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "");
  const parts = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return parts.length || !name ? parts : [name];
}
export function lookupKeys(handle) {
  const parts = words(handle);
  // Matching a suffix lets "Hera" find "VIT | Hera" without guessing which
  // part of a name is a tag. Preserve non-Latin letters and numeric handles.
  const keys = [];
  for (let i = 0; i < parts.length; i++) keys.push(parts.slice(i).join(""));
  return keys;
}
function prefixSlot(text) {
  const [a, b] = text;
  if (!a) return null;
  return (a.codePointAt(0) * 31 + (b?.codePointAt(0) ?? 0)) % shardCount;
}
export function lookupSlots(id, handle) {
  const result = new Set([id % shardCount]);
  for (const key of lookupKeys(handle)) {
    const slot = prefixSlot(key);
    if (slot !== null) result.add(slot);
  }
  return [...result];
}
export function lookupQuery(value) {
  const query = value.trim().slice(0, 100);
  const number = query.match(/^(?:(?:de|profile)\s*)?#?([1-9]\d{0,9})$/i);
  const id = number ? Number(number[1]) : null;
  const needle = number && query !== number[1] ? "" : words(query).join("");
  const slot = prefixSlot(needle);
  const slots = new Set();
  if (id) slots.add(id % shardCount);
  if (slot !== null) slots.add(slot);
  return { id, needle, slots: [...slots] };
}
