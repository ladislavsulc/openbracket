import YAML from "yaml";
import type { TournamentRecord } from "@/lib/types";

export function exportTournamentJson(tournament: TournamentRecord): string {
  return JSON.stringify(tournament, null, 2);
}

export function exportTournamentYaml(tournament: TournamentRecord): string {
  return YAML.stringify(tournament);
}

export function exportTournamentMarkdown(tournament: TournamentRecord): string {
  return `# ${tournament.name}\n\n${tournament.summary}\n`;
}

export function exportTournamentIcal(
  tournament: TournamentRecord,
  baseUrl = "https://openbracket.org"
): string {
  return exportCalendarIcal([tournament], tournament.name, baseUrl);
}

export function exportCalendarIcal(
  tournaments: TournamentRecord[],
  title = "OpenBracket Esports Calendar",
  baseUrl = "https://openbracket.org"
): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OpenBracket//Esports Calendar//EN",
    `X-WR-CALNAME:${title}`,
  ];
  for (const t of tournaments) {
    const start = t.startDate.replaceAll("-", "");
    const end = t.endDate.replaceAll("-", "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${t.slug}@openbracket.org`,
      `SUMMARY:${t.name} (${t.computedTier}-Tier)`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `URL:${baseUrl}/tournaments/${t.slug}`,
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
