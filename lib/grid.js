// Official Valorant esports data: Riot Games Open Access, powered by GRID (https://grid.gg/riot-open-access/). This file
// asks for it, trims it and keeps it in .cache/grid.json. Everything the site shows is worked out from that store
// (lib/data.js), so a visitor never waits for GRID and a match that's over is asked for once.
//
// Two interfaces, one match per request (https://docs.grid.gg):
// - Central Data has the schedule: who plays when, in which tournament. 20 requests a minute.
// - Series State has one match: maps, rounds and what every player did. 180 a minute; live ones run five minutes late.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";

const API = process.env.GRID_URL ?? "https://api-op.grid.gg"; // GRID_URL: a stand-in, for tests
const FILE = `${process.cwd()}/.cache/grid.json`;
const VALORANT = "6"; // GRID's number for the game

const MINUTE = 60000;
const DAY = 1440 * MINUTE;
const HISTORY = 730 * DAY; // GRID keeps at least two years of every game
const LIST_EVERY = 5 * MINUTE;

// One field the key may not have costs the whole answer. Open Access keeps players' photos, countries and real names to itself,
// and matches from before autumn 2026 don't say whether a single map is valid.
const levels = (n) => `id name logoUrl startDate endDate prizePool { amount } ${n > 1 ? `parent { ${levels(n - 1)} }` : ""}`;
export const SCHEDULE = `query Schedule($after: String, $filter: SeriesFilter) {
  allSeries(first: 50, after: $after, filter: $filter, orderBy: StartTimeScheduled, orderDirection: DESC) {
    pageInfo { hasNextPage endCursor }
    edges { node {
      id startTimeScheduled
      format { nameShortened }
      streams { url }
      teams { baseInfo { id name nameShortened logoUrl } }
      tournament { ${levels(5)} }
    } }
  }
}`;
export const RESULT = `query Result($id: ID!) {
  seriesState(id: $id) {
    valid started finished
    teams { id score won }
    draftActions { type sequenceNumber drafter { id } draftable { name } }
    games {
      sequenceNumber started finished
      map { name }
      teams {
        id score
        players { id name kills deaths killAssistsGiven character { name } ... on GamePlayerStateValorant { headshots damageDealt } }
      }
      segments { type sequenceNumber finished teams { id side won players { id kills deaths killAssistsGiven firstKill } } }
    }
  }
}`;

// ---------- Asking ----------

// Requests start this far apart, a little slower than GRID allows.
const PACE = { "central-data": 3100, "live-data-feed/series-state": 350 };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const nextStart = {};

// What GRID has for a question, or null for nothing. It mostly answers 200 and puts what went wrong into "errors". Some errors
// go for every question, the key or too many of them (stop), and some only for one match, which the key may not cover (refused).
// Anything else can be a hiccup, so it's asked once more.
const ask = (...question) =>
  once(...question).catch(async (error) => {
    if (error.stop || error.refused) throw error;
    await sleep(process.env.GRID_URL ? 0 : 20000);
    return once(...question);
  });
async function once(path, query, variables) {
  const wait = (nextStart[path] ?? 0) - Date.now();
  nextStart[path] = Math.max(Date.now(), nextStart[path] ?? 0) + (process.env.GRID_URL ? 0 : PACE[path]);
  if (wait > 0) await sleep(wait);
  const res = await fetch(`${API}/${path}/graphql`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.GRID_API_KEY },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30000),
  });
  const { data, errors } = await res.json().catch(() => ({}));
  const error = errors?.[0];
  const answer = data && Object.values(data)[0];
  if (answer || (data && !error)) return answer;
  const { errorType, errorDetail } = error?.extensions ?? {};
  const type = { 401: "UNAUTHENTICATED", 403: "PERMISSION_DENIED" }[res.status] ?? errorType;
  const refused = !!variables.id && ["PERMISSION_DENIED", "NOT_FOUND", "BAD_REQUEST"].includes(type);
  const key = !refused && ["PERMISSION_DENIED", "UNAUTHENTICATED"].includes(type);
  const calm = [420, 429].includes(res.status) || /CALM|TOO_MANY|THROTTLED/.test(errorDetail);
  const what = key ? "GRID doesn't accept the key in GRID_API_KEY" : error ? `GRID: ${error.message}` : `GRID answered ${res.status}`;
  throw Object.assign(new Error(what), { refused, stop: key || calm });
}

