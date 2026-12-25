// Cached data access for the pages. Parsed results are cached (not raw HTML), so VLR is only asked when a copy may be
// out of date (the rules are in vlr.js) and pages don't re-parse per request. React's cache() also shares in-flight
// calls within a render, so a cold home page doesn't fetch the same team once per match card.
import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import * as vlr from "./vlr";
import * as liquipedia from "./liquipedia";
import { CORE, backtest, coreProb, eloLogit, fairProb, isRanked, marketProb, momentum, poolMarket, predict, scorePredictions, scoreRoles } from "./model";
import { decide, startedOver } from "./decision";
import { bestPrices, bettingBacktest, ev } from "./betting";
import { bracketGraph, eliminated, simulate } from "./bracket";

const MIN = 60;
const DAY = 864e5;
export const ELITE = 1850; // both sides at or above this Elo: the matchups rating alone can't separate
const BUILDING = process.env.NEXT_PHASE === "phase-production-build";
const LONGEST = BUILDING ? 120000 : 30000; // how far into a render (ms) a page stops waiting for data it has no copy of
const LATE = Symbol("late");
const wait = (ms, value) => new Promise((resolve) => setTimeout(resolve, ms, value));
const startedAt = cache(() => Date.now()); // when this render began

const asking = new AsyncLocalStorage(); // inside a cached function: the render it is working for
// One load per entry at a time, however many renders want it. Global, because Next gives pages and route handlers a
// copy of this file each.
const loading = (globalThis.vlrLoading ??= new Map());

// Caches what fn returns for `limit` seconds, or for as long as limit(copy, ...args) gives the stored copy. It is
// unstable_cache with two changes:
// - Called inside another cached function, unstable_cache skips its cache and runs again, so refreshing one list used
//   to download everything behind it. Here an inner call steps back out into the render that asked and uses its own
//   copy; when that is out of date it waits for the new one, so nothing old is built into a new result.
// - A page waits `patience` ms for a refresh, then takes the older copy while the refresh finishes behind it.
// The key names the stored copy. When what fn returns changes, in shape or because a parser was fixed, change the key too,
// or a deploy goes on serving the old copies until they run out (a month for a finished match).
function cached(fn, key, limit, patience = 5000) {
  const load = (...args) => {
    const id = key + JSON.stringify(args);
    if (!loading.has(id))
      loading.set(
        id,
        fn(...args).finally(() => loading.delete(id)),
      );
    return loading.get(id);
  };
  // The stored copy if it's younger than `seconds` (false: of any age), else what make() gives, which is then stored.
  const read = (render, seconds, make, args) =>
    render(() =>
      asking.run(
        render,
        // Next names the copy after this text too, which every bundle and build minifies its own way: without a fixed one
        // the sitemap and the share images download everything again, and so does the next deploy.
        unstable_cache(
          Object.assign((...a) => make(...a), { toString: () => key }),
          [key],
          { revalidate: seconds },
        ),
        ...args,
      ),
    );

  async function newest(render, args) {
    let made; // the load this call needed, if any
    const make = (...a) => (made = load(...a));
    let seconds = limit;
    if (typeof limit === "function") {
      const copy = await read(render, false, make, args);
      if (made) return copy; // there was none, so this one is new (and may not be readable yet: Next stores it behind us)
      try {
        seconds = await limit(copy, ...args);
      } catch {
        seconds = 1; // an older version's copy that this one can't read: load it again
      }
    }
    if (BUILDING) seconds = Math.max(seconds, Math.ceil(process.uptime())); // what this build loaded is good for all of it
    const copy = await read(render, seconds, make, args);
    if (made) return made.catch(() => copy); // a page rendered on demand gets the old copy from Next while the load runs
    return copy ?? read(render, false, make, args); // Next gives nothing for a copy this same render loaded and outlived
  }

  const stored = (render, args) => read(render, false, () => Promise.reject(LATE), args); // of any age; rejects if there is none

  const forPage = cache(async (...args) => {
    const giveUpAt = startedAt() + LONGEST; // shared by everything this render waits for
    const render = AsyncLocalStorage.snapshot();
    const value = newest(render, args);
    const quick = await Promise.race([value, wait(patience, LATE)]);
    if (quick !== LATE) return quick;
    keep(value);
    const older = await stored(render, args).catch(() => LATE);
    if (older !== LATE) return older;
    const last = await Promise.race([value, wait(giveUpAt - Date.now(), LATE)]);
    if (last === LATE) throw new Error(`still loading (${key})`);
    return last;
  });
  return Object.assign((...args) => (asking.getStore() ? newest(asking.getStore(), args) : forPage(...args)), {
    stored: (...args) => stored(asking.getStore() ?? AsyncLocalStorage.snapshot(), args), // never asks VLR
  });
}

