import { test } from "node:test";
import assert from "node:assert/strict";
import { ranges, usageReport, workerQuery } from "./usage.mjs";

const span = ranges(6, new Date("2026-03-01T01:00:01.320Z"));
test("the rolling CPU window stays distinct from the UTC day", () => {
  assert.deepEqual(span, {
    since: "2026-02-28T19:00:01Z",
    midnight: "2026-03-01T00:00:00Z",
    until: "2026-03-01T01:00:01Z",
  });
  for (const hours of [0, 1.5, NaN, 25]) assert.throws(() => ranges(hours));
  assert.throws(() => workerQuery("untrusted'"));
  assert.match(workerQuery("openbracket"), /COUNT\(\*\) AS invocations/);
});

test("CPU observations and resource failures remain separate from estimated quota use", () => {
  const row = {
    scriptVersion: "one",
    status: "success",
    invocations: "100",
    observed: 99,
    highCpu: "2",
    cpuP95: 3000,
  };
  const result = usageReport(
    span,
    [row, { ...row, status: "exceededResources", observed: 1, invocations: 1, highCpu: 0 }],
    [{ invocations: "80000" }],
    [{ reads: "20000", writes: "2000" }],
  );
  assert.equal(result.versions[0].samples, 99);
  assert.equal(result.versions[0].p95Ms, 3);
  assert.equal(result.versions[0].highCpu, 2);
  assert.equal(result.daily.invocations.percent, 80);
  assert.equal(result.daily.reads.percent, 0.4);
  assert.equal(result.alerts.length, 3);
  assert.throws(() => usageReport(span, [], [], []));
  assert.match(usageReport(span, [], [{ invocations: 0 }], [{ reads: 0, writes: 0 }]).alerts[0], /No Worker/);
});
