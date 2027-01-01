// What visitors make of it themselves: their own top ten beside our rating (components/MyRanking.js), and who they think wins a
// tournament (components/CupCalls.js). Both are kept in the browser, where they can get damaged or edited by hand, so what comes back is
// checked before it's used. Pure.
import { plain } from "./search.js";

// ---------- Your top ten ----------
// list: [{ id, name }], best first. The name is for the day we no longer have the team.

export const PLACES = 10;

// What can be used of a saved list. null: there is none, so the page shows ours to start from.
export function readList(saved) {
  if (!Array.isArray(saved)) return null;
  const teams = saved.filter((t) => typeof t?.id === "string" && typeof t.name === "string");
  return [...new Map(teams.map(({ id, name }) => [id, { id, name }])).values()].slice(0, PLACES);
}

// to: the index it should have; past either end means first or last.
export function move(list, id, to) {
  const from = list.findIndex((t) => t.id === id);
  return from < 0 ? list : list.toSpliced(from, 1).toSpliced(Math.max(0, to), 0, list[from]);
}

// A new team comes last. When all places are taken, that's instead of the one who was last.
export const add = (list, { id, name }) => (list.some((t) => t.id === id) ? list : [...list.slice(0, PLACES - 1), { id, name }]);

export const remove = (list, id) => list.filter((t) => t.id !== id);

// The list with what we know of each team, and what our rating makes of it. ours: its place among these teams by rating (those level on
// rating stay in your order). off: how many places higher you have it, or lower when it's below zero. Both are null for a team we no longer
// have, and it doesn't count in the places of the others.
export function compare(list, teams) {
  const rows = list.map((t) => ({ ...t, ...teams.find((x) => x.id === t.id) }));
  const rated = rows.filter((t) => t.rating != null);
  const ours = rated.toSorted((a, b) => b.rating - a.rating);
  return rows.map((t) => (t.rating == null ? { ...t, ours: null, off: null } : { ...t, ours: ours.indexOf(t) + 1, off: ours.indexOf(t) - rated.indexOf(t) }));
}

// Take any two teams from the list: how often do you and the rating have the same one ahead? Teams level on rating don't count.
export function agreement(rows) {
  const pairs = rows.flatMap((a, i) => rows.slice(i + 1).map((b) => a.rating - b.rating)).filter(Boolean); // NaN for a team without a rating
  const same = pairs.filter((lead) => lead > 0).length;
  return { same, pairs: pairs.length, share: pairs.length ? same / pairs.length : null };
}

export const listText = (rows, url) =>
  [`My Valorant top ${rows.length}:`, ...rows.map((t, i) => `${i + 1}. ${t.name}`), `Make your own: ${url}`].join("\n");

// ---------- Who wins a tournament ----------
// calls: { [tournament]: { cup, start, id, name, tag } }: the tournament's name and first day, then the team. That's all there is to show
// once the tournament is over, because the page only gets the ones that are on or ahead. id: null for a team we had no matches of.

export function readCalls(saved) {
  const text = (v) => typeof v === "string";
  return Object.fromEntries(
    Object.entries(saved ?? {})
      .filter(([cup, c]) => /^\d+$/.test(cup) && text(c?.cup) && text(c.name))
      .map(([cup, c]) => [
        cup,
        { cup: c.cup, start: Number(c.start) || 0, id: text(c.id) ? c.id : null, name: c.name, tag: text(c.tag) ? c.tag : c.name },
      ]),
  );
}

export const callOf = (cup, { id, name, tag }) => ({ cup: cup.name, start: cup.start, id, name, tag });

// Calls close when the tournament starts, also on a page that has been open since before.
export const closed = ({ status, start }, now) => status !== "upcoming" || start <= now;

// The same team? By id, or by name when one of them has none.
export const same = (a, b) => (a.id && b.id ? a.id === b.id : plain(a.name) === plain(b.name));

// Every call with how it turned out, the latest tournament first. on: it's ahead or being played. won: who took it, null when it isn't over
// or can't be told. right: null just as long. open, won: see cups in lib/stats.js.
export function gradeCups(calls, { open, won }) {
  const list = Object.entries(calls)
    .map(([cup, call]) => {
      const winner = won[cup] ?? null;
      return { key: cup, ...call, won: winner, right: winner && same(call, winner), on: !winner && open.some((c) => c.id === cup) };
    })
    .sort((a, b) => b.start - a.start);
  return { list, over: list.filter((c) => c.won).length, right: list.filter((c) => c.right).length };
}