// Lets a promise finish after the response: serverless hosts (Vercel) otherwise freeze it half-done. Not in a build,
// where Next holds the page until it has finished, and gives up on the build when that takes too long.
function keep(promise) {
  const settled = promise.catch(() => {});
  if (BUILDING) return;
  try {
    after(() => settled);
  } catch {} // outside a request (a script): nothing to keep alive
}

// VLR going down — or refusing us after heavy use — shouldn't take a page down, so sections fall back to
// an empty state instead. Data that loaded once keeps being served from the cache while VLR is away, so
// the fallback only shows on a cold cache.
export const safe = (promise, fallback) =>
  promise.catch((error) => {
    console.warn(`VLR unavailable: ${error.message}`);
    return fallback;
  });

// For data that's nearly always cached but slow to build cold (64 VLR team pages): wait up to `ms`, then go on without
// it. A page drawn that way is good for 10 seconds instead of minutes, so the next visits get it with the data. (Next
// keeps a page no longer than the shortest-lived copy it was drawn with.)
const brief = unstable_cache(async () => null, ["brief"], { revalidate: 10 });
export async function soon(promise, ms, fallback) {
  keep(promise);
  const value = await Promise.race([promise.catch(() => fallback), wait(ms, LATE)]);
  if (value !== LATE) return value;
  await brief();
  return fallback;
}

const PASS = 300; // patience for what the 64-team pass feeds: its refresh can take minutes, so pages show the older copy

export const getUpcoming = cached(vlr.getUpcoming, "upcoming", (list) => vlr.listLimit(list, MIN, 5 * MIN));
export const getResults = cached(vlr.getResults, "results", 5 * MIN);
export const getMatch = cached(vlr.getMatch, "match", (match) => vlr.matchLimit(match));
export const getRankings = cached(vlr.getRankings, "rankings", 30 * MIN);
const latest = () => getResults().catch(() => []);
const teamPage = cached(vlr.getTeam, "team", async (team) => vlr.teamLimit(team, await getRankings().catch(() => []), await latest()));
export const getTeamMatches = cached(vlr.getTeamMatches, "team-matches", async (series, id) =>
  vlr.seriesLimit(await teamPage(id).catch(() => null), series, await latest()),
);
export const getPlayers = cached(async () => scoreRoles(await vlr.getPlayerStats()), "players", 360 * MIN);
const playerPage = cached(vlr.getPlayer, "player", 60 * MIN);
export const getEvents = cached(vlr.getEvents, "events", 30 * MIN);
export const getEvent = cached(vlr.getEvent, "event", (event) => vlr.eventLimit(event));
export const getEventMatches = cached(vlr.getEventMatches, "event-matches", (list) => vlr.listLimit(list, 5 * MIN, 60 * MIN));
export const getNews = cached(vlr.getNews, "news", 15 * MIN);
export const getArticleCover = cached(vlr.getArticleCover, "cover", 30 * 1440 * MIN);
export const getTournamentInfo = cached(liquipedia.getTournamentInfo, "lp-tournament", 1440 * MIN);

// Some rosters carry an uploaded grey silhouette (~1.5 KB) where a photo should be; real photos run to
// tens of KB. owcdn (VLR's image CDN, on CloudFront) never changes a file, so each URL is checked once a
// month, and a photo that fails the check means the agent face shows instead.
const isPhoto = cached(
  async (url) => {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`Photo check got ${res.status}`);
    return Number(res.headers.get("content-length")) > 4000;
  },
  "is-photo",
  30 * 1440 * MIN,
);
const realPhoto = async (url) => (url && (await isPhoto(url).catch(() => true)) ? url : null);
const withPhotos = (people) => Promise.all(people.map(async (p) => ({ ...p, photo: await realPhoto(p.photo) })));

