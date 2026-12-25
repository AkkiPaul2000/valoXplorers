// From a prediction to a decision: who to pick, how far to trust it, the case for and against, and what
// would change it. Pure, and every number comes from the prediction or from held-out matches.
import { bestPrices, ev } from "./betting.js";
import { likely } from "./grade.js";
import { isRanked, seriesOdds, sigmoid } from "./model.js";

// How firm a call is, by the favourite's win probability as a page shows it: 69.6% reads 70%, so it grades as 70%.
export const GRADES = [
  { key: "strong", label: "Strong pick", min: 0.7 },
  { key: "lean", label: "Lean", min: 0.6 },
  { key: "tossup", label: "Toss-up", min: 0 },
];
export const gradeOf = (p) => GRADES.find((g) => Math.round(Math.max(p, 1 - p) * 100) / 100 >= g.min);

const hitRate = (favs) => {
  const won = favs.filter((f) => f.won).length;
  const [lo, hi] = favs.length ? likely(won / favs.length, favs.length) : [0, 1];
  return { n: favs.length, won, rate: favs.length ? won / favs.length : null, lo, hi };
};
const favourites = (calls) => calls.map(([p, y, both]) => ({ p: Math.max(p, 1 - p), won: p >= 0.5 === (y === 1), both }));

// The record behind a call. calls: the backtest's held-out predictions, [[p, y, both ranked?]]. Looks at favourites
// this strong (within 5 points) in the same kind of match, two ranked teams or not, since the two behave
// differently; with under 50 of those, at every call of the same grade there.
export function callsLike(calls, p, both = true) {
  const kind = favourites(calls).filter((f) => f.both === both);
  const near = kind.filter((f) => Math.abs(f.p - Math.max(p, 1 - p)) <= 0.05);
  return hitRate(near.length >= 50 ? near : kind.filter((f) => gradeOf(f.p) === gradeOf(p)));
}

// The same, grade by grade.
export const gradeRecord = (calls) => GRADES.map((g) => ({ ...g, ...hitRate(favourites(calls).filter((f) => gradeOf(f.p) === g)) }));

// VLR rates each lineup on its own. When enough players leave, a team starts over near 1600, and its page keeps the old
// series beside the new one. In the first 15 matches after its placement ones, favourites that ratings alone put at 60% or more
// against a team that had lost 100 or more that way won 122 of 181, where the ratings expect 134. Giving part of the old Elo
// back was tested, but turned more calls wrong (29) than right (22), so it's a warning and not a correction. Returns the Elo a
// young series replaced, or null. The first series that fits is the team's own: further down VLR can show one that lives on
// elsewhere (NRG's is on ENVY's page).
export function startedOver({ rating, history = [], histories = [] }) {
  if (!rating || history.length >= 15) return null;
  const start = history[0]?.date ?? Date.now(); // none yet: VLR's first few matches only place a lineup, and have no Elo change
  const last = histories.map((h) => h.at(-1)).find((h) => h?.rating && h.date < start && h.date > start - 200 * 864e5);
  const before = last ? last.rating + last.delta : 0;
  return before - rating >= 100 ? before : null;
}