// ---------- Trimming ----------

// GRID sometimes lists a sixth, who has no agent and doesn't play.
const five = (players) => (players.length > 5 ? players.filter((p) => p.character?.name) : players);
const cap = (s = "") => s.charAt(0).toUpperCase() + s.slice(1);
export const agentKey = (name = "") => name.toLowerCase().replace(/[^a-z0-9]/g, ""); // "KAY/O" → "kayo"

// What the site needs of a match. order: its two team ids; scores and rounds are given in that order.
// rounds: who won each and from which side. "A" team 1 attacking, "a" team 1 defending, "B" and "b" the same for team 2.
// kas: rounds with a kill, an assist or survived (GRID doesn't say who was traded).
// GRID calls some of them inaccurate. Such a match counts, marked unsure, once it's over and its maps add up to its score.
export function trim(state, order) {
  if (!(state?.started || state?.finished)) return null;
  const s = shape(state, order);
  if (state.valid) return s;
  const won = (i) => s.games.filter((g) => g.final && g.score[i] > g.score[1 - i]).length;
  return s.winner != null && s.score.every((n, i) => n === won(i)) ? { ...s, unsure: true } : null;
}
function shape(state, order) {
  const at = (teams, id) => teams.find((t) => t.id === id) ?? null;
  const won = order.findIndex((id) => at(state.teams, id)?.won);
  return {
    final: state.finished,
    score: order.map((id) => at(state.teams, id)?.score ?? 0),
    winner: state.finished && won >= 0 ? won : null,
    veto: state.draftActions
      .filter(({ draftable }) => !/^(attacker|defender)$/i.test(draftable.name)) // who starts on which side is in there too
      .sort((a, b) => a.sequenceNumber - b.sequenceNumber)
      .map(({ type, drafter, draftable }) => {
        const team = order.indexOf(drafter.id) + 1;
        return { team, action: /ban/i.test(type) ? "ban" : team ? "pick" : "decider", map: cap(draftable.name) };
      }),
    games: state.games
      .filter((g) => g.started && g.map?.name)
      .sort((a, b) => a.sequenceNumber - b.sequenceNumber)
      .map((g) => {
        const rounds = g.segments.filter((s) => s.type === "round" && s.finished).sort((a, b) => a.sequenceNumber - b.sequenceNumber);
        const per = {};
        for (const p of rounds.flatMap((r) => r.teams.flatMap((t) => t.players))) {
          const sum = (per[p.id] ??= { fk: 0, kas: 0 });
          sum.fk += p.firstKill ? 1 : 0;
          sum.kas += p.kills || p.killAssistsGiven || !p.deaths ? 1 : 0;
        }
        return {
          map: cap(g.map.name),
          final: g.finished,
          score: order.map((id) => at(g.teams, id)?.score ?? 0),
          rounds: rounds
            .map((r) => {
              const i = order.findIndex((id) => at(r.teams, id)?.won);
              return i < 0 ? "" : "aAbB"[2 * i + (/^att/i.test(at(r.teams, order[i]).side) ? 1 : 0)];
            })
            .join(""),
          players: order.flatMap((id, i) =>
            five(at(g.teams, id)?.players ?? []).map((p) => ({
              id: p.id,
              name: p.name,
              side: i,
              agent: agentKey(p.character?.name),
              k: p.kills,
              d: p.deaths,
              a: p.killAssistsGiven,
              hs: p.headshots ?? 0,
              dmg: p.damageDealt ?? 0,
              ...(per[p.id] ?? { fk: 0, kas: 0 }),
            })),
          ),
        };
      }),
  };
}

// ---------- The store ----------