export async function getTeam(id) {
  const team = await teamPage(id);
  return team && { ...team, players: await withPhotos(team.players) };
}
export const getPlayerProfile = cache(async (id) => {
  const player = await playerPage(id);
  return player && { ...player, photo: await realPhoto(player.photo) };
});

// Agent portraits, signature colours and map art from valorant-api.com, a community mirror of Riot's
// game assets. Every image that uses it has a fallback, so pages still render if it's down.
export const getGameAssets = cached(
  async () => {
    const get = async (path) => (await fetch(`https://valorant-api.com/v1/${path}`, { signal: AbortSignal.timeout(20000) })).json();
    const [agents, maps] = await Promise.all([get("agents?isPlayableCharacter=true"), get("maps")]);
    const key = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
    return {
      agents: Object.fromEntries(
        agents.data.map((a) => [
          key(a.displayName),
          { name: a.displayName, portrait: a.fullPortrait, icon: a.displayIcon, colors: a.backgroundGradientColors.map((c) => `#${c.slice(0, 6)}`) },
        ]),
      ),
      maps: Object.fromEntries(maps.data.map((m) => [m.displayName, { splash: m.splash, strip: m.listViewIcon }])),
    };
  },
  "game-assets",
  7 * 1440 * MIN,
);
export const noAssets = { agents: {}, maps: {} };

// What a player card needs: stats, the main agent's art and, when known, photo and team logo.
export function toCard(p, assets = noAssets, photos = {}) {
  const art = assets.agents[p.agents?.[0]?.agent];
  const known = photos[p.id];
  return {
    id: p.id,
    name: p.name,
    team: p.team,
    teamName: known?.teamName ?? null,
    teamLogo: known?.teamLogo ?? null,
    photo: p.photo ?? known?.photo ?? null,
    role: p.role,
    rolePct: p.rolePct ?? null,
    ...Object.fromEntries(["rating", "acs", "kd", "kast", "adr", "kpr", "apr", "fkpr", "fdpr", "clp", "hs", "rounds"].map((k) => [k, p[k] ?? null])),
    agents: p.agents?.slice(0, 3) ?? [],
    art: art ? { portrait: art.portrait, colors: art.colors } : null,
  };
}

const norm = (name = "") => name.toLowerCase().replace(/[^a-z0-9]/g, "");

// One pass an hour over the 64 best-rated teams' pages (GC and collegiate aside) feeds both the photo index and the
// backtest. It costs VLR the rankings plus the teams that have played since (each page is also read once a day), one
// page at a time so a visitor's page never queues behind them. A few pages failing is fine; most of them failing (VLR
// refusing us) throws, so a thin result never replaces a good cached one. A build makes do with the copy it finds: it
// would hold up every deploy, and what a build loads is thrown away on Vercel.
// photos: photo, full team name and logo per player (VLR's stats table only has a tag). rows: the last three
// years of those teams' rated matches, once each, with both sides' Elo from before it, so whatever is graded
// on them uses only what was known before each match. (Older ones don't help the fit, and Next won't cache
// an entry over 2 MB.) others: teams VLR's lists leave out, with their Elo after the last match one of these teams played
// against them. For listed teams last met within 120 days that was within 35 points of the real one 9 times in 10.
const tracked = cached(
  async () => {
    if (BUILDING) throw new Error("the 64-team pass is left to the running site");
    const main = (await getRankings()).filter((t) => !/^(GC|Collegiate)$/.test(t.region));
    const ranked = new Set(main.map((t) => norm(t.name)));
    const best = main.sort((a, b) => b.rating - a.rating).slice(0, 64);
    const teams = [];
    for (const t of best) {
      const team = await getTeam(t.id).catch(() => null);
      if (team) teams.push(team);
    }
    if (teams.length < best.length / 2) throw new Error(`Only ${teams.length} of ${best.length} team pages loaded`);
    const rows = new Map();
    const others = {};
    for (const t of teams) {
      for (const h of t.histories.flat()) {
        if (!h.matchId || rows.has(h.matchId) || !h.rating || !h.oppRating || h.date < Date.now() - 3 * 365 * DAY) continue;
        const opponent = norm(h.opponent);
        if (!ranked.has(opponent) && h.date > Date.now() - 120 * DAY && !(others[opponent]?.seen > h.date))
          others[opponent] = { rating: h.oppRating - h.delta, rank: null, seen: h.date };
        rows.set(h.matchId, {
          id: h.matchId,
          date: h.date,
          teams: [t.name, h.opponent],
          event: h.event,
          y: h.win ? 1 : 0,
          x: Math.round(eloLogit(h.rating, h.oppRating) * 1e4) / 1e4,
          gap: h.rating - h.oppRating,
          r1: true,
          r2: ranked.has(opponent),
          elite: Math.min(h.rating, h.oppRating) >= ELITE,
        });
      }
    }
    return {
      teams: teams.length,
      others,
      rows: [...rows.values()],
      photos: Object.fromEntries(teams.flatMap((t) => t.players.map((p) => [p.id, { photo: p.photo, teamId: t.id, teamName: t.name, teamLogo: t.logo }]))),
    };
  },
  "tracked-3",
  60 * MIN,
);

