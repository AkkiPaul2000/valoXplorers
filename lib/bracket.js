// Brackets as a graph: where each match's teams come from, which feeds the bracket view, the title
// odds and the bracket pick'em. Pure, so the browser can run it too.
//
// VLR lists a bracket column by column with no links between matches, so the links follow the
// standard layouts: a column half the size of the one before pairs up its winners, a lower-bracket
// column the same size as the one before takes losers dropping from the upper bracket, and the grand
// final takes both brackets' winners. Teams VLR already shows always win over that.

const W = (node) => node && { match: node.key, take: "W" };
const L = (node) => node && { match: node.key, take: "L" };

function toNode(m, side, label, i) {
  const winner = m.teams.findIndex((t) => t.winner);
  return {
    key: m.id ?? `${side}-${label}-${i}`,
    side,
    label,
    time: m.time ?? null,
    teams: [0, 1].map((s) => {
      const t = m.teams[s];
      return t && (t.id || (t.name && t.name !== "TBD")) ? { key: t.id || t.name, name: t.name, logo: t.logo ?? null } : null;
    }),
    score: [0, 1].map((s) => m.teams[s]?.score ?? null),
    winner: winner >= 0 ? winner : null,
    feeds: [null, null],
  };
}

// Losers dropping into a lower-bracket column cross over (the top match takes the bottom loser) to
// avoid instant rematches, unless the teams VLR already shows fit straight across better.
function dropIn(nodes, first, upper) {
  const n = nodes.length;
  const loser = (u) => u?.winner != null && u.teams[1 - u.winner]?.key;
  const fits = (map) => nodes.filter((x, j) => x.teams.some((t) => t && t.key === loser(upper[map(j)]))).length;
  const map = fits((j) => j) > fits((j) => n - 1 - j) ? (j) => j : (j) => n - 1 - j;
  nodes.forEach((x, j) => (x.feeds = [first[j] ?? null, L(upper[map(j)]) ?? null]));
}

// VLR's brackets ([{ name, cols: [{ label, matches }] }]) → { nodes, order, sections, final }, or
// null for layouts this doesn't know (several groups on one page, say).
export function bracketGraph(brackets = []) {
  const main = brackets.filter((b) => b.name !== "Lower bracket");
  const lower = brackets.find((b) => b.name === "Lower bracket");
  if (main.length !== 1 || !main[0].cols.length) return null;
  const columns = (b, side) => b.cols.map((c) => ({ label: c.label, nodes: c.matches.map((m, i) => toNode(m, side, c.label, i)) }));
  const up = columns(main[0], lower ? "upper" : "main");
  const low = lower ? columns(lower, "lower") : [];
  const gf = low.length && up.length > 1 && /grand final/i.test(up.at(-1).label) ? up.at(-1) : null;
  const ups = gf ? up.slice(0, -1) : up;

  // Upper bracket: a halving column pairs up winners; a same-size one adds a seeded team on top.
  ups.forEach((col, c) => {
    const prev = ups[c - 1]?.nodes;
    if (!prev) return;
    col.nodes.forEach((x, j) => {
      if (prev.length === 2 * col.nodes.length) x.feeds = [W(prev[2 * j]), W(prev[2 * j + 1])];
      else if (prev.length === col.nodes.length) x.feeds = [null, W(prev[j])];
    });
  });

  // Lower bracket: upper-bracket losers drop in round by round.
  const pending = ups.map((c) => c.nodes);
  let carry = null;
  for (const col of low) {
    const n = col.nodes.length;
    if (!carry) {
      const a = pending.shift() ?? [];
      if (a.length === 2 * n) col.nodes.forEach((x, j) => (x.feeds = [L(a[2 * j]), L(a[2 * j + 1])]));
      else if (a.length === n) dropIn(col.nodes, a.map(L), pending.shift() ?? []);
    } else if (carry.length === n) dropIn(col.nodes, carry.map(W), pending.shift() ?? []);
    else if (carry.length === 2 * n) col.nodes.forEach((x, j) => (x.feeds = [W(carry[2 * j]), W(carry[2 * j + 1])]));
    carry = col.nodes;
  }
  if (gf && carry) gf.nodes[0].feeds = [W(ups.at(-1)?.nodes[0]) ?? null, W(carry[0])];

  const all = [...ups, ...low, ...(gf ? [gf] : [])].flatMap((c) => c.nodes);
  const last = (gf ?? ups.at(-1)).nodes;
  const keys = (cols) => cols.map((c) => ({ label: c.label, keys: c.nodes.map((x) => x.key) }));
  return {
    nodes: Object.fromEntries(all.map((x) => [x.key, x])),
    order: all.map((x) => x.key), // every match after the ones feeding it
    sections: [{ side: lower ? "upper" : "main", cols: keys(gf ? [...ups, gf] : ups) }, ...(low.length ? [{ side: "lower", cols: keys(low) }] : [])],
    final: last.length === 1 ? last[0].key : null,
  };
}

