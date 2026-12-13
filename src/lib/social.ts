import type { Metadata } from "next";

export const origin = "https://openbrackets.org";
export const siteTitle = "OpenBracket · Open Esports Encyclopedia";
export const siteDescription =
  "Find esports schedules, check tournament results and compare Age of Empires II players. Create a bracket, share a calendar and update scores in OpenBracket Studio.";

const labels = {
  home: "Tournaments, players and results",
  aoe2: "Age of Empires II Definitive Edition",
  players: "Age of Empires II players and teams",
  events: "Age of Empires II tournaments",
  guides: "Age of Empires II game guides",
  ranked: "Age of Empires II ranked play",
};
type Card = keyof typeof labels;
function artwork(path: string, game?: string): Card {
  if (!path.startsWith("/games/aoe2") && game !== "aoe2") return "home";
  const section = path.replace(/^\/games\/aoe2/, "").split("/")[1];
  if (["tournaments", "results"].includes(section)) return "events";
  if (["players", "teams", "countries"].includes(section)) return "players";
  if (["stats", "ladder"].includes(section)) return "ranked";
  if (["civilizations", "tech-tree", "maps", "draft", "updates"].includes(section)) return "guides";
  return "aoe2";
}
export function socialImage(path: string, game?: string) {
  const name = artwork(path, game);
  return {
    url: origin + "/images/social/" + name + ".jpg",
    width: 1200,
    height: 630,
    alt: labels[name] + " · OpenBracket",
  };
}

type Page = {
  title: string;
  description: string;
  alternates: { canonical: string };
  robots?: Metadata["robots"];
};
export function pageMetadata(page: Page, game?: string): Metadata {
  const url = page.alternates.canonical;
  const title = url === "/" ? siteTitle : page.title + " · OpenBracket";
  const description = page.description;
  const images = [socialImage(url, game)];
  const profile = /^\/(games\/aoe2\/)?players\/(?!compare$)[\w-]+$/.test(url);
  const article = /^\/(games\/aoe2\/(?:civilizations|tech-tree|maps)|maps)\/(?!compare$)[\w-]+$/.test(url);
  return {
    ...page,
    title: url === "/" ? { absolute: title } : page.title,
    openGraph: {
      url,
      siteName: "OpenBracket",
      title,
      description,
      images,
      type: profile ? "profile" : article ? "article" : "website",
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