export const getPhotoIndex = cached(async () => (await tracked()).photos, "photo-index-2", 60 * MIN, PASS);

// Leak-free backtest of the rating core on that history, refitted every hour as results come in.
export const getTrackRecord = cached(
  async () => {
    const { teams, others, rows } = await tracked();
    if (rows.length < 300) throw new Error("Not enough rating history to backtest");
    return { ...backtest(rows), teams, others, matches: rows.length, fittedAt: Date.now() };
  },
  "track-record-5",
  60 * MIN,
  PASS,
);

// ponytail: VLR's four books ran 6–8% margins on two-way markets when this was written; re-measure if
// the betting backtest starts to matter.
const MARGIN = 0.07;

// The rating model against bookmakers on those of the 200 latest matches between ranked teams that VLR has prices for.
// VLR keeps only the winner's pre-match price, so the loser's comes from the books' typical margin.
// Finished matches are kept for a month, so a refresh only fetches those played since.
export const getMarketRecord = cached(
  async () => {
    const [{ rows }, record] = await Promise.all([tracked(), getTrackRecord()]);
    const recent = rows
      .filter((r) => r.r2)
      .sort((a, b) => b.date - a.date)
      .slice(0, 200);
    const pages = [];
    for (const r of recent) pages.push(await getMatch(r.id).catch(() => null)); // one at a time, like the pass
    const priced = recent.flatMap((r, i) => {
      const closing = pages[i]?.closing ?? [];
      if (!closing.length) return [];
      const won = closing.reduce((s, c) => s + c.odds, 0) / closing.length;
      const lost = 1 / (1 + MARGIN - 1 / won);
      return [{ date: r.date, y: r.y, p: coreProb(r.x, record.core), odds: r.y ? [won, lost] : [lost, won] }];
    });
    if (priced.length < 10) throw new Error(`Only ${priced.length} recent matches have prices`);
    const ours = priced.map((r) => ({ ...r, p: poolMarket(r.p, fairProb(r.odds)) }));
    const score = (p) => scorePredictions(priced.map((r) => ({ p: p(r), y: r.y })));
    return {
      n: priced.length,
      from: Math.min(...priced.map((r) => r.date)),
      to: Math.max(...priced.map((r) => r.date)),
      margin: MARGIN,
      model: score((r) => r.p),
      market: score((r) => fairProb(r.odds)),
      // What the desk and board recommend from (the model pooled with the books), and the model alone.
      ours: bettingBacktest(ours),
      raw: bettingBacktest(priced),
      calls: ours.map((r) => [Math.round(r.p * 1000) / 1000, r.y, true]), // like the backtest's, for judging calls with prices in them
    };
  },
  "market-record-4",
  60 * MIN,
  PASS,
);

// Odds for match lists (schedules, home cards, Pick'em) without a request per match: VLR's rankings carry the Elo and
// logo of each region's top 10, and the pass above saw the Elo of most teams they leave out. A full analysis costs ~5
// VLR pages per match, so a list of 40 matches would be 200 requests; only a match's own page runs the whole model.
export const getQuickOdds = cache(async () => {
  const [rankings, record] = await Promise.all([getRankings().catch(() => []), soon(getTrackRecord(), 1500, null)]);
  const byName = new Map(rankings.toReversed().map((t) => [norm(t.name), t])); // in two lists, the first one counts: its region's, not Collegiate
  const core = record?.core ?? CORE;
  return {
    core,
    calls: record?.calls ?? [],
    team: (name) => byName.get(norm(name)) ?? record?.others[norm(name)] ?? null,
    prob: (a, b) => (a?.rating && b?.rating ? coreProb(eloLogit(a.rating, b.rating), core, isRanked(a), isRanked(b)) : null),
  };
});

