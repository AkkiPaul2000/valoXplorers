// Betting maths on decimal odds, for the betting desk and the value board. Pure, so it runs in the
// browser too. p is always the probability of the side being priced.

// Display names for the books VLR lists, keyed by their logo file name.
const BOOKS = { ggbet: "GG.BET", thunderpick: "Thunderpick", rainbet: "Rainbet", shuffle: "Shuffle" };
export const bookName = (book) => BOOKS[book] ?? book.charAt(0).toUpperCase() + book.slice(1);

// Value from +3% expected return; under that the price barely covers the doubt in our own estimate.
export const verdict = (e) => (e == null ? "No price" : e >= 0.03 ? "Value" : e >= 0 ? "Thin" : "No bet");

// What a book keeps on a two-way market: 0.07 means a 7% margin.
export const margin = ([a, b]) => 1 / a + 1 / b - 1;
// Expected profit per unit staked.
export const ev = (p, odds) => p * odds - 1;
// Kelly: the bankroll share that grows money fastest if p is exactly right (0 without an edge).
export const kelly = (p, odds) => Math.max(0, (p * odds - 1) / (odds - 1));
// Fractional Kelly with a cap, because p is an estimate: a quarter of Kelly, never over 3% of the bankroll.
export const stake = (bankroll, p, odds, fraction = 0.25, cap = 0.03) => bankroll * Math.min(cap, fraction * kelly(p, odds));

// The highest price on each side across books: [{ book, odds } | null, same for side 2].
export const bestPrices = (books) =>
  [0, 1].map((s) => books.reduce((best, b) => (b.odds[s] > (best?.odds ?? 1) ? { book: b.book, odds: b.odds[s] } : best), null));

// Closest fraction with a denominator up to 20: 0.8 → 4/5, 1 → 1/1 (evens).
function toFraction(x) {
  let best = [Math.round(x), 1];
  for (let d = 2; d <= 20; d += 1) {
    const n = Math.round(x * d);
    if (Math.abs(n / d - x) < Math.abs(best[0] / best[1] - x) - 1e-9) best = [n, d];
  }
  return best;
}

// Decimal odds in the reader's format: decimal 1.81, American −123, fractional 13/16, implied 55%.
export function formatOdds(odds, format = "decimal") {
  if (!(odds > 1)) return "—";
  if (format === "american") return odds >= 2 ? `+${Math.round((odds - 1) * 100)}` : `−${Math.round(100 / (odds - 1))}`;
  if (format === "fractional") return toFraction(odds - 1).join("/");
  if (format === "implied") return `${Math.round(100 / odds)}%`;
  return odds.toFixed(2);
}

// Markets VLR's books don't list here, priced from the scoreline probabilities (team 1's side:
// [{ score: "2-1", prob }]): map handicaps, total maps and correct score.
export function altMarkets(scores, bo, [n1, n2]) {
  const need = Math.ceil(bo / 2);
  const rows = scores.map(({ score, prob }) => {
    const [x, y] = score.split("-").map(Number);
    return { x, y, prob };
  });
  const sum = (f) => rows.filter(f).reduce((s, r) => s + r.prob, 0);
  const markets = [];
  for (let h = 1.5; h < need; h += 1) {
    const p1 = sum((r) => r.x - r.y > h);
    const p2 = sum((r) => r.y - r.x > h);
    markets.push({
      name: `Map handicap ${h}`,
      sides: [
        { label: `${n1} −${h}`, p: p1 },
        { label: `${n2} +${h}`, p: 1 - p1 },
      ],
    });
    markets.push({
      name: `Map handicap ${h}`,
      sides: [
        { label: `${n2} −${h}`, p: p2 },
        { label: `${n1} +${h}`, p: 1 - p2 },
      ],
    });
  }
  for (let t = need + 0.5; t < bo; t += 1) {
    const over = sum((r) => r.x + r.y > t);
    markets.push({
      name: `Total maps ${t}`,
      sides: [
        { label: `Over ${t}`, p: over },
        { label: `Under ${t}`, p: 1 - over },
      ],
    });
  }
  markets.push({
    name: "Correct score",
    sides: [...rows].sort((a, b) => b.prob - a.prob).map((r) => ({ label: r.x > r.y ? `${n1} ${r.x}–${r.y}` : `${n2} ${r.y}–${r.x}`, p: r.prob })),
  });
  return markets;
}

// Betting a forecast on finished matches. rows: [{ p: P(side 1), y: 1 if side 1 won, odds: [side 1,
// side 2] pre-match decimal }]. One unit on every side with at least `threshold` expected return.
export function bettingBacktest(rows, threshold = 0.03) {
  let bets = 0;
  let won = 0;
  let profit = 0;
  for (const { p, y, odds } of rows) {
    const edges = [ev(p, odds[0]), ev(1 - p, odds[1])];
    const side = edges[0] >= edges[1] ? 0 : 1;
    if (edges[side] < threshold) continue;
    bets += 1;
    if ((side === 0) === (y === 1)) {
      won += 1;
      profit += odds[side] - 1;
    } else profit -= 1;
  }
  return { bets, won, profit, roi: bets ? profit / bets : null };
}
