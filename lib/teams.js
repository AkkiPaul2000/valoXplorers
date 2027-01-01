// Finding a team among all of them, and the order they come in (components/TeamFinder.js).
import { plain } from "./search.js";

export const month = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

export const FEW = 10; // with fewer matches than this in 12 months, a win rate says nothing

const enough = (t) => t.w + t.l >= FEW;
export const winRate = (t) => (t.w + t.l ? t.w / (t.w + t.l) : null);
const ORDER = {
  rating: () => 0, // what every order falls back on
  wins: (a, b) => enough(b) - enough(a) || (winRate(b) ?? -1) - (winRate(a) ?? -1),
  name: (a, b) => a.name.localeCompare(b.name, "en"),
};

// How well words fit a team, 0 being best: its name or tag, how they start, what's in the name; then its players ([id, name]), whose
// ids go into `via`. null when nothing fits.
function fit({ name, tag, players }, words) {
  const own = [name, tag].map(plain);
  if (own.includes(words)) return { level: 0 };
  if (own.some((s) => s.startsWith(words))) return { level: 1 };
  if (own[0].includes(words)) return { level: 2 };
  const via = players.filter(([, player]) => plain(player).includes(words));
  return via.length ? { level: via.some(([, player]) => plain(player).startsWith(words)) ? 3 : 4, via: via.map(([id]) => id) } : null;
}

// The teams that fit the words, all of them without any: [{ team, via }]. The best match first, and those alike in the order asked for.
// In every order the teams that play these days (they have a rank) come before the rest.
export function findTeams(teams, words = "", sort = "rating") {
  return teams
    .map((team) => ({ team, ...(words ? fit(team, words) : { level: 0 }) }))
    .filter((f) => f.level != null)
    .sort((a, b) => a.level - b.level || !a.team.rank - !b.team.rank || ORDER[sort](a.team, b.team) || b.team.rating - a.team.rating);
}