export const known = (m) => m.teams.length === 2 && m.teams.every((t) => t.name && t.name !== "TBD"); // both teams
export const isLive = (m) => /live/i.test(m.status);
const schedule = cache(async () => (await getUpcoming()).filter((m) => known(m) && !isLive(m))); // soonest first

const pricesOf = ({ time, teams, odds, books }) => ({ time, teams, odds, books }); // what withPrices needs of a match page

// Those of these matches that have bookmaker prices, each priced like the match page does (rating model pooled with the
// books' consensus) but with the rating model alone, so it costs one VLR page per match, for its prices.
async function withPrices(matches, load) {
  const [q, ...pages] = await Promise.all([getQuickOdds(), ...matches.map((m) => load(m.id).catch(() => null))]);
  return matches.flatMap((m, i) => {
    const page = pages[i];
    if (!page?.books.length || page.teams.length < 2) return []; // no team ids: VLR's header may have changed
    const rated = m.teams.map((t) => q.team(t.name));
    const model = q.prob(...rated);
    const market = marketProb(page.odds);
    const p = model == null ? market : poolMarket(model, market);
    const best = bestPrices(page.books);
    return [
      {
        id: m.id,
        eta: m.eta,
        event: m.event,
        series: m.series,
        time: page.time,
        teams: page.teams.map((t, j) => ({ id: t.id, name: t.name, logo: t.logo ?? rated[j]?.logo ?? null })),
        books: page.books,
        best,
        market,
        model,
        p,
        ev: [ev(p, best[0].odds), ev(1 - p, best[1].odds)],
      },
    ];
  });
}

// The value board: the next 10 matches. The home page gives it 1.5 seconds, so it reads the same copies as getMatch with
// less patience.
const boardMatch = cached(vlr.getMatch, "match", (match) => vlr.matchLimit(match), 1000);
export const getBoard = cache(async () =>
  withPrices((await schedule()).slice(0, 10), async (id) => {
    keep(lastOdds(id)); // for when it's being played
    const match = await boardMatch(id);
    return match?.state === "live" ? lastOdds.stored(id) : match; // the schedule can be a minute behind
  }),
);
const liveBoard = async () => withPrices((await getUpcoming()).filter(isLive), lastOdds.stored);

// All of them, for lists. Beyond the first 10 prices move slowly, so a copy is good for an eighth of the time left (3 hours at
// least). Read one page at a time, like the 64-team pass, so a visitor's page never queues behind fifty of them.
const listMatch = cached(vlr.getMatch, "match", (match) => Math.max(180 * MIN, vlr.matchLimit(match), ((match?.time ?? 0) - Date.now()) / 8000));
const listPrices = cached(
  async () => {
    const pages = {};
    for (const { id } of await schedule()) {
      const match = await listMatch(id).catch(() => null);
      if (match?.state === "upcoming" && match.books.length) pages[id] = pricesOf(match);
    }
    return pages;
  },
  "list-prices",
  10 * MIN,
  PASS,
);
async function listBoard() {
  if (BUILDING) return []; // the running site reads them
  const pages = await listPrices();
  return withPrices(await schedule(), async (id) => pages[id]);
}

