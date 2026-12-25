// Match prediction model: pure functions over parsed VLR data. Probabilities are for team 1.
//
// 1. Core: VLR's Elo gap, rescaled on past matches (fitCore / backtest) instead of taken at face value. Points
//    below 1600 count triple, and a ranked team (its region's top 10) gets an edge over an unranked one.
// 2. Adjustments: role-vs-role player form and head-to-head, in log-odds.
// 3. Maps: which maps each team plays drives a likely veto; once the real one is out, recent round share per
//    map moves the odds. Series odds and scorelines are then computed exactly from those maps.
// 4. Market: when bookmaker odds exist, a log-odds pool with their margin-free consensus.

export const AGENT_ROLES = {
  jett: "Duelist",
  raze: "Duelist",
  reyna: "Duelist",
  phoenix: "Duelist",
  yoru: "Duelist",
  neon: "Duelist",
  iso: "Duelist",
  waylay: "Duelist",
  sova: "Initiator",
  breach: "Initiator",
  skye: "Initiator",
  kayo: "Initiator",
  fade: "Initiator",
  gekko: "Initiator",
  tejo: "Initiator",
  brimstone: "Controller",
  omen: "Controller",
  viper: "Controller",
  astra: "Controller",
  harbor: "Controller",
  clove: "Controller",
  miks: "Controller",
  killjoy: "Sentinel",
  cypher: "Sentinel",
  sage: "Sentinel",
  chamber: "Sentinel",
  deadlock: "Sentinel",
  vyse: "Sentinel",
  veto: "Sentinel",
};
export const ROLES = ["Duelist", "Initiator", "Controller", "Sentinel"];

// What "good at the role" means. Negative weight: lower is better (dying first is bad for anchors).
export const ROLE_WEIGHTS = {
  Duelist: { rating: 0.3, fkpr: 0.25, fkfd: 0.15, kpr: 0.15, adr: 0.15 },
  Initiator: { rating: 0.35, apr: 0.2, kast: 0.2, adr: 0.15, kpr: 0.1 },
  Controller: { rating: 0.35, kast: 0.25, apr: 0.15, clp: 0.1, fdpr: -0.15 },
  Sentinel: { rating: 0.35, kast: 0.2, fdpr: -0.2, clp: 0.15, kpr: 0.1 },
  Flex: { rating: 1 },
};

// Log-odds per unit. kappa and priorRounds were fitted leak-free on 871 maps between top-32 teams (Oct 2026)
// and held up on 1,796 in December. h2h was checked on 2,121 matches. market was a guess that held up: on 416 matches
// of 2026 with prices the best value is 0.74 (90% range 0.52 to 0.99). players can't be settled with what VLR keeps (one
// snapshot of lineup stats), so it's a cautious value: tests that mostly flatter it (stats from after the match, or with
// the match's own rounds taken out) put it at 0.5 to 0.8.
export const WEIGHTS = {
  players: 0.25, // per 1σ average role-score gap across the matchups
  h2h: 0.4, // per unit of shrunk head-to-head margin
  kappa: 10, // map-win log-odds per unit of round share on that map
  priorRounds: 384, // shrinks a map's round share toward the team's overall share (~16 maps)
  market: 0.75, // share of the bookmaker consensus in the final log-odds pool
};

