import { describe, expect, it } from "vitest";
import { knockout } from "@/lib/studio/bracket";
import { spotlightPairing } from "./spotlight";

const today = "2026-12-13";
const draw = () => ({
  status: "live" as const,
  updatedAt: today + "T12:00:00.000Z",
  startDate: "2026-12-01",
  endDate: "2026-12-28",
  bracket: knockout(["Ada", "Bo", "Cal", "Dee"].map((name) => ({ name, id: name, confirmed: true }))),
});
describe("homepage match previews", () => {
  it("only calls a pairing live when its event and score are current", () => {
    const t = draw(),
      match = t.bracket[0].matches[1];
    match.status = "live";
    expect(spotlightPairing(t, today)).toEqual({ kind: "Live", match });
    expect(spotlightPairing(t, "2026-12-14")?.kind).toBe("Draw");
    expect(spotlightPairing({ ...t, status: "completed" }, today)).toBeUndefined();
    expect(spotlightPairing({ ...t, status: "cancelled" }, today)).toBeUndefined();
    match.scheduledAt = "2026-12-05T19:00Z";
    expect(spotlightPairing(t, today)?.kind).toBe("Draw");
  });
  it("orders the announced matches in UTC and skips missed, unknown and bye slots", () => {
    const t = draw(),
      [a, b] = t.bracket[0].matches;
    a.scheduledAt = "2026-12-13T21:00Z";
    b.scheduledAt = "2026-12-13T22:00+02:00";
    expect(spotlightPairing(t, today)).toEqual({ kind: "Next", match: b });
    b.entrantA.label = "BYE";
    expect(spotlightPairing(t, today)?.match).toBe(a);
    a.scheduledAt = "2026-12-09T12:00Z";
    expect(spotlightPairing(t, today)).toBeUndefined();
    a.status = "completed";
    a.entrantA.score = 2;
    a.entrantB.score = 0;
    expect(spotlightPairing(t, today)).toEqual({ kind: "Result", match: a });
  });
});