// series: { id: { id, t: start (ms), bo, event, teams: [id, id], stream, state, lost: the last answer was an error } },
// events and teams by id.
// at: when it last had everything there was. Global, because Next gives pages and route handlers a copy of this file each.
const store = (globalThis.gridStore ??= { version: 0, listed: 0, at: null, series: {}, events: {}, teams: {}, failed: null });

// GRID always gives an address, for pictures it doesn't have too.
const picture = (url) => (/generic/i.test(url ?? "") ? null : (url ?? null));

// Where a match belongs, from the tournament down. GRID's names build on each other: league "VCT EMEA", tournament "VCT EMEA -
// Stage 2 2026", stage "VCT EMEA - Stage 2 2026 (Playoffs)", round "VCT EMEA - Stage 2 2026 (Playoffs: Final)". The tournament
// is the first with dates, and mostly has its logo from the league. A stage keeps what it adds: "Playoffs", then "Final".
export function place(tournament) {
  const chain = [];
  for (let e = tournament; e; e = e.parent) chain.unshift(e);
  const top = Math.max(
    0,
    chain.findIndex((e) => e.startDate),
  );
  const root = chain[top];
  let above = "";
  return chain.slice(top).map((e, i, { [i - 1]: parent }) => {
    const rest = e.name.replace(root.name, "").replace(/^[\s(]+|\)$/g, ""); // "Playoffs: Final"
    const own = rest.startsWith(`${above}: `) ? rest.slice(above.length + 2) : rest;
    const name = own === above ? "" : cap(own.replace("_", " ")); // "Playoffs: Playoffs" is one thing
    above = rest;
    return {
      id: e.id,
      // "Champions - Champions Paris" → "Champions Paris"
      name: i ? name : e.name.replace(/^(?:.* )?(.+) - (?=\1\b)/, "").replace(" - ", " "),
      logo: i ? null : (picture(e.logoUrl) ?? picture(chain[top - 1]?.logoUrl)),
      start: e.startDate,
      end: e.endDate,
      prize: Number(e.prizePool?.amount) || 0,
      parent: parent?.id ?? null,
    };
  });
}

function keep(node) {
  for (const e of place(node.tournament)) store.events[e.id] = e;
  const old = store.series[node.id];
  const t = Date.parse(node.startTimeScheduled);
  const ids = node.teams.map(({ baseInfo }) => baseInfo.id);
  const same = old?.teams.toSorted().join() === ids.toSorted().join();
  for (const { baseInfo: t } of node.teams) store.teams[t.id] = { id: t.id, name: t.name, tag: t.nameShortened || t.name, logo: picture(t.logoUrl) };
  store.series[node.id] = {
    ...old,
    ...(old && (!same || old.t !== t) && { done: false, next: 0 }), // moved, or other teams: look again
    id: node.id,
    t,
    bo: Number(node.format.nameShortened.match(/\d/)?.[0]) || 3,
    event: node.tournament.id,
    teams: same ? old.teams : ids, // scores and rounds are kept in this order
    stream: node.streams[0]?.url ?? null,
  };
  if (!same) delete store.series[node.id].state;
}

// The schedule, latest first: two years of it once, then only what's ahead and the last two days, where matches still
// move or vanish.
async function list() {
  const began = Date.now();
  const from = store.listed ? store.listed - 2 * DAY : began - HISTORY;
  const seen = new Set();
  const filter = { titleIds: { in: [VALORANT] }, types: ["ESPORTS"], startTimeScheduled: { gte: new Date(from).toISOString() } };
  for (let after = null; ;) {
    const allSeries = await ask("central-data", SCHEDULE, { after, filter });
    for (const { node } of allSeries.edges) {
      keep(node);
      seen.add(node.id);
    }
    store.version += 1;
    if (!allSeries.pageInfo.hasNextPage) break;
    after = allSeries.pageInfo.endCursor;
  }
  const all = Object.values(store.series);
  if (!seen.size && all.some((s) => s.t >= from)) throw new Error("GRID sent an empty schedule");
  for (const s of all) if (s.t < began - HISTORY || (s.t >= from && !seen.has(s.id))) delete store.series[s.id];
  store.listed = began;
}

