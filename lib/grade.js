// How far to trust a hit rate, and what luck alone does to it (components/Proof.js).

const Z = 1.96; // 95%

// Where the true rate probably sits once n matches came out at this one (Wilson interval).
export function likely(rate, n) {
  const k = Z ** 2 / n;
  const half = Z * Math.sqrt((rate * (1 - rate)) / n + k / (4 * n));
  return [(rate + k / 2 - half) / (1 + k), (rate + k / 2 + half) / (1 + k)];
}

// Did the favourites of a calibration bucket win as often as the model said, give or take luck?
export function verdict({ predicted, actual, n }) {
  const [lo, hi] = likely(actual, n);
  return predicted > hi ? "too sure" : predicted < lo ? "too cautious" : "in line";
}

// A hundred matches called at this rate, in the order they were played: true where the call was right.
export const playHundred = (rate, random = Math.random) => Array.from({ length: 100 }, () => random() < rate);

// Each match's place once the right calls have gathered at the front.
export function gather(right) {
  let front = 0;
  let back = right.filter(Boolean).length;
  return right.map((r) => (r ? front++ : back++));
}
