import index from "@/content/aoe2/patches.json";

export const highlights = [
  {
    date: "2026-12-07",
    category: "Community",
    title: "The year ahead for Age of Empires",
    summary:
      "The franchise team looks back at 2026 and shares its plans for 2027, including new Age of Empires II content.",
    url: "https://www.ageofempires.com/news/age-of-empires-franchise-2026-update-a-look-back-and-a-look-forward/",
  },
  {
    date: "2026-10-27",
    category: "Update",
    title: "Update 188329",
    version: "188329",
    summary:
      "Stability and synchronization fixes, changes to how groups move around obstacles, and fixes for garrisoned units.",
    url: "https://www.ageofempires.com/news/age-of-empires-ii-definitive-edition-update-188329/",
  },
  {
    date: "2026-09-22",
    category: "Update",
    title: "Update 185872",
    version: "185872",
    summary:
      "The Danes, Saxons and Varangians join the roster. Arabian Desert joins the map list alongside changes to multiplayer lobbies.",
    url: "https://www.ageofempires.com/news/age-of-empires-ii-definitive-edition-update-185872/",
  },
];
export const newsSource = "https://www.ageofempires.com/news?game=aoeii";
export const highlightsChecked = "2026-12-12";
export const newsSourceReleases = "https://www.ageofempires.com/news/category/releases/?game=aoeiide";
export const newsChecked = index.checked;
export const releases = index.rows.map((item) => ({
  ...item,
  title: item.kind + " " + item.version,
  summary: highlights.find((h) => h.version === item.version)?.summary,
}));
export type GameRelease = (typeof releases)[number];
export const latestRelease = releases[0];
export const releasesAbout = (name: string) => releases.filter((row) => row.civilizations.includes(name));
