// WebKit and Node use different CLDR punctuation for combined dates and
// times. Keep the UTC part identical in server markup and the first render.
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const utcClock = (date: Date) => date.toISOString().slice(11, 16);
export const utcSchedule = (date: Date) =>
  `${weekdays[date.getUTCDay()]} ${date.getUTCDate()} ${months[date.getUTCMonth()]}, ${utcClock(date)}`;
export const utcMatchDate = (date: Date) =>
  `${weekdays[date.getUTCDay()]}, ${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${utcClock(date)} UTC`;

export const validStart = (value?: string) =>
  !!value &&
  /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value.slice(0, 10);

// Legacy calendars may contain an explicit offset. A wall clock with no
// offset is ambiguous, so leave it on the event page for the host to fix.
export function scheduledInstant(raw?: string) {
  if (!raw) return;
  if (!validStart(raw) && !(/[+-]\d\d:\d\d$/.test(raw) && validStart(raw.slice(0, -6) + "Z"))) return;
  const time = Date.parse(raw);
  if (Number.isFinite(time)) return new Date(time).toISOString();
}