// The odds lists show: like the match page's where bookmakers have prices, so the two don't pick different winners, else
// the ratings' alone. prices: { match: { team: chance } }, by VLR id.
export const getListOdds = cache(async () => {
  const q = await getQuickOdds(); // first: every board waits for it, and it may take its own 1.5 seconds
  // The next 10 are in two boards: getBoard's copies are fresher and win, listBoard's stand in when one slow page holds it up.
  const rows = (await Promise.all([listBoard(), getBoard(), liveBoard()].map((board) => soon(board, BUILDING ? 20000 : 1500, [])))).flat();
  const prices = Object.fromEntries(rows.map(({ id, teams: [a, b], p }) => [id, { [a.id]: p, [b.id]: 1 - p }]));
  const board = new Map(rows.map((b) => [b.id, b.p]));
  const odds = (m) => board.get(m.id) ?? q.prob(...m.teams.map((t) => q.team(t.name)));
  return {
    ...q,
    prices,
    odds,
    // The n firmest calls in a list, strongest first: [{ m, p }]. Without ratings-only picks against a team whose Elo VLR has
    // just started over: of those, strong ones were right 89 times in 122 (73%, all others 80%) and leans 33 in 59 (56%, 66%),
    // though most of the gap in strong ones is from after October 2026. Live matches are out too: these odds don't know the score.
    firmest: async (list, n) => {
      const calls = list
        .map((m) => ({ m, p: odds(m) }))
        .filter((c) => c.p != null && !isLive(c.m))
        .sort((x, y) => Math.abs(y.p - 0.5) - Math.abs(x.p - 0.5));
      const firm = [];
      for (const { m, p } of calls) {
        if (firm.length === n) break;
        // The match page has the id of teams VLR's lists leave out too. One team at a time, and only as many as it takes.
        const id = !board.has(m.id) && (await getMatch.stored(m.id).catch(() => null))?.teams[p >= 0.5 ? 1 : 0]?.id;
        const underdog = id && ((await soon(teamPage(id), 1500, null)) ?? (await teamPage.stored(id).catch(() => null)));
        if (!underdog || !startedOver(underdog)) firm.push({ m, p });
      }
      return firm;
    },
  };
});

// An event's bracket as a graph, plus what the bracket view needs for odds: every team's Elo, the fitted rating core, the
// odds of its matches with bookmaker prices and simulated title odds. Null when the event page shows no bracket it can read.
export async function getBracket(event) {
  const graph = event && bracketGraph(event.brackets);
  if (!graph) return null;
  const [rankings, { core, team, prices }] = await Promise.all([getRankings().catch(() => []), getListOdds()]);
  const listed = new Map(rankings.toReversed().map((t) => [t.id, t]));
  const teams = Object.fromEntries(Object.values(graph.nodes).flatMap((n) => n.teams.filter(Boolean).map((t) => [t.key, listed.get(t.key) ?? team(t.name)])));
  const known = Object.values(teams).flatMap((t) => t?.rating || []);
  if (!known.length) return { graph, ratings: {}, core: null, odds: {}, out: [...eliminated(graph)] }; // no ratings, no odds
  const mean = Math.round(known.reduce((a, b) => a + b, 0) / known.length);
  const each = (f) => Object.fromEntries(Object.entries(teams).map(([key, t]) => [key, f(t)]));
  const ratings = each((t) => t?.rating || mean); // unrated teams play at the field's average
  const ranked = each((t) => !!t && isRanked(t));
  const odds = simulate(graph, (a, b, match) => prices[match]?.[a] ?? coreProb(eloLogit(ratings[a], ratings[b]), core, ranked[a], ranked[b]));
  const here = Object.fromEntries(Object.entries(prices).filter(([id]) => graph.nodes[id]));
  return { graph, ratings, ranked, core, prices: here, odds, out: [...eliminated(graph)] };
}

// The last 120 days of maps (at most 40), newest first: "current" form and strats.
export const recentGames = (series) =>
  series
    .flatMap((s) => s.games)
    .filter((g) => g.date > Date.now() - 120 * DAY)
    .slice(0, 40);

// The five VLR lists on the match page, else the roster's five most active players.
function lineupFor(team, match, side, players) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const photos = new Map(team.players.map((p) => [p.id, p.photo]));
  const listed = match.lineups.find((l) => l.tag.toLowerCase() === team.tag.toLowerCase()) ?? match.lineups[side];
  return (listed?.players.length ? listed.players : team.players)
    .map((p) => ({ ...(byId.get(p.id) ?? { id: p.id, name: p.name, role: "Unknown" }), photo: photos.get(p.id) ?? null }))
    .sort((a, b) => (b.rounds ?? 0) - (a.rounds ?? 0))
    .slice(0, 5);
}

