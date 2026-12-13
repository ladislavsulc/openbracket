// Some result tables repeat the same stage as both group and round
// (e.g. "Final | Final"). Do not collapse distinct or nested stages.
export function distinctStage(stage) {
  if (!stage) return stage;
  const [group, round, ...rest] = stage.split(" | ");
  return !rest.length && group === round ? group : stage;
}

// Each recorded meeting is a slot. Fill scored slots first, then use any
// additional rows to satisfy the previously blank fixtures. Corrections can
// change the outcome or reverse the sides without dropping a result.
export const slotsFor = (rows) => rows.map((r) => [r[3], r[4], Number(Boolean(r[5] || r[6] || r[7] || r[12]))]);
const key = (a, b) => (a < b ? a + "/" + b : b + "/" + a);
export function lostMeetings(before, after) {
  const available = new Map();
  for (const [a, b, completed] of after) {
    const pair = key(a, b);
    let count = available.get(pair);
    if (!count) available.set(pair, (count = { total: 0, scored: 0 }));
    count.total++;
    if (completed) count.scored++;
  }
  const missing = [];
  for (const completed of [1, 0])
    for (const [a, b, done] of before) {
      if (done !== completed) continue;
      const pair = key(a, b);
      const count = available.get(pair);
      if (!count?.total || (done && !count.scored)) missing.push(pair);
      else {
        count.total--;
        if (done) count.scored--;
      }
    }
  return missing;
}
