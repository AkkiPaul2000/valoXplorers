// A hundred simulated series for the match hero (components/Sim.js), and where each one's dot lands.
// Positions are in hundredths of the stage's width: 5.6 between dots at full size, 17 at the bottom for labels.
const STEP = 5.6;
const TALLEST = 56;

// Chances as whole percentages that add up to 100: the ones closest to the next number are rounded up.
export function wholes(probs) {
  const out = probs.map((p) => Math.floor(p * 100));
  const left = probs.map((p, i) => ({ i, rest: p * 100 - out[i] })).sort((a, b) => b.rest - a.rest);
  for (const { i } of left.slice(0, 100 - out.reduce((a, b) => a + b, 0))) out[i] += 1;
  return out;
}

const maps = (score) => score.split("-").map(Number);
const lead = ({ score }) => maps(score)[0] - maps(score)[1];

// scores: [{ score: "2-1", prob }], team 1's maps first. Columns run from team 1's cleanest win to team 2's.
export function dropDots(scores, random = Math.random) {
  const cols = [...scores].sort((a, b) => lead(b) - lead(a)).map((s) => ({ ...s, side: lead(s) > 0 ? 1 : 2, n: 0 }));
  const landed = Array.from({ length: 100 }, () => {
    let r = random();
    let c = 0;
    while (c < cols.length - 1 && (r -= cols[c].prob) >= 0) c += 1;
    return [c, cols[c].n++];
  });

  // Dots shrink until the tallest column fits.
  const width = 100 / cols.length;
  const tallest = Math.max(...cols.map((c) => c.n));
  let step = STEP;
  let across = 1;
  for (; ; step *= 0.95) {
    across = Math.max(1, Math.floor((width - 2) / step));
    if (Math.ceil(tallest / across) * step <= TALLEST) break;
  }
  const centre = (c) => (c + 0.5) * width;
  return {
    wins: cols.filter((c) => c.side === 1).reduce((n, c) => n + c.n, 0),
    cols: cols.map((c, i) => ({
      side: c.side,
      n: c.n,
      x: centre(i),
      label: maps(c.score)
        .sort((a, b) => b - a)
        .join("–"),
    })),
    dots: landed.map(([c, i]) => ({
      side: cols[c].side,
      x: centre(c) + ((i % across) - (across - 1) / 2) * step - STEP / 2,
      y: 17 + Math.floor(i / across) * step,
      k: step / STEP,
    })),
  };
}
