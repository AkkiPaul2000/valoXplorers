import { getEvents, getPlayers, getRankings, getResults, getUpcoming, safe } from "@/lib/data";
import { absolute } from "@/lib/site";

export const revalidate = 3600;

// Every page worth finding: the sections, matches coming up and just played, running and upcoming
// tournaments, ranked teams and the 150 best pros. Built from lists the site already caches, so it
// costs VLR nothing extra; detail pages a crawler opens are fetched and cached like any visit.
export default async function sitemap() {
  const [upcoming, results, events, teams, players] = await Promise.all([
    safe(getUpcoming(), []),
    safe(getResults(), []),
    safe(getEvents(), []),
    safe(getRankings(), []),
    safe(getPlayers(), []),
  ]);
  const now = new Date();
  const urls = new Map();
  const add = (path, changeFrequency, priority, lastModified) => {
    if (!urls.has(path)) urls.set(path, { url: absolute(path), changeFrequency, priority, ...(lastModified && { lastModified }) });
  };
  add("/", "hourly", 1, now);
  for (const path of ["/matches", "/betting", "/pickem"]) add(path, "hourly", 0.9, now);
  for (const path of ["/results", "/events", "/news", "/rankings", "/players"]) add(path, "daily", 0.8, now);
  add("/model", "weekly", 0.4);
  for (const m of upcoming) if (m.id) add(`/match/${m.id}`, "hourly", 0.8);
  for (const m of results) if (m.id) add(`/match/${m.id}`, "weekly", 0.5);
  for (const e of events) if (e.id && e.status !== "completed") add(`/event/${e.id}`, "daily", 0.7);
  for (const t of teams) if (t.id) add(`/team/${t.id}`, "weekly", 0.6);
  const best = [...players].sort((a, b) => (b.rolePct ?? 0) - (a.rolePct ?? 0)).slice(0, 150);
  for (const p of best) add(`/player/${p.id}`, "weekly", 0.5);
  return [...urls.values()];
}