export const sigmoid = (x) => 1 / (1 + Math.exp(-x));
export const logit = (p) => Math.log(p / (1 - p));
const clampP = (p) => Math.min(0.995, Math.max(0.005, p));
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const sd = (xs, m = mean(xs)) => Math.sqrt(mean(xs.map((x) => (x - m) ** 2))) || 1;
// f must increase on [lo, hi].
const bisect = (f, target, lo, hi) => {
  for (let i = 0; i < 50; i += 1) {
    const mid = (lo + hi) / 2;
    if (f(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};

// ---------- Rating ----------

// Elo gap in log-odds. VLR's ratings bunch up at the bottom: a point below 1600 says three times as much about
// who wins as one above it (fitted on 4,240 matches, confirmed on the 287 played after them).
const level = (r) => r - 2 * Math.max(0, 1600 - r);
export const eloLogit = (r1, r2) => ((level(r1) - level(r2)) / 400) * Math.LN10;

// Rating won or lost over the n matches before index i (history is oldest first).
export const momentum = (history, i = history.length, n = 5) => history.slice(Math.max(0, i - n), i).reduce((sum, h) => sum + h.delta, 0);

// ---------- Players & roles ----------

export function primaryRole(agents = []) {
  const totals = {};
  for (const { agent, pct } of agents) {
    const role = AGENT_ROLES[agent];
    if (role) totals[role] = (totals[role] || 0) + pct;
  }
  return Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] || "Flex";
}

// Adds role, roleZ (role-weighted z-score vs. everyone in that role) and rolePct (percentile) to each player.
// VLR leaves some numbers blank (no ratings from an event, no clutches). A blank counts as average: read as zero, it
// would make that player the worst in the world and squeeze everyone else's scores together.
export function scoreRoles(players) {
  const out = players.map((p) => ({ ...p, role: primaryRole(p.agents) }));
  for (const [role, weights] of Object.entries(ROLE_WEIGHTS)) {
    const members = out.filter((p) => p.role === role);
    if (!members.length) continue;
    const peers = role === "Flex" ? out : members; // too few flex players to compare among themselves
    const terms = Object.entries(weights).map(([key, w]) => {
      const xs = peers.map((p) => p[key]).filter((x) => x != null);
      const m = mean(xs);
      return { key, w, m, s: sd(xs, m) };
    });
    const composite = (p) => terms.reduce((sum, t) => sum + (p[t.key] == null ? 0 : (t.w * (p[t.key] - t.m)) / t.s), 0);
    const pool = peers.map(composite);
    const m = mean(pool);
    const s = sd(pool, m);
    for (const p of members) {
      const raw = composite(p);
      p.roleZ = (raw - m) / s;
      p.rolePct = Math.round((100 * (pool.filter((x) => x < raw).length + 0.5)) / pool.length);
    }
  }
  return out;
}

// Radar axes, each scored as a percentile against same-role peers ("lower is better" stats flipped),
// so every role's shape reads the same way: duelists spike on Entry, sentinels on Survival. null: no number from VLR.
export const RADAR = [
  { key: "rating", label: "Impact" },
  { key: "fkpr", label: "Entry" },
  { key: "adr", label: "Damage" },
  { key: "apr", label: "Support" },
  { key: "fdpr", label: "Survival", flip: true },
  { key: "clp", label: "Clutch" },
];

export const radarProfile = (player, peers) =>
  RADAR.map(({ key, flip }) => {
    const x = player[key];
    if (x == null) return null;
    const xs = peers.map((p) => p[key]).filter((v) => v != null);
    const better = xs.filter((v) => (flip ? v > x : v < x)).length;
    return Math.round((100 * (better + xs.filter((v) => v === x).length / 2)) / (xs.length || 1));
  });

// Pairs two lineups by role, best vs best within each role; leftovers meet as flex pairs.
export function roleMatchups(a = [], b = []) {
  const byZ = (x, y) => (y.roleZ ?? -9) - (x.roleZ ?? -9);
  const left = [...a].sort(byZ);
  const right = [...b].sort(byZ);
  const pairs = [];
  for (const role of ROLES) {
    for (;;) {
      const i = left.findIndex((p) => p.role === role);
      const j = right.findIndex((p) => p.role === role);
      if (i < 0 || j < 0) break;
      pairs.push({ role, a: left.splice(i, 1)[0], b: right.splice(j, 1)[0] });
    }
  }
  while (left.length || right.length) pairs.push({ role: "Flex", a: left.shift(), b: right.shift() });
  return pairs;
}

// Mean role-score gap (team 1 minus team 2) over matchups where both players have stats.
export function playerEdge(pairs) {
  const gaps = pairs.filter((p) => p.a?.roleZ != null && p.b?.roleZ != null).map((p) => p.a.roleZ - p.b.roleZ);
  return gaps.length >= 3 ? mean(gaps) : null;
}

// ---------- Maps ----------

// games: [{ date, map, rf, ra, comp }] from the team's side. Per-map record, rounds and compositions.
export function mapRecords(games = []) {
  const maps = {};
  let rf = 0;
  let ra = 0;
  for (const g of games) {
    const m = (maps[g.map] ||= { map: g.map, w: 0, l: 0, rf: 0, ra: 0, comps: {} });
    const won = g.rf > g.ra;
    m[won ? "w" : "l"] += 1;
    m.rf += g.rf;
    m.ra += g.ra;
    rf += g.rf;
    ra += g.ra;
    if (g.comp?.length === 5) {
      const agents = [...g.comp].sort();
      const c = (m.comps[agents.join()] ||= { agents, n: 0, w: 0 });
      c.n += 1;
      c.w += won ? 1 : 0;
    }
  }
  return { maps, share: rf + ra ? rf / (rf + ra) : 0.5, games: games.length };
}

// Round share on a map, shrunk toward the team's overall share so a 1-map sample can't dominate.
export const mapShare = (rec, map) => {
  const m = rec.maps[map];
  return ((m?.rf || 0) + WEIGHTS.priorRounds * rec.share) / ((m ? m.rf + m.ra : 0) + WEIGHTS.priorRounds);
};

// Team 1's map-specific edge in log-odds: how much better each side is on this map than on its average map.
export const mapEdge = (rec1, rec2, map) => WEIGHTS.kappa * (mapShare(rec1, map) - rec1.share - (mapShare(rec2, map) - rec2.share));

// The competitive pool is 7 maps; the 7 most recently played across both teams approximate it.
export function currentPool(games1 = [], games2 = [], size = 7) {
  const seen = [];
  for (const g of [...games1, ...games2].sort((a, b) => b.date - a.date)) if (!seen.includes(g.map)) seen.push(g.map);
  return seen.slice(0, size);
}

const VETO_OPENING = { 1: "", 3: "BBPP", 5: "BBPPPP" };

// Team 1 starts; each side bans the map worth least to it and picks the one worth most. worth: (map, team) => number.
// What a map is worth to a side when it picks and bans. That follows how often it plays the map, not how well: this names
// 53% of the maps played over 149 series, going by results only 42%. The edge just settles ties.
export const vetoWorth = ({ r1, r2, edge }, team) => {
  const r = team === 1 ? r1 : r2;
  return (r ? r.w + r.l : 0) + (team === 1 ? 0.01 : -0.01) * edge;
};

export function simulateVeto(pool, worth, bo) {
  const left = [...pool];
  const steps = [];
  const opening = VETO_OPENING[bo] ?? VETO_OPENING[3];
  for (let i = 0; left.length > 1; i += 1) {
    const pick = opening[i] === "P";
    const team = i % 2 ? 2 : 1;
    const value = (m) => worth(m, team);
    const map = left.reduce((x, y) => ((pick ? value(y) > value(x) : value(y) < value(x)) ? y : x));
    left.splice(left.indexOf(map), 1);
    steps.push({ team, action: pick ? "pick" : "ban", map });
  }
  if (left.length) steps.push({ team: 0, action: "decider", map: left[0] });
  return steps;
}

// Maps of one series aren't independent: whoever is on form that day tends to take them all, so sweeps are more
// common than the odds of each map suggest (60% of 3,098 series, against 56%). Every map gets the same form, a
// plus or a minus this many log-odds, equally likely.
const DAY_FORM = 0.5;

// Exact series odds from per-map win probabilities in play order (first to ceil(bo / 2)), from 0-0 or from the
// maps already won, which also say whose day it is.
// ponytail: no draws, so a best of two counts as one map. None of 50 series checked was one; to support them, the dot
// simulator, veto lab and betting desk have to know 1–1 too.
export function seriesOdds(qs, bo, [w1, w2] = [0, 0]) {
  const need = Math.ceil(bo / 2);
  if (Math.max(w1, w2) >= need) return { win: w1 > w2 ? 1 : 0, scores: { [`${w1}-${w2}`]: 1 } };
  const scores = {};
  for (const form of [DAY_FORM, -DAY_FORM]) {
    let states = { "0-0": 1 };
    qs.forEach((q, i) => {
      if (i && i === w1 + w2) states = { [`${w1}-${w2}`]: states[`${w1}-${w2}`] }; // of all the ways here, the one that happened
      const up = sigmoid(logit(q) + form);
      const next = {};
      for (const [key, pr] of Object.entries(states)) {
        const [a, b] = key.split("-").map(Number);
        for (const [x, y, p] of [
          [a + 1, b, up],
          [a, b + 1, 1 - up],
        ]) {
          const over = x === need || y === need;
          if (over && i < w1 + w2) continue; // a finish that didn't happen
          const bucket = over ? scores : next;
          bucket[`${x}-${y}`] = (bucket[`${x}-${y}`] || 0) + pr * p;
        }
      }
      states = next;
    });
  }
  const total = Object.values(scores).reduce((sum, v) => sum + v, 0);
  for (const key of Object.keys(scores)) scores[key] /= total;
  const win = Object.entries(scores).reduce((sum, [key, v]) => sum + (key.startsWith(`${need}-`) ? v : 0), 0);
  return { win, scores };
}

// The per-map win probability that gives series probability p when every map is the same.
export const mapProbFor = (p, bo) => bisect((q) => seriesOdds(Array(bo).fill(q), bo).win, p, 0, 1);

// ---------- Market ----------

// A bookmaker's chance for side 1 with its margin taken out. Books take more of it from outsiders, so both implied chances
// are raised to the power that makes them add up to 1, instead of being cut in proportion.
export const fairProb = ([a, b]) => a ** -bisect((k) => -(a ** -k) - b ** -k, -1, 0, 10);

// The same averaged across books.
export function marketProb(odds = []) {
  const ps = odds.filter(([a, b]) => a > 1 && b > 1).map(fairProb);
  return ps.length ? mean(ps) : null;
}

// The model's probability pooled with the market's in log-odds; share is the market's.
export const poolMarket = (model, market, share = WEIGHTS.market) => sigmoid((1 - share) * logit(clampP(model)) + share * logit(clampP(market)));

// ---------- Fitting & backtest ----------

// The core as fitted in December 2026, for when the live fit isn't at hand (a cold cache).
export const CORE = { a: 0.51, lam: 0.45 };

// P(team 1) from the Elo gap x (see eloLogit). r1, r2: is each side ranked, i.e. in its region's top 10? a rescales
// the gap, lam is a ranked side's edge over an unranked one.
export const coreProb = (x, { a, lam = 0 }, r1 = true, r2 = true) => sigmoid(a * x + lam * (r1 - r2));
const rowProb = (r, core) => coreProb(r.x, core, r.r1, r.r2);

// Does a team count as ranked? The top 10 do, and so does anyone from 1800 up, a rating that makes the top 10 in nearly
// every region: VLR leaves some strong teams out of its lists for a while. The four without a rank in December 2026 were
// all top 10 in October, and have won 23 of 25 matches since: 17 is what a top-10 team would, 14.5 what an outsider would.
export const isRanked = (team) => (team?.rank != null && team.rank <= 10) || team?.rating >= 1800;

// Least log loss, by Newton's method. The starting values are a one-match pull towards CORE: nothing on a real
// history, but it keeps a freak one finite.
export function fitCore(rows) {
  let { a, lam } = CORE;
  for (let step = 0; step < 12; step += 1) {
    let [ga, haa, gl, hll, hal] = [CORE.a - a, 1, CORE.lam - lam, 1, 0];
    for (const r of rows) {
      const p = rowProb(r, { a, lam });
      const s = r.r1 - r.r2;
      ga += (r.y - p) * r.x;
      gl += (r.y - p) * s;
      haa += p * (1 - p) * r.x * r.x;
      hll += p * (1 - p) * s * s;
      hal += p * (1 - p) * r.x * s;
    }
    const det = haa * hll - hal * hal;
    a += (ga * hll - gl * hal) / det;
    lam += (gl * haa - ga * hal) / det;
  }
  return { a: Math.round(a * 1000) / 1000, lam: Math.round(lam * 1000) / 1000 };
}

export function scorePredictions(preds) {
  const n = preds.length || 1;
  return {
    n: preds.length,
    accuracy: preds.filter(({ p, y }) => (p > 0.5 ? 1 : 0) === y).length / n,
    brier: preds.reduce((s, { p, y }) => s + (p - y) ** 2, 0) / n,
    logLoss: -preds.reduce((s, { p, y }) => s + Math.log(clampP(y ? p : 1 - p)), 0) / n,
  };
}

// Favourite's predicted probability vs how often favourites in that band actually won.
export function calibration(preds, edges = [0.5, 0.6, 0.7, 0.8, 1.01]) {
  const fav = preds.map(({ p, y }) => (p >= 0.5 ? { p, y } : { p: 1 - p, y: 1 - y }));
  return edges.slice(0, -1).map((lo, i) => {
    const bin = fav.filter(({ p }) => p >= lo && p < edges[i + 1]);
    return { lo, hi: Math.min(1, edges[i + 1]), n: bin.length, predicted: mean(bin.map((b) => b.p)), actual: mean(bin.map((b) => b.y)) };
  });
}

// rows: [{ date, x: eloLogit gap, gap: plain rating gap, y, r1, r2: ranked?, elite }]. Walks through the newest half
// in eight blocks, each graded by a fit on the matches before it, so nothing is graded on what it learned from;
// the parameters in use are then fitted on everything. calls: every graded prediction as [p, y, both ranked?];
// recent: the latest ones with their rows.
export function backtest(rows, start = 0.5, blocks = 8) {
  const sorted = [...rows].sort((a, b) => a.date - b.date);
  const first = Math.floor(sorted.length * start);
  const size = Math.ceil((sorted.length - first) / blocks);
  const graded = [];
  for (let i = first; i < sorted.length; i += size) {
    const core = fitCore(sorted.slice(0, i));
    for (const r of sorted.slice(i, i + size)) graded.push({ ...r, p: rowProb(r, core) });
  }
  return {
    core: fitCore(sorted),
    model: scorePredictions(graded),
    elo: scorePredictions(graded.map((r) => ({ y: r.y, p: sigmoid((r.gap / 400) * Math.LN10) }))),
    ranked: scorePredictions(graded.filter((r) => r.r1 && r.r2)),
    elite: scorePredictions(graded.filter((r) => r.elite)),
    calls: graded.map((r) => [Math.round(r.p * 1000) / 1000, r.y, r.r1 && r.r2]),
    recent: graded.slice(-12).reverse(),
    calibration: calibration(graded),
    // How often the higher-rated side won, by size of the rating gap.
    gaps: [
      [0, 50],
      [50, 100],
      [100, 200],
      [200, Infinity],
    ].map(([lo, hi]) => {
      const bin = graded.filter((r) => Math.abs(r.gap) >= lo && Math.abs(r.gap) < hi);
      return { lo, hi, n: bin.length, accuracy: bin.filter((r) => (r.gap > 0 ? 1 : 0) === r.y).length / (bin.length || 1) };
    }),
    train: first,
    from: graded[0]?.date,
    to: graded.at(-1)?.date,
  };
}

// ---------- Prediction ----------

const signed = (n) => `${n > 0 ? "+" : ""}${Math.round(n)}`;

// t1/t2: { name, rating, ranked, lineup (scored players), games }. h2h: { w1, w2, n }. odds: [[team1, team2],
// ...] decimal. veto: actual steps if announced. core: the live fit. score: maps won so far, mid-series.
export function predict({ bo = 3, t1, t2, h2h, odds = [], veto, core = CORE, score }) {
  let L = 0;
  const factors = [];
  const add = (key, label, delta, detail) => {
    const before = sigmoid(L);
    L += delta;
    factors.push({ key, label, detail, swing: sigmoid(L) - before });
  };

  if (t1.rating && t2.rating) {
    add(
      "rating",
      "Team rating",
      logit(coreProb(eloLogit(t1.rating, t2.rating), core, t1.ranked, t2.ranked)),
      `${t1.rating} vs ${t2.rating} Elo (${signed(t1.rating - t2.rating)})`,
    );
  }
  const pairs = roleMatchups(t1.lineup, t2.lineup);
  const edge = playerEdge(pairs);
  if (edge != null) {
    add("players", "Role matchups", WEIGHTS.players * edge, `${edge >= 0 ? t1.name : t2.name} +${Math.abs(edge).toFixed(2)}σ per role on average`);
  }
  if (h2h?.n) {
    add(
      "h2h",
      "Head-to-head",
      (WEIGHTS.h2h * (h2h.w1 - h2h.w2)) / (h2h.n + 3),
      `${h2h.w1}–${h2h.w2} in ${h2h.n === 1 ? "their last meeting" : `the last ${h2h.n} meetings`}`,
    );
  }

  const rec1 = mapRecords(t1.games);
  const rec2 = mapRecords(t2.games);
  const edgeOf = (map) => mapEdge(rec1, rec2, map);
  const pool = veto?.length ? veto.map((s) => s.map) : currentPool(t1.games, t2.games);
  const worth = (map, team) => vetoWorth({ r1: rec1.maps[map], r2: rec2.maps[map], edge: edgeOf(map) }, team);
  const steps = veto?.length ? veto : simulateVeto(pool, worth, bo);
  const played = steps
    .filter((s) => s.action !== "ban")
    .map((s) => s.map)
    .slice(0, bo);
  const beforeMaps = sigmoid(L);
  const q0 = mapProbFor(beforeMaps, bo);
  const guess = !veto?.length;
  const mapQs = (shift) => {
    const qs = played.map((map) => sigmoid(logit(q0) + (guess && score ? 0 : edgeOf(map)) + shift));
    while (qs.length < bo) qs.push(sigmoid(logit(q0) + shift)); // maps the pool can't name yet
    return qs;
  };
  // A guessed veto doesn't move the winner's odds, before the series or during it: over 736 series that made them
  // slightly worse. The real one does.
  const model = guess ? beforeMaps : seriesOdds(mapQs(0), bo).win;
  if (played.length) {
    const detail = guess ? `Likely ${played.join(", ")}; counts once the veto is out` : played.join(", ");
    factors.push({ key: "maps", label: "Map pool & veto", detail, swing: model - beforeMaps });
  }

  const market = marketProb(odds);
  let p = model;
  if (market != null) {
    // Without both ratings the bookmakers decide alone: a model that knows next to nothing would call every long shot a bargain.
    const share = t1.rating && t2.rating ? WEIGHTS.market : 1;
    p = poolMarket(model, market, share);
    factors.push({
      key: "market",
      share,
      label: "Market consensus",
      detail: `${odds.length} bookmaker${odds.length === 1 ? "" : "s"} ${score ? "priced" : "price"} ${t1.name} at ${(market * 100).toFixed(1)}%${score ? " before the match" : ""}`,
      swing: p - model,
    });
  }

  // The market moves every map equally, so per-map odds and scorelines agree with the headline.
  const shift = bisect((s) => seriesOdds(mapQs(s), bo).win, p, -8, 8);
  const qs = mapQs(shift);
  const { win, scores } = seriesOdds(qs, bo, score ?? [0, 0]);
  const before = p;
  if (score) {
    p = win;
    factors.push({ key: "score", label: "Score so far", detail: `${score[0]}–${score[1]} in maps`, swing: p - before });
  }
  const checks = { rating: !!(t1.rating && t2.rating), lineups: edge != null, maps: rec1.games >= 8 && rec2.games >= 8, market: market != null };
  const passed = Object.values(checks).filter(Boolean).length;

  return {
    p,
    before, // the odds before map one: the same as p until the series starts
    score: score ?? null,
    model,
    market,
    factors,
    pairs,
    steps,
    bo,
    base: logit(q0) + shift, // map log-odds before each map's edge: lets the veto lab recompute any veto
    vetoKnown: !guess,
    maps: played.map((map, i) => ({ map, p: qs[i], edge: edgeOf(map), step: steps.find((s) => s.map === map) })),
    pool: pool.map((map) => ({ map, edge: edgeOf(map), s1: mapShare(rec1, map), s2: mapShare(rec2, map), r1: rec1.maps[map], r2: rec2.maps[map] })),
    scores: Object.entries(scores)
      .map(([score, prob]) => ({ score, prob }))
      .sort((a, b) => b.prob - a.prob),
    rec1,
    rec2,
    checks,
    confidence: passed === 4 ? "High" : passed === 3 ? "Medium" : "Low",
    split: market != null && (model - 0.5) * (market - 0.5) < 0,
  };
}