// Every match's two teams and winner: VLR's results where played, `pick(node, teams)` (a team key or
// null) elsewhere. Teams VLR shows stay where they are; empty slots fill from their feeds.
export function resolve(graph, pick = () => null) {
  const out = {};
  const from = (f) => {
    const r = f && out[f.match];
    const key = r && (f.take === "W" ? r.winner : r.loser);
    return (key && r.teams.find((t) => t?.key === key)) || null;
  };
  for (const key of graph.order) {
    const node = graph.nodes[key];
    const teams = [...node.teams];
    const open = node.feeds.filter((f) => f && !teams.some((t) => t && t.key === from(f)?.key));
    const feeds = [null, null];
    for (const s of [0, 1]) {
      if (!teams[s] && open.length) {
        feeds[s] = open.shift();
        teams[s] = from(feeds[s]);
      }
    }
    let winner = node.winner != null ? (teams[node.winner]?.key ?? null) : null;
    const decided = winner != null;
    if (!decided && teams[0] && teams[1]) {
      const p = pick(node, teams);
      winner = teams.some((t) => t.key === p) ? p : null;
    }
    out[key] = { teams, feeds, winner, loser: winner ? (teams.find((t) => t && t.key !== winner)?.key ?? null) : null, decided };
  }
  return out;
}

// Mulberry32, a seeded generator: the same bracket and ratings always give the same odds, so they
// don't wobble a point between page renders.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Monte Carlo over the matches still to play: how often each team reaches the final and wins it. prob(a, b, match): the
// chance that team a beats team b there, by team and match key.
// ponytail: every series is played at the same strength, so a Bo5 final isn't more lopsided than a Bo3.
export function simulate(graph, prob, runs = 4000) {
  const tally = {};
  const random = seeded(runs);
  const bump = (key, what) => ((tally[key] ??= { final: 0, title: 0 })[what] += 1);
  for (let i = 0; i < runs && graph.final; i += 1) {
    const final = resolve(graph, (node, [a, b]) => (random() < prob(a.key, b.key, node.key) ? a.key : b.key))[graph.final];
    final.teams.forEach((t) => t && bump(t.key, "final"));
    if (final.winner) bump(final.winner, "title");
  }
  for (const t of Object.values(tally)) {
    t.final /= runs;
    t.title /= runs;
  }
  return tally;
}

// Teams knocked out: they lost a played match that has no lower bracket to drop into.
export function eliminated(graph) {
  const drops = new Set(graph.order.flatMap((k) => graph.nodes[k].feeds.filter((f) => f?.take === "L").map((f) => f.match)));
  const r = resolve(graph);
  return new Set(graph.order.filter((k) => r[k].decided && !drops.has(k)).map((k) => r[k].loser));
}

// VLR shows the bracket of one stage at a time and lists the stages newest first. The name of the stage this bracket
// decides, or null when it decides the title.
export const stageOf = ({ stages }) => {
  const shown = stages.find((s) => s.current);
  return shown && shown !== stages[0] ? shown.name : null;
};

// "Upper Quarterfinals" → "UQF", "Lower Round 1" → "LR1", "Grand Final" → "GF".
export const shortRound = (label = "") =>
  label
    .split(/\s+/)
    .map((w) => (/^\d+$/.test(w) ? w : /.+finals?$/i.test(w) ? `${w[0]}F` : w[0]))
    .join("")
    .toUpperCase();

// A label for an empty slot: "Winner of USF #2".
export function feedLabel(graph, feed) {
  const node = feed && graph.nodes[feed.match];
  if (!node) return "TBD";
  const col = graph.sections.flatMap((s) => s.cols).find((c) => c.keys.includes(node.key));
  const n = col.keys.length > 1 ? ` #${col.keys.indexOf(node.key) + 1}` : "";
  return `${feed.take === "W" ? "Winner" : "Loser"} of ${shortRound(col.label)}${n}`;
}
