// Tournaments on a time axis (components/Season.js). VLR's list gives dates without a year ("Sep 24—Oct 18",
// "Oct 18—TBD"), so the status settles it: what's over or running began within the past year, what's upcoming begins
// within the next. Both count from the newest thing the list itself says has happened, so a list saved a while ago still
// reads right. Whatever doesn't fit (no date, or a name with a later year in it) is handed back instead of guessed.
const DAY = 864e5;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// A range the way the site writes it: "Sep 24—Oct 18" → "Sep 24 – Oct 18", "Oct 14—16" → "Oct 14–16".
export const dateRange = (dates) => dates.replace(/\s*[–—]\s*(\d?)/, (_, day) => (day ? `–${day}` : " – "));

// "Sep 24", or "16" with the month of the date before it → [month, day], or null ("TBD").
function read(text = "", month) {
  const [, name, day] = text.match(/^([A-Z][a-z]{2})?[a-z]* ?(\d{1,2})$/) ?? [];
  const m = name ? MONTHS.indexOf(name) : month;
  return day && m >= 0 ? [m, Number(day)] : null;
}

// The last time a day came round up to t, and the first time from t on.
const near = ([m, d], t, back) => {
  const year = new Date(t).getUTCFullYear();
  const at = Date.UTC(year, m, d);
  return back ? (at <= t ? at : Date.UTC(year - 1, m, d)) : at >= t ? at : Date.UTC(year + 1, m, d);
};

// → { from, to, lanes, items: [{ ...event, start, end (ms, or null while open), lane, span (days it takes up) }], unsure }
// The `most` richest tournaments only: up to twenty run at once, far more than a strip can label.
export function season(events, now, most = 14) {
  const dated = events.map((e) => {
    const [a, b] = e.dates.split(/\s*[–—-]\s*/);
    const first = read(a);
    return { e, first, last: b ? read(b, first?.[0]) : first };
  });
  const happened = dated
    .filter((x) => x.first && x.e.status !== "upcoming")
    .map((x) => near((x.e.status === "completed" && x.last) || x.first, now + DAY, true));
  const asOf = happened.length ? Math.max(...happened) : now;
  const placed = dated.map(({ e, first, last }) => {
    if (!first) return e;
    const over = e.status === "completed" && last ? near(last, asOf, true) : null;
    const start = over ? near(first, over, true) : e.status === "upcoming" ? near(first, asOf - 7 * DAY) : near(first, asOf, true);
    const end = over ?? (last && near(last, start));
    const named = Number(e.name.match(/20\d\d/)?.[0] ?? 0);
    return new Date(end ?? start).getUTCFullYear() < named ? e : { ...e, start, end };
  });

  const biggest = placed.sort((x, y) => y.prizeValue - x.prizeValue).slice(0, most);
  const free = []; // the day each lane is free again
  const items = biggest.filter((e) => e.start).sort((x, y) => x.start - y.start);
  if (!items.length) return null;
  const from = items[0].start - 3 * DAY;
  for (const e of items) {
    const at = (e.start - from) / DAY;
    e.days = e.end ? (e.end - e.start) / DAY + 1 : Math.max(0, (asOf - e.start) / DAY) + 14; // open: past the last we know, fading
    e.span = Math.max(e.days, Math.min(26, 4 + e.name.length * 0.74)); // room for its name, at 10px a day
    const lane = free.findIndex((day) => day <= at);
    e.lane = lane < 0 ? free.length : lane;
    free[e.lane] = at + e.span + 1;
  }
  return { from, to: from + Math.max(...free) * DAY, lanes: free.length, items, unsure: biggest.filter((e) => !e.start) };
}
