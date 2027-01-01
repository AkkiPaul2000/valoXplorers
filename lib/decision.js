// From a prediction to a decision: who's the favourite, how far to trust it, the case for and against, and what would change it.
// Pure, and every number comes from the prediction.
import { seriesChance, sigmoid } from "./model.js";
import { walk } from "./whatif.js";

// How clear a favourite is, by the win chance as a page shows it: 69.6% reads 70%, so it grades as 70%.
export const GRADES = [
  { key: "strong", label: "Clear favourite", min: 0.7 },
  { key: "lean", label: "Slight favourite", min: 0.6 },
  { key: "tossup", label: "Toss-up", min: 0 },
];
export const gradeOf = (p) => GRADES.find((g) => Math.round(Math.max(p, 1 - p) * 100) / 100 >= g.min);

const SETTLED = 10; // series before a rating says much
const plural = (n, word) => `${n || "no"} ${word}${n === 1 ? "" : "es"}`;

// pr: what predict() returned. t1, t2: the teams as they stood then, with together (series in a row with these five) and
// idle (days since their last one). Everything in the answer is seen from the favourite's side: swings and chances
// above 0.5 speak for it.
export function decide(pr, { t1, t2 }) {
  const first = pr.p >= 0.5;
  const [team, other] = first ? [t1, t2] : [t2, t1];
  const own = (p) => (first ? p : 1 - p);
  const p = own(pr.p);

  const factors = pr.factors
    .map((f) => ({ key: f.key, label: f.label, detail: f.detail, swing: first ? f.swing : -f.swing }))
    .filter((f) => Math.abs(f.swing) >= 0.005)
    .sort((x, y) => Math.abs(y.swing) - Math.abs(x.swing));

  // The series if every map played were the favourite's worst (or best) in the pool: only a question until the veto is out.
  const veto = (worst) => {
    const qs = pr.pool.map((m) => own(sigmoid(pr.base + m.edge))).sort((x, y) => (worst ? x - y : y - x));
    return seriesChance(qs.slice(0, pr.bo), pr.bo).win;
  };
  const open = !pr.score && !pr.vetoKnown && pr.pool.length >= pr.bo && veto(false) - veto(true) >= 0.01;
  const rating = pr.factors.find((f) => f.key === "rating");
  const others = factors.filter((f) => f.key !== "rating");
  // The series after the next map, won or lost. A decider settles it, so there's nothing to add there.
  const qs = pr.maps.map((m) => own(m.p));
  const [won, lost] = first ? (pr.score ?? [0, 0]) : [...(pr.score ?? [0, 0])].reverse();
  const after = (w, l) => seriesChance(qs, pr.bo, [won + w, lost + l]).win;
  const nextMap = won + lost + 1 < pr.bo && qs.length === pr.bo ? { n: won + lost + 1, win: after(1, 0), lose: after(0, 1) } : null;
  // What the chance would be with one thing different. All but the next map is about the chance from before the match.
  const tests = [
    !pr.score && rating && { label: "Team ratings alone", p: own(0.5 + rating.swing) },
    ...(!pr.score && others.length > 1 ? others : []).map((f) => ({ label: `Without ${f.label.toLowerCase()}`, p: own(walk(pr.factors, [f.key]).p) })),
    open && { label: `Every map goes ${other.tag}'s way`, p: veto(true) },
    open && { label: `Every map goes ${team.tag}'s way`, p: veto(false) },
    nextMap && { label: `${team.tag} win map ${nextMap.n}`, p: nextMap.win },
    nextMap && { label: `${team.tag} lose map ${nextMap.n}`, p: nextMap.lose },
  ].filter(Boolean);

  const both = [t1, t2];
  const risks = [
    ...both
      .filter((t) => t.history.length < SETTLED)
      .map((t) => `${t.name} has ${plural(t.history.length, "match")} on record, so its rating says little yet.`),
    ...both
      .filter((t) => t.history.length >= SETTLED && t.together < 5)
      .map((t) => `${t.name} changed its lineup: ${t.together ? plural(t.together, "match") : "no match"} together so far, and the rating is mostly the old one's.`),
    ...both.filter((t) => t.idle > 45).map((t) => `${t.name} last played ${Math.round(t.idle / 7)} weeks ago.`),
    t1.region !== t2.region && "They play in different regions, which seldom meet, so their ratings are harder to compare.",
    !pr.checks.lineups && "Not enough numbers from the last 90 days to compare the lineups.",
    !pr.checks.maps && "Fewer than 8 recent maps for a team, so the map chances are thin.",
    !pr.vetoKnown && !pr.score && pr.bo > 1 && "The veto isn't out: the maps are the model's guess.",
  ].filter(Boolean);

  return {
    side: first ? 1 : 2,
    team,
    other,
    p,
    grade: gradeOf(p),
    reasons: factors.filter((f) => f.swing > 0),
    doubts: factors.filter((f) => f.swing < 0),
    risks,
    tests,
    nextMap,
    // The likeliest way the favourite wins: near 50% the likeliest score of all can be the other side's.
    likely: pr.scores.find(({ score }) => (first ? score[0] > score[2] : score[2] > score[0]))?.score ?? null,
  };
}