const due = (now = Date.now()) =>
  Object.values(store.series)
    .filter((s) => !s.done && s.teams.length === 2 && s.t <= now && now >= (s.next ?? 0))
    .sort((a, b) => b.t - a.t);

// One match. A live one is asked for again every minute, and a finished one every day for three days, as GRID corrects some of
// them later. Then it's settled, whatever there is.
async function result(s) {
  const state = trim(await ask("live-data-feed/series-state", RESULT, { id: s.id }), s.teams);
  const now = Date.now();
  const age = now - s.t;
  s.done = age > 3 * DAY;
  s.next = now + (state?.final ? DAY : age > DAY / 2 ? DAY / 4 : state ? 0.9 * MINUTE : 5 * MINUTE); // looked at once a minute
  s.state = state ?? s.state;
}

export async function save() {
  await mkdir(FILE.replace(/\/[^/]+$/, ""), { recursive: true });
  const { listed, at, series, events, teams } = store;
  const temp = `${FILE}.${process.pid}`; // sync can run beside the server
  await writeFile(temp, JSON.stringify({ listed, at, series, events, teams }));
  await rename(temp, FILE);
  store.saved = Date.now();
}

// Everything there is to know right now: the schedule when it's five minutes old, then every match that's due. The first
// time that's two years of them, newest first, which takes half an hour.
export async function refresh() {
  // Checked here, because an error about a key with a line break in it would quote the key.
  if (!/^[!-~]+$/.test(process.env.GRID_API_KEY ?? "")) throw new Error("GRID_API_KEY is missing, or has a space or line break in it");
  await open();
  let late = null; // without a new schedule, the matches it had can still be asked for
  let heard = false; // from GRID, this time
  let lost = null;
  for (let bad = 0; ;) {
    const old = !late && Date.now() - store.listed > LIST_EVERY;
    if (old)
      await list().then(
        () => (heard = true),
        (error) => {
          if (error.stop) throw error;
          late = error;
        },
      );
    const some = due().slice(0, 100);
    if (!old && !some.length) break;
    let down = null;
    const queue = some.values();
    const worker = async () => {
      for (const s of queue) {
        const error = await result(s).then(
          () => null,
          (e) => e,
        );
        s.lost = error ? true : undefined;
        if (error && !error.refused) lost = error;
        else heard = true;
        bad = error && !error.refused ? bad + 1 : 0;
        if (error?.stop || bad > 2) down ??= error;
        if (down) return;
        // One match doesn't hold up the rest: it's asked for again later, and one the key doesn't cover much later.
        if (error) s.next = Date.now() + (Date.now() - s.t < DAY / 2 ? MINUTE : DAY / 4) * (error.refused ? 10 : 1);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker)); // an answer takes a second, and three a second are allowed
    store.version += 1;
    if (some.length > 20 || Date.now() - (store.saved ?? 0) > 30 * MINUTE) await save(); // seldom: the file is many MB
    if (down) throw down;
  }
  if (late || (lost && !heard)) throw late ?? lost; // nothing new, so what's there gets older
  const first = !store.at;
  store.at = Date.now();
  if (first) await save();
}

// ---------- Reading ----------

const open = () =>
  (store.opened ??= readFile(FILE, "utf8")
    .then(JSON.parse)
    .then(
      (saved) => Object.assign(store, saved, { version: 1 }),
      () => {}, // no file yet, or a broken one
    ));

// Keeps the store fresh for as long as the server runs (instrumentation.js), whether anyone visits or not. It can't be
// done from a page: Next would cache the requests along with it. Builds and the copy on GitHub Pages only read the file.
export function start() {
  const tick = () => {
    store.running ??= refresh()
      .then(() => (store.failed = null))
      .catch((error) => {
        if (store.failed !== error.message) console.warn(error.message);
        store.failed = error.message;
      })
      .finally(() => (store.running = null));
  };
  store.timer ??= setInterval(tick, MINUTE);
  tick();
}

// The store as it is. Right after a first start there's nothing in it yet: a page waits a few seconds for the schedule.
export async function ready() {
  await open();
  for (let i = 0; i < 50 && !store.version && store.running; i += 1) await sleep(200);
  return store;
}
