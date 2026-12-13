import { describe, expect, it } from "vitest";
import { publicPage, structuredText } from "./structured";
import { pageMetadata, origin, socialImage } from "./social";

describe("Search and shared links", () => {
  it("connects the app, site and profiles without repeating collection breadcrumbs", () => {
    const home = JSON.parse(structuredText());
    expect(home.mainEntity["@type"]).toBe("WebApplication");
    expect(home.isPartOf.creator["@id"]).toBe("https://www.ladislavsulc.com/#person");
    expect(home.mainEntity.creator).toEqual(home.isPartOf.creator);
    const path = "/games/aoe2/players";
    const collection = publicPage(path, "Players", "CollectionPage");
    expect(collection.breadcrumb?.itemListElement.map((entry) => entry.item)).toEqual([
      origin + "/", origin + "/games/aoe2", origin + path,
    ]);
    const profile = JSON.parse(structuredText({ type: "Person", name: "Hera", path: path + "/28" }));
    expect(profile["@type"]).toBe("ProfilePage");
    expect(profile.mainEntity["@type"]).toBe("Person");
  });
  it("uses explicit names, canonical links and card artwork across the whole site", () => {
    for (const [path, card, type] of [
      ["/games/aoe2", "aoe2", "website"],
      ["/games/aoe2/players/28", "players", "profile"],
      ["/games/aoe2/players/compare", "players", "website"],
      ["/games/aoe2/tournaments/915", "events", "website"],
      ["/games/aoe2/civilizations/britons", "guides", "article"],
      ["/games/aoe2/stats/teams", "ranked", "website"],
      ["/players/hera", "players", "profile"],
      ["/maps/arabia", "guides", "article"],
      ["/tournaments/koe", "events", "website"],
    ]) {
      const metadata = pageMetadata(
        { title: "One page", description: "Description", alternates: { canonical: path } },
        "aoe2",
      );
      expect(metadata.openGraph).toMatchObject({
        title: "One page · OpenBracket",
        type,
        description: "Description",
        url: path,
      });
      expect(metadata.twitter).toMatchObject({ images: [{ url: origin + "/images/social/" + card + ".jpg" }] });
    }
    expect(socialImage("/maps/ancient", "cs2").url).toMatch(/home\.jpg$/);
  });
  it("escapes untrusted titles and does not invent an exact end date or status", () => {
    const title = "Cup </script><script>unexpected</script>";
    const text = structuredText({
      type: "SportsEvent",
      name: title,
      path: "/games/aoe2/tournaments/community",
      start: "2027-01-03",
      end: "2027-02",
    });
    expect(text).not.toContain("<");
    const doc = JSON.parse(text);
    expect(doc.mainEntity).toMatchObject({ name: title, startDate: "2027-01-03" });
    expect(doc.mainEntity.endDate).toBeUndefined();
    expect(doc.mainEntity.eventStatus).toBeUndefined();
    expect(doc.breadcrumb.itemListElement.map((i: { position: number }) => i.position)).toEqual([1, 2, 3, 4]);
    const subject = {
      type: "SportsEvent",
      name: "Cancelled event",
      path: "/tournaments/reserved",
      cancelled: true,
    } as const;
    expect(JSON.parse(structuredText(subject)).mainEntity.eventStatus).toBe(
      "https://schema.org/EventCancelled",
    );
  });
});
