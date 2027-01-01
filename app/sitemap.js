import { getClubs, getEvents, getPlayers, getResults, getUpcoming, known } from "@/lib/data";
import { absolute } from "@/lib/site";

// Every page worth finding: the sections, matches coming up and just played, running and upcoming tournaments, the teams
// that still play and the 150 best pros.
export default async function sitemap() {
  const [upcoming, results, events, teams, players] = await Promise.all([getUpcoming(), getResults(), getEvents(), getClubs(), getPlayers()]);
  const now = new Date();
  const page = (path, changeFrequency, priority, lastModified) => ({ url: absolute(path), changeFrequency, priority, ...(lastModified && { lastModified }) });
  return [
    page("/", "hourly", 1, now),
    ...["/matches", "/pickem", "/news"].map((path) => page(path, "hourly", 0.9, now)),
    ...["/results", "/events", "/rankings", "/teams", "/players"].map((path) => page(path, "daily", 0.8, now)),
    page("/model", "monthly", 0.4),
    ...upcoming.filter(known).map((m) => page(`/match/${m.id}`, "hourly", 0.8)),
    ...results.map((m) => page(`/match/${m.id}`, "weekly", 0.5)),
    ...events.filter((e) => e.status !== "completed").map((e) => page(`/event/${e.id}`, "daily", 0.7)),
    ...teams.filter((t) => t.rank).map((t) => page(`/team/${t.id}`, "weekly", 0.6)),
    ...players
      .toSorted((a, b) => b.rolePct - a.rolePct)
      .slice(0, 150)
      .map((p) => page(`/player/${p.id}`, "weekly", 0.5)),
  ];
}
