import { HUB, searchText } from "./calendar";

// Conflicting public dates belong to the review queue. Never choose a day
// here for an event page, a draft, or a calendar subscription.
type DateReport = { date: string; source: string; href: string };
export type DateLead = {
  slug: string;
  name: string;
  field: "Opening date" | "Closing date";
  checked: string;
  reports: [DateReport, DateReport];
};
export const dateLeads: DateLead[] = [
  {
    slug: "the-viking-voyage",
    name: "The Viking Voyage",
    field: "Opening date",
    checked: "2026-12-13",
    reports: [
      {
        date: "2027-01-04",
        source: "Liquipedia",
        href: "https://liquipedia.net/ageofempires/Age_of_Empires_II/Tournaments/2026-27",
      },
      {
        date: "2027-01-05",
        source: "Esports Charts",
        href: "https://escharts.com/tournaments/aoe/viking-voyage",
      },
    ],
  },
  {
    slug: "cz-sk-aoe-liga-3v3",
    name: "CZ/SK AoE Liga: 3v3",
    field: "Closing date",
    checked: "2026-12-13",
    reports: [
      {
        date: "2026-11-30",
        source: "Esports Charts",
        href: "https://escharts.com/tournaments/aoe/czsk-aoe-liga-3v3",
      },
      {
        date: "2026-12-13",
        source: "Liquipedia",
        href: "https://liquipedia.net/ageofempires/Age_of_Empires_II/C-Tier_Tournaments",
      },
    ],
  },
];
export const dateCheckPath = (row: DateLead) => HUB + "/coverage#check-" + row.slug;
export const dateCheckTerms = (row: DateLead) =>
  searchText([row.name, row.slug, ...row.reports.map((r) => r.date.slice(0, 4))].join(" "));
