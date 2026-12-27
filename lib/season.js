// Tournaments on a time axis (components/Season.js).
const DAY = 864e5;

// "Sep 24 – Oct 18", "Oct 14–16" or "Oct 18", with the year when it isn't this one. start, end: ms.
export function dateRange(start, end, now = Date.now()) {
  if (!start) return "";
  const read = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const year = new Date(start).getUTCFullYear();
  const [a, b] = [read(start), end ? read(end) : null];
  const range = !b || a === b ? a : a.slice(0, 3) === b.slice(0, 3) ? `${a}–${b.slice(4)}` : `${a} – ${b}`;
  return year === new Date(now).getUTCFullYear() ? range : `${range}, ${new Date(end ?? start).getUTCFullYear()}`;
}

// events: [{ name, prizeValue, start, end (ms) }]
// → { from, to, lanes, items: [{ ...event, lane, days, span (days it takes up) }] }
// The `most` richest tournaments from the last half year on: up to twenty run at once, far more than a strip can label.
export function season(events, now, most = 14) {
  const items = events
    .filter((e) => e.start && e.end > now - 180 * DAY)
    .sort((x, y) => y.prizeValue - x.prizeValue)
    .slice(0, most)
    .sort((x, y) => x.start - y.start);
  if (!items.length) return null;
  const from = items[0].start - 3 * DAY;
  const free = []; // the day each lane is free again
  const placed = items.map((e) => {
    const at = (e.start - from) / DAY;
    const days = Math.round((e.end - e.start) / DAY) + 1;
    const span = Math.max(days, Math.min(26, 4 + e.name.length * 0.74)); // room for its name, at 10px a day
    const open = free.findIndex((day) => day <= at);
    const lane = open < 0 ? free.length : open;
    free[lane] = at + span + 1;
    return { ...e, days, span, lane };
  });
  return { from, to: from + Math.max(...free) * DAY, lanes: free.length, items: placed };
}
