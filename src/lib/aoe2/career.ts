import { seriesTotals, type Match } from "./series";

export type MainFinish = {
  id: number;
  won: boolean;
  year: string;
  name: string;
  series: string;
  fromFinal: boolean;
};
export const matchYear = (m: Match) => m.date?.slice(0, 4) || m.season;

export function bySeason(matches: Match[], id: number) {
  const years = new Map<string, Match[]>();
  for (const match of matches) {
    const year = matchYear(match);
    if (!year) continue;
    const list = years.get(year) ?? [];
    list.push(match);
    years.set(year, list);
  }
  return [...years]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([year, rows]) => ({
      year,
      count: rows.length,
      ...seriesTotals(rows, id),
    }));
}

export function rivals(matches: Match[], id: number) {
  const table = new Map<number, { id: number; name: string; matches: Match[] }>();
  for (const match of matches) {
    const side = match.left.id === id ? match.right : match.right.id === id ? match.left : null;
    if (!side || side.id <= 0 || side.id === id) continue;
    const row = table.get(side.id) ?? { id: side.id, name: side.name, matches: [] };
    row.matches.push(match);
    table.set(side.id, row);
  }
  return [...table.values()]
    .map(({ id: other, name, matches: rows }) => ({
      id: other,
      name,
      count: rows.length,
      ...seriesTotals(rows, id),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "en"));
}
// Series ratings are the values at the start of the set. The displayed change
// is already signed for that player, including the occasional win that costs Elo.
// Never interpolate missing days or project ratings onto organizer-only results.
export function ratingSeries(matches: readonly Match[], id: number) {
  return matches
    .flatMap((m) => {
      if (
        m.origin ||
        !m.eventId ||
        !m.date ||
        m.decision ||
        !m.winner ||
        (!m.left.score && !m.right.score) ||
        (m.left.id !== id && m.right.id !== id)
      )
        return [];
      const [side, opponent] = m.left.id === id ? [m.left, m.right] : [m.right, m.left];
      if (side.rating === null || side.change === null || side.rating <= 0) return [];
      return [
        {
          day: m.date,
          before: side.rating,
          after: side.rating + side.change,
          delta: side.change,
          opponent: opponent.name,
          other: opponent.id,
          score: side.score,
          against: opponent.score,
          won: m.winner === id,
          event: m.event,
          href: m.href,
          stage: m.stage,
        },
      ];
    })
    .reverse()
    .sort((a, b) => a.day.localeCompare(b.day));
}
export type RatingPoint = ReturnType<typeof ratingSeries>[number];

export function ratingScale(rows: readonly RatingPoint[]) {
  if (!rows.length) return null;
  let high = 0,
    low = 0;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].after > rows[high].after) high = i;
    if (rows[i].after < rows[low].after) low = i;
  }
  const span = rows[high].after - rows[low].after;
  const unit = span >= 300 ? 50 : span >= 75 ? 20 : 5;
  const top = Math.ceil((rows[high].after + 2) / unit) * unit;
  const bottom = Math.floor((rows[low].after - 2) / unit) * unit;
  const points = rows.map(({ after }, i) => ({
    x: rows.length === 1 ? 50 : (i * 100) / (rows.length - 1),
    y: ((top - after) * 100) / (top - bottom),
  }));
  const line = points.map(({ x, y }, i) => (i ? "L" : "M") + x.toFixed(3) + " " + y.toFixed(2)).join("");
  return { top, bottom, high, low, points, line };
}
