// Pick'em grading (components/Pickem.js). picks, as saved in the browser: { [match id]: { side: 1 | 2, p, teams, event } },
// where p is the model's chance for team 1 when you made the call, or null if it had none.

// Count how often the model was right as well, and race it? GRID's terms (8.3) want approval in writing before their data is
// used to evaluate a model. Once that's there: true.
export const RACE = false;

// What can be used of the calls and the results in the browser, which may be damaged or edited by hand. An object can't be shown.
const whole = (side, { teams, event }) => (side === 1 || side === 2) && Array.isArray(teams) && ![...teams, event].some((v) => v instanceof Object);
export const readPicks = (saved) => Object.fromEntries(Object.entries(saved).filter(([, p]) => p && whole(p.side, p)));
export const readResults = (saved) => (Array.isArray(saved) ? saved.filter((r) => r && whole(r.winner, r)) : null);

export const favourite = (p) => (p == null ? null : p >= 0.5 ? 1 : 2);

// An upset call backs the side the model has losing.
export const isUpset = ({ side, p }) => p != null && side !== favourite(p);

// The results your record is built on, newest first: the latest ones from the site, then those kept in this browser from
// earlier visits.
export const keep = (picks, results, kept) => [...results.filter((r) => picks[r.id]), ...kept.filter((k) => !results.some((r) => r.id === k.id))];

// Your calls among the finished matches, oldest first, each graded for you and, in a race, for the model.
// results: newest first, [{ id, teams, winner: 1 | 2 }].
export function grade(picks, results, race = RACE) {
  const calls = results
    .filter((r) => picks[r.id])
    .map((r) => {
      const pick = picks[r.id];
      return { ...r, pick, you: pick.side === r.winner, model: !race || pick.p == null ? null : favourite(pick.p) === r.winner };
    })
    .reverse();
  const rated = calls.filter((c) => c.model != null);
  const upsets = calls.filter((c) => isUpset(c.pick));
  const count = (list, who) => list.filter((c) => c[who]).length;
  return {
    calls,
    you: count(calls, "you"),
    model: count(rated, "model"),
    rated: rated.length, // matches the model had a call on: the race is run on these
    lead: count(rated, "you") - count(rated, "model"),
    streak: calls.length - 1 - calls.findLastIndex((c) => !c.you),
    upsets: upsets.length,
    hits: count(upsets, "you"),
  };
}

// What "Share" copies: the record, the last ten matches as dots, yours above the model's, and the link.
export function shareText({ calls, you, model, rated }, url) {
  const dare = `Think you can do better? ${url}`;
  if (!calls.length) return `I've made my picks in the ValoXplorers Pick'em. ${dare}`;
  const vs = rated ? ` (the model is ${model}–${rated - model} on the same matches)` : "";
  const dots = (who) =>
    calls
      .slice(-10)
      .map((c) => (c[who] == null ? "➖" : c[who] ? "🟢" : "⚪"))
      .join("");
  return [
    `I'm ${you}–${calls.length - you} in the ValoXplorers Pick'em${vs}.`,
    `${dots("you")} me${calls.length > 10 ? ", last 10" : ""}`,
    ...(rated ? [`${dots("model")} the model`] : []),
    dare,
  ].join("\n");
}