// "NS ban Lotus; VIT ban Sunset; NS pick Split; …; Haven remains" → veto steps, or null.
function parseVeto(note, t1, t2) {
  if (!note) return null;
  const sideOf = (who) => ([t1.tag, t1.name].some((n) => n.toLowerCase() === who) ? 1 : [t2.tag, t2.name].some((n) => n.toLowerCase() === who) ? 2 : 0);
  const steps = note.split(";").map((part) => {
    const s = part.trim();
    const remains = s.match(/^(.+?) remains$/i);
    if (remains) return { team: 0, action: "decider", map: remains[1] };
    const m = s.match(/^(.+?) (ban|pick)s? (.+)$/i);
    return m && { team: sideOf(m[1].toLowerCase()), action: m[2].toLowerCase(), map: m[3] };
  });
  return steps.every(Boolean) ? steps : null;
}

// The bookmakers' last prices from before a match, for while it's played: VLR may take them down then, or move them with
// the score. They're stored whenever a page or a list asks before the start; after it the loader refuses, so that copy stays.
const lastOdds = cached(
  async (id) => {
    const match = await getMatch(id);
    if (match?.state !== "upcoming") throw new Error(`match ${id} has started`);
    return pricesOf(match);
  },
  "last-prices",
  async (_, id) => {
    const match = await getMatch(id);
    return match?.state === "upcoming" ? vlr.matchLimit(match) : 30 * 1440 * MIN;
  },
);

export const getAnalysis = cache(async (id) => {
  const match = await getMatch(id);
  if (!match) return null;
  if (match.teams.length < 2 || match.teams.some((t) => !t.id)) return { match };
  const [page1, page2, series1, series2, players, record, market, listed] = await Promise.all([
    getTeam(match.teams[0].id),
    getTeam(match.teams[1].id),
    getTeamMatches(match.teams[0].id),
    getTeamMatches(match.teams[1].id),
    getPlayers().catch(() => []),
    soon(getTrackRecord(), 1500, null),
    soon(getMarketRecord(), 1500, null),
    getQuickOdds(),
  ]);
  if (!page1 || !page2) return { match };
  // VLR shows no Elo on a team's page while its lineup changes. Then its last one counts, the same as in lists (VLR's ranking
  // often still has it): in the first match after such a break, teams won 18 of 31 where their old Elo expects 17.9 and the one
  // VLR gave them next 11.7.
  const [team1, team2] = [page1, page2].map((t) => {
    const last = t.rating ? null : listed.team(t.name);
    return last ? { ...t, rating: last.rating, rank: last.rank, region: last.region, seen: true } : t;
  });

  const lineup1 = lineupFor(team1, match, 0, players);
  const lineup2 = lineupFor(team2, match, 1, players);
  const meetings = match.h2h.filter((m) => m.date > Date.now() - 365 * DAY && m.s1 != null && m.s2 != null && m.s1 !== m.s2);
  const before = match.state === "final" ? null : await lastOdds(id).catch(() => null);
  const prediction = predict({
    bo: match.bo,
    t1: { name: team1.name, rating: team1.rating, ranked: isRanked(team1), lineup: lineup1, games: recentGames(series1) },
    t2: { name: team2.name, rating: team2.rating, ranked: isRanked(team2), lineup: lineup2, games: recentGames(series2) },
    h2h: { w1: meetings.filter((m) => m.s1 > m.s2).length, w2: meetings.filter((m) => m.s2 > m.s1).length, n: meetings.length },
    odds: match.state === "upcoming" ? match.odds : (before?.odds ?? []),
    veto: parseVeto(match.vetoNote, team1, team2),
    core: record?.core,
    score: match.state === "live" && match.score?.some(Boolean) ? match.score : null, // until a map is won, it's the match as called
  });
  const priced = prediction.market != null;
  const calls = priced ? market?.calls : record?.calls; // past calls made the same way: with bookmaker prices in the odds, or on ratings alone
  return {
    match,
    graded: !!calls,
    team1: { ...team1, momentum: momentum(team1.history) },
    team2: { ...team2, momentum: momentum(team2.history) },
    series1,
    series2,
    meetings,
    prediction,
    decision: decide(prediction, {
      t1: team1,
      t2: team2,
      books: match.state === "upcoming" ? match.books : [],
      calls,
      ranked: priced || (isRanked(team1) && isRanked(team2)),
      elite: Math.min(team1.rating ?? 0, team2.rating ?? 0) >= ELITE,
    }),
    record,
  };
});
