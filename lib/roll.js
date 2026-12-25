// One possible future of a bracket ("Roll the rest" in components/Bracket.js): every match still to play goes
// to a coin weighted by the model's odds. Pure; played results never change.
import { resolve } from "./bracket.js";

// prob(a, b, match): the chance that team a beats team b there, by team and match key. Returns
//   winners   { match: team } for the matches still to play
//   wave      { match: 1, 2, 3… }: the round of the reveal it belongs to, after everything that feeds it
//   out       { team: match } for the teams this future sends home
//   champion  a team key, or null when the bracket can't be played to the end
export function rollBracket(graph, prob, random = Math.random) {
  const r = resolve(graph, (node, [a, b]) => (random() < prob(a.key, b.key, node.key) ? a.key : b.key));
  const open = graph.order.filter((k) => !r[k].decided && r[k].winner);
  const drops = new Set(graph.order.flatMap((k) => graph.nodes[k].feeds.filter((f) => f?.take === "L").map((f) => f.match)));
  const wave = {};
  for (const k of open) wave[k] = 1 + Math.max(0, ...graph.nodes[k].feeds.map((f) => wave[f?.match] ?? 0));
  return {
    winners: Object.fromEntries(open.map((k) => [k, r[k].winner])),
    wave,
    waves: Math.max(0, ...Object.values(wave)),
    out: Object.fromEntries(open.filter((k) => !drops.has(k)).map((k) => [r[k].loser, k])),
    champion: r[graph.final]?.winner ?? null,
  };
}
