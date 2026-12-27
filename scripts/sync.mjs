// Brings .cache/grid.json up to date with GRID and says what's in it, in numbers only: npm run sync
// The app does this by itself while it runs (instrumentation.js). This is for GitHub, before the copy is made there, and
// for a first look at what a key gives you.
import { refresh, save } from "../lib/grid.js";

const store = globalThis.gridStore;
const all = () => Object.values(store.series);
const over = () => all().filter((s) => s.state?.final);
const progress = setInterval(() => console.log(`${all().length} matches on the schedule so far, ${over().length} results`), 60000);
const fail = (why) => {
  console.log(`::error title=No new matches::${why}`);
  process.exitCode = 1;
};
for (let tries = 10, before = 0; ;) {
  const error = await refresh().then(
    () => null,
    (error) => error,
  );
  if (!error) break;
  // Ten tries without a new result. A key that isn't accepted now won't be in a minute either.
  tries = /GRID_API_KEY/.test(error.message) ? 0 : over().length > before ? 10 : tries - 1;
  before = over().length;
  if (tries < 1) {
    fail(error.message);
    break;
  }
  console.log(`${error.message}. Going on in a minute.`);
  await new Promise((resolve) => setTimeout(resolve, 60000));
}
clearInterval(progress);
if (store.version) await save(); // what there is so far, so the next run goes on from there
// Too many holes, in all of it or lately, and the copy from before is the better one.
for (const list of [all(), all().filter((s) => s.t > Date.now() - 60 * 864e5)]) {
  const lost = list.filter((s) => s.lost).length;
  if (lost > Math.max(5, list.length / 20)) fail(`GRID gave no answer about ${lost} of ${list.length} matches`);
}

const times = all().map((s) => s.t);
const month = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric" });
const people = new Set(over().flatMap((s) => s.state.games.flatMap((g) => g.players.map((p) => p.id))));
const without = (what, has) => `${over().filter((s) => !has(s)).length} without ${what}`;
if (times.length)
  console.log(
    [
      `${times.length} matches from ${month(times.reduce((a, b) => Math.min(a, b)))} to ${month(times.reduce((a, b) => Math.max(a, b)))}`,
      `${over().length} with a result (${without("maps", (s) => s.state.games.length)}, ${without("a veto", (s) => s.state.veto.length)}, ${without("rounds", (s) => s.state.games.every((g) => g.rounds))})`,
      `${Object.values(store.events).filter((e) => !e.parent).length} tournaments, ${Object.keys(store.teams).length} teams, ${people.size} players`,
    ].join("\n"),
  );
