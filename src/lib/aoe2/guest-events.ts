// An invitation to an exhibition is not evidence that a guest has a specific
// ladder account. Use handles only, scoped to this event and never as IDs.
export type GuestStandings = {
  source: string;
  checked: string;
  places: [position: number | string, handle: string][];
  final?: { sides: [string, string]; scores: [number, number]; report: string; video: string };
  otherEntrants?: string[];
};

export const guestStandings = new Map<string, GuestStandings>([
  [
    "kings-gauntlet",
    {
      source: "https://www.esportsearnings.com/tournaments/74348-the-kings-gauntlet",
      checked: "2026-12-13",
      places: [
        [1, "Grubby"],
        [2, "PiG"],
        [3, "CaptainLance9"],
        [4, "uThermal"],
        ["5–6", "KnOfF"],
        ["5–6", "Wagamama"],
        ["7–8", "Atrioc"],
        ["7–8", "SingSing"],
      ],
      otherEntrants: [
        "AquaFPS",
        "Day9",
        "Deathnote",
        "Lowko",
        "MrLlamaSC",
        "OhTofu",
        "Pestily",
        "The Spiffing Brit",
      ],
      final: {
        sides: ["PiG", "Grubby"],
        scores: [2, 3],
        report: "https://aoe2.com/events/the-king-s-gauntlet",
        video: "https://www.youtube.com/watch?v=rVEBE7RVUTc",
      },
    },
  ],
  [
    "kings-gauntlet-bonus-ffa",
    {
      source: "https://www.esportsearnings.com/tournaments/74350-the-kings-gauntlet-bonus-showmatch-2",
      checked: "2026-12-13",
      places: [
        [1, "uThermal"],
        [2, "MrLlamaSC"],
        [3, "Atrioc"],
        [4, "CaptainLance9"],
        [5, "YamatoCannon"],
        [6, "PiG"],
        [7, "Deathnote"],
        [8, "Grubby"],
      ],
    },
  ],
]);

export const guestNames = new Map(
  [...guestStandings].map(([slug, record]) => [
    slug,
    [...record.places.map((place) => place[1]), ...(record.otherEntrants ?? [])].sort((a, b) =>
      a.localeCompare(b, "en"),
    ),
  ]),
);
export const gauntletStages = [
  ["kings-gauntlet-ladder", "Ladder race"],
  ["kings-gauntlet", "Main bracket"],
  ["kings-gauntlet-bonus-teams", "4v4 showmatch"],
  ["kings-gauntlet-bonus-ffa", "Free-for-all"],
] as const;
