import assert from "node:assert/strict";
import test from "node:test";
import { altMarkets, bestPrices, bettingBacktest, ev, formatOdds, kelly, margin, stake } from "./betting.js";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("prices, margins and stakes", () => {
  // GG.BET on NRG vs LOUD: 1.81 / 1.92.
  close(margin([1.81, 1.92]), 1 / 1.81 + 1 / 1.92 - 1);
  close(ev(0.6, 2), 0.2);
  close(kelly(0.6, 2), 0.2);
  assert.equal(kelly(0.4, 2), 0); // no edge, no bet
  close(stake(1000, 0.6, 2), 30); // quarter Kelly is 5%, capped at 3%
  close(stake(1000, 0.52, 2), 1000 * 0.25 * 0.04);
  const best = bestPrices([
    { book: "ggbet", odds: [1.81, 1.92] },
    { book: "rainbet", odds: [1.76, 2.02] },
  ]);
  assert.deepEqual(best, [
    { book: "ggbet", odds: 1.81 },
    { book: "rainbet", odds: 2.02 },
  ]);
});

test("odds formats", () => {
  assert.equal(formatOdds(1.81), "1.81");
  assert.equal(formatOdds(1.81, "american"), "−123");
  assert.equal(formatOdds(2.5, "american"), "+150");
  assert.equal(formatOdds(1.8, "fractional"), "4/5");
  assert.equal(formatOdds(2, "fractional"), "1/1");
  assert.equal(formatOdds(4, "implied"), "25%");
  assert.equal(formatOdds(null), "—");
});

test("other markets come from scoreline probabilities", () => {
  const scores = [
    { score: "2-0", prob: 0.3 },
    { score: "2-1", prob: 0.25 },
    { score: "1-2", prob: 0.2 },
    { score: "0-2", prob: 0.25 },
  ];
  const [h1, h2, total, correct] = altMarkets(scores, 3, ["NRG", "LOUD"]);
  assert.deepEqual(h1.sides, [
    { label: "NRG −1.5", p: 0.3 },
    { label: "LOUD +1.5", p: 0.7 },
  ]);
  close(h2.sides[0].p, 0.25);
  assert.equal(h2.sides[0].label, "LOUD −1.5");
  close(total.sides[0].p, 0.45); // over 2.5 maps = the series goes to a decider
  assert.equal(correct.sides[0].label, "NRG 2–0");
  // Bo5 has handicaps at 1.5 and 2.5 and totals at 3.5 and 4.5.
  const bo5 = altMarkets([{ score: "3-0", prob: 1 }], 5, ["A", "B"]);
  assert.deepEqual(
    bo5.map((m) => m.name),
    ["Map handicap 1.5", "Map handicap 1.5", "Map handicap 2.5", "Map handicap 2.5", "Total maps 3.5", "Total maps 4.5", "Correct score"],
  );
});

test("betting backtest bets only real edges and settles them at the price taken", () => {
  const rows = [
    { p: 0.7, y: 1, odds: [1.8, 2.0] }, // EV +26%: bet side 1, wins 0.8
    { p: 0.7, y: 0, odds: [1.8, 2.0] }, // same bet, loses 1
    { p: 0.5, y: 1, odds: [1.9, 1.9] }, // EV −5% both ways: no bet
    { p: 0.2, y: 0, odds: [1.5, 2.6] }, // side 2 EV +108%: bet, wins 1.6
  ];
  const r = bettingBacktest(rows);
  assert.equal(r.bets, 3);
  assert.equal(r.won, 2);
  close(r.profit, 0.8 - 1 + 1.6);
  close(r.roi, 1.4 / 3);
});
