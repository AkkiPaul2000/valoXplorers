// Who wins, and by how much: pure functions over what lib/stats.js works out. Chances are for team 1.
//
// 1. Rating: the chance both teams' Elo gives (lib/stats.js keeps the ratings).
// 2. Adjustments: role-vs-role player form and head-to-head, in log-odds.
// 3. Maps: which maps each team plays drives a likely veto; once the real one is out, recent round share per map moves
//    the chance. Series chances and scorelines are then computed exactly from those maps.
// 4. Once it's on: the maps won and the rounds on the current one.
//
// Nothing in here is fitted to GRID's data or graded on it: their terms rule that out without approval in writing.

// Newer agents join by themselves (lib/data.js).
export const AGENT_ROLES = {
  jett: "Duelist",
  raze: "Duelist",
  reyna: "Duelist",
  phoenix: "Duelist",
  yoru: "Duelist",
  neon: "Duelist",
  iso: "Duelist",
  waylay: "Duelist",
  hush: "Duelist",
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

// What "good at the role" means. Negative weight: lower is better (anchors should stay alive).
export const ROLE_WEIGHTS = {
  Duelist: { rating: 0.3, fkpr: 0.3, kpr: 0.2, adr: 0.2 },
  Initiator: { rating: 0.35, apr: 0.25, kas: 0.2, adr: 0.1, kpr: 0.1 },
  Controller: { rating: 0.35, kas: 0.3, apr: 0.2, dpr: -0.15 },
  Sentinel: { rating: 0.35, kas: 0.25, dpr: -0.25, kpr: 0.15 },
  Flex: { rating: 1 },
};

// Log-odds per unit. Fixed: cautious values that held up on older matches, before this site moved to GRID.
export const WEIGHTS = {
  players: 0.25, // per 1σ average role-score gap across the matchups
  h2h: 0.4, // per unit of shrunk head-to-head margin
  kappa: 10, // map-win log-odds per unit of round share on that map
  priorRounds: 384, // shrinks a map's round share toward the team's overall share (~16 maps)
};

export const sigmoid = (x) => 1 / (1 + Math.exp(-x));
export const pts = (x) => Math.round(100 * (sigmoid(x) - 0.5)); // what so many log-odds are worth in an even match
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

// The standard Elo formula: 400 points more make a team ten times as likely to win as to lose.
export const eloLogit = (r1, r2) => ((r1 - r2) / 400) * Math.LN10;
export const eloProb = (r1, r2) => sigmoid(eloLogit(r1, r2));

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
// A number that's missing counts as average: read as zero, it would make that player the worst in the world and squeeze
// everyone else's scores together.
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
// so every role's shape reads the same way: duelists spike on Entry, sentinels on Survival.
export const RADAR = [
  { key: "rating", label: "Impact" },
  { key: "fkpr", label: "Entry" },
  { key: "adr", label: "Damage" },
  { key: "apr", label: "Support" },
  { key: "dpr", label: "Survival", flip: true },
  { key: "kas", label: "Presence" },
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

// games: [{ date, map, rf, ra, comp, sides }] from the team's side. Per-map record, rounds and compositions.
// sides: rounds won and lost attacking (aw, al) and defending (dw, dl), and pistol rounds (pw, pl), here and in total.
const SIDES = ["aw", "al", "dw", "dl", "pw", "pl"];
const noSides = () => Object.fromEntries(SIDES.map((k) => [k, 0]));
export function mapRecords(games = []) {
  const maps = {};
  const sides = noSides();
  let rf = 0;
  let ra = 0;
  for (const g of games) {
    const m = (maps[g.map] ||= { map: g.map, w: 0, l: 0, rf: 0, ra: 0, comps: {}, sides: noSides() });
    const won = g.rf > g.ra;
    m[won ? "w" : "l"] += 1;
    m.rf += g.rf;
    m.ra += g.ra;
    rf += g.rf;
    ra += g.ra;
    for (const k of SIDES) {
      sides[k] += g.sides?.[k] ?? 0;
      m.sides[k] += g.sides?.[k] ?? 0;
    }
    if (g.comp?.length === 5) {
      const agents = [...g.comp].sort();
      const c = (m.comps[agents.join()] ||= { agents, n: 0, w: 0 });
      c.n += 1;
      c.w += won ? 1 : 0;
    }
  }
  return { maps, sides, share: rf + ra ? rf / (rf + ra) : 0.5, games: games.length };
}

// Round share on a map, shrunk toward the team's overall share so a 1-map sample can't dominate.
export const mapShare = (rec, map) => {
  const m = rec.maps[map];
  return ((m?.rf || 0) + WEIGHTS.priorRounds * rec.share) / ((m ? m.rf + m.ra : 0) + WEIGHTS.priorRounds);
};

// Team 1's map-specific edge in log-odds: how much better each side is on this map than on its average map.
export const mapEdge = (rec1, rec2, map) => WEIGHTS.kappa * (mapShare(rec1, map) - rec1.share - (mapShare(rec2, map) - rec2.share));

// The competitive pool is 7 maps: the 7 played most recently, by anyone. games: newest first.
export const currentPool = (games) => [...new Set(games.map((g) => g.map))].slice(0, 7);

const VETO_OPENING = { 1: "", 3: "BBPP", 5: "BBPPPP" };

// Team 1 starts; each side bans the map worth least to it and picks the one worth most. worth: (map, team) => number.
// What a map is worth to a side when it picks and bans. That follows how often it plays the map, not how well: teams stick
// to the maps they practise. The edge just settles ties.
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
// common than the chances on each map suggest. Every map gets the same form, a plus or a minus this many log-odds, equally
// likely.
const DAY_FORM = 0.5;

// Exact series chances from per-map win probabilities in play order (first to ceil(bo / 2)), from 0-0 or from the
// maps already won, which also say whose day it is.
// ponytail: no draws, so nothing here is for a best of two. To support them, the dot simulator and veto lab have to know 1–1.
export function seriesChance(qs, bo, [w1, w2] = [0, 0]) {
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
export const mapProbFor = (p, bo) => bisect((q) => seriesChance(Array(bo).fill(q), bo).win, p, 0, 1);

// The chance to win a map that stands a–b when every round is won with chance r: first to 13, two clear in overtime.
// ponytail: attack and defence count the same, though most maps favour one of them by a round or two in a half.
function fromRounds(r, a, b) {
  const level = r ** 2 / (r ** 2 + (1 - r) ** 2); // from 12–12, 13–13, …
  const known = {};
  const go = (x, y) => {
    if (x >= 12 && y >= 12) return x === y ? level : x > y + 1 ? 1 : y > x + 1 ? 0 : x > y ? r + (1 - r) * level : r * level;
    if (x >= 13 || y >= 13) return x > y ? 1 : 0;
    return (known[`${x}-${y}`] ??= r * go(x + 1, y) + (1 - r) * go(x, y + 1));
  };
  return go(a, b);
}
// What a map's chance q from before its first round has become at a–b.
export const mapNow = (q, [a, b]) =>
  fromRounds(
    bisect((r) => fromRounds(r, 0, 0), q, 0, 1),
    a,
    b,
  );

// ---------- Prediction ----------

const signed = (n) => `${n > 0 ? "+" : ""}${Math.round(n)}`;

// t1/t2: { name, rating, lineup (scored players), games (newest first) }. h2h: { w1, w2, n }. pool: the maps in play.
// veto: the actual steps, once announced. score: maps won so far, and rounds: the score of the map being played, once it's on.
export function predict({ bo = 3, t1, t2, h2h, pool: maps = currentPool([...t1.games, ...t2.games]), veto, score, rounds }) {
  let L = 0;
  const factors = [];
  const add = (key, label, delta, detail) => {
    const before = sigmoid(L);
    L += delta;
    factors.push({ key, label, detail, swing: sigmoid(L) - before });
  };

  if (t1.rating && t2.rating) {
    add("rating", "Team rating", eloLogit(t1.rating, t2.rating), `${t1.rating} vs ${t2.rating} Elo (${signed(t1.rating - t2.rating)})`);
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
  const pool = veto?.length ? veto.map((s) => s.map) : maps;
  const worth = (map, team) => vetoWorth({ r1: rec1.maps[map], r2: rec2.maps[map], edge: edgeOf(map) }, team);
  const steps = veto?.length ? veto : simulateVeto(pool, worth, bo);
  const played = steps
    .filter((s) => s.action !== "ban")
    .map((s) => s.map)
    .slice(0, bo);
  const beforeMaps = sigmoid(L);
  const q0 = mapProbFor(beforeMaps, bo);
  const guess = !veto?.length;
  const qs = played.map((map) => sigmoid(logit(q0) + (guess && score ? 0 : edgeOf(map))));
  while (qs.length < bo) qs.push(q0); // maps the pool can't name yet
  // A guessed veto says nothing about who wins: its map edges cancel out, so the series keeps the chance from before them.
  const shift = guess
    ? bisect(
        (s) =>
          seriesChance(
            qs.map((q) => sigmoid(logit(q) + s)),
            bo,
          ).win,
        beforeMaps,
        -8,
        8,
      )
    : 0;
  const before = guess ? beforeMaps : seriesChance(qs, bo).win; // the chance before map one
  const own = qs.map((q) => sigmoid(logit(q) + shift));
  if (played.length) {
    const detail = guess ? `Likely ${played.join(", ")}; counts once the veto is out` : played.join(", ");
    factors.push({ key: "maps", label: "Map pool & veto", detail, swing: before - beforeMaps });
  }

  let { win, scores } = seriesChance(own, bo, score ?? [0, 0]);
  // The map being played: between the chances with it won and with it lost, as far as its rounds have moved it.
  if (rounds) {
    const [won, lost] = [1, 0].map((w) => seriesChance(own, bo, [score[0] + w, score[1] + 1 - w]));
    const q = mapNow((win - lost.win) / (won.win - lost.win), rounds);
    win = lost.win + q * (won.win - lost.win);
    scores = Object.fromEntries(Object.keys(scores).map((key) => [key, q * (won.scores[key] ?? 0) + (1 - q) * (lost.scores[key] ?? 0)]));
  }
  const p = score ? win : before;
  if (score) {
    const at = score[0] + score[1];
    const detail = `${score[0]}–${score[1]} in maps${rounds ? `, ${rounds[0]}–${rounds[1]}${guess ? "" : ` on ${played[at]}`}` : ""}`;
    factors.push({ key: "score", label: "Score so far", detail, swing: p - before });
  }
  const checks = { rating: !!(t1.rating && t2.rating), lineups: edge != null, maps: rec1.games >= 8 && rec2.games >= 8 };

  return {
    p,
    before, // the chance before map one: the same as p until the series starts
    score: score ?? null,
    factors,
    pairs,
    steps,
    bo,
    base: logit(q0) + shift, // map log-odds before each map's edge: lets the veto lab recompute any veto
    vetoKnown: !guess,
    maps: played.map((map, i) => ({ map, p: own[i], edge: edgeOf(map), step: steps.find((s) => s.map === map) })),
    pool: pool.map((map) => ({ map, edge: edgeOf(map), s1: mapShare(rec1, map), s2: mapShare(rec2, map), r1: rec1.maps[map], r2: rec2.maps[map] })),
    scores: Object.entries(scores)
      .map(([score, prob]) => ({ score, prob }))
      .sort((a, b) => b.prob - a.prob),
    rec1,
    rec2,
    checks,
    confidence: ["Low", "Low", "Medium", "High"][Object.values(checks).filter(Boolean).length],
  };
}