// pr: what predict() returned. Everything in the answer is seen from the pick's side: swings and odds
// above 0.5 favour the pick.
export function decide(pr, { t1, t2, books = [], calls = [], ranked = true, elite = false }) {
  const first = pr.p >= 0.5;
  const [team, other] = first ? [t1, t2] : [t2, t1];
  const own = (p) => (first ? p : 1 - p);
  const p = own(pr.p);

  const factors = pr.factors
    .map((f) => ({ key: f.key, label: f.label, detail: f.detail, swing: first ? f.swing : -f.swing }))
    .filter((f) => Math.abs(f.swing) >= 0.005)
    .sort((x, y) => Math.abs(y.swing) - Math.abs(x.swing));

  // The series if every map played were the pick's worst (or best) in the pool: only a question until the veto is out.
  const veto = (worst) => {
    const qs = pr.pool.map((m) => own(sigmoid(pr.base + m.edge))).sort((x, y) => (worst ? x - y : y - x));
    return seriesOdds(qs.slice(0, pr.bo), pr.bo).win;
  };
  const open = !pr.score && !pr.vetoKnown && pr.pool.length >= pr.bo && veto(false) - veto(true) >= 0.01;
  const rating = pr.factors.find((f) => f.key === "rating");
  // What the odds would be with one thing different. All of it is about odds from before the match.
  const tests = pr.score
    ? []
    : [
        rating && { label: "Team ratings alone", p: own(0.5 + rating.swing) },
        pr.market != null && { label: "Ignoring the bookmakers", p: own(pr.model) },
        pr.market != null && { label: "Bookmakers alone", p: own(pr.market) },
        open && { label: `Every map goes ${other.tag}'s way`, p: veto(true) },
        open && { label: `Every map goes ${team.tag}'s way`, p: veto(false) },
      ].filter(Boolean);
  // The series after the next map, won or lost. A decider settles it, so there's nothing to add there.
  const qs = pr.maps.map((m) => own(m.p));
  const [won, lost] = first ? (pr.score ?? [0, 0]) : [...(pr.score ?? [0, 0])].reverse();
  const after = (w, l) => seriesOdds(qs, pr.bo, [won + w, lost + l]).win;
  const nextMap = won + lost + 1 < pr.bo && qs.length === pr.bo ? { n: won + lost + 1, win: after(1, 0), lose: after(0, 1) } : null;

  const names = (list) => list.map((t) => t.name).join(" and ");
  const unrated = [t1, t2].filter((t) => !t.rating);
  const unranked = [t1, t2].filter((t) => t.rating && (t.seen || t.rank === null));
  const risks = [
    unrated.length > 0 && `VLR hasn't rated ${names(unrated)}, so the model has little to go on.`,
    // seen: the team's page has no Elo, so it's the last one: VLR's ranking's, or from their last match against a team we track
    ...unranked.map(
      (t) =>
        `${t.seen ? `VLR's page for ${t.name} shows no Elo right now; the model goes by the last one seen (${t.rating}) and` : `VLR doesn't rank ${t.name} right now; the model`} ${isRanked(t) ? `counts it as a top-10 team${t.rank ? "" : " because of its rating"}` : "holds the missing rank against it"}.`,
    ),
    ...[t1, t2]
      .filter(startedOver)
      .map(
        (t) =>
          `${t.name} has a new lineup, so VLR started its Elo over (${startedOver(t)} before, ${t.rating} now) and the rating says little about it yet.${t === other && p >= 0.6 && pr.market == null && !pr.score ? " Favourites at 60% or more on ratings alone won 67% of the time against teams like that, not the 74% the ratings gave them." : ""}`,
      ),
    pr.split && "The model and the bookmakers pick different winners.",
    elite && "Both teams are elite, where ratings separate sides poorly.",
    !pr.checks.market && "No bookmaker prices to check this against.",
    !pr.checks.lineups && "Not enough 90-day stats to compare the lineups.",
    !pr.checks.maps && "Fewer than 8 recent maps for a team, so the map odds are thin.",
    !pr.vetoKnown && pr.bo > 1 && "VLR hasn't posted the veto: maps are the model's guess.",
  ].filter(Boolean);

  const best = bestPrices(books)[first ? 0 : 1];
  return {
    side: first ? 1 : 2,
    team,
    other,
    p,
    grade: gradeOf(p),
    like: callsLike(pr.score || !pr.checks.rating ? [] : calls, p, ranked), // the record: rated teams, odds from before the match
    reasons: factors.filter((f) => f.swing > 0),
    doubts: factors.filter((f) => f.swing < 0),
    risks,
    tests,
    holds: tests.filter((t) => t.p >= 0.5).length,
    nextMap,
    // The likeliest way the pick wins: near 50% the likeliest score of all can be the other side's.
    likely: pr.scores.find(({ score }) => (first ? score[0] > score[2] : score[2] > score[0]))?.score ?? null,
    price: { fair: 1 / p, best, ev: best ? ev(p, best.odds) : null },
  };
}
