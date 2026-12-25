// Small statistics and layout for charts where every dot is a player or a team (components/DotMap.js).
// Points are { x, y } in pixels, y down.

const { abs, ceil, cos, floor, hypot, log10, min, PI, sin, sqrt } = Math;

export function median(xs) {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  return (sorted[ceil(mid) - 1] + sorted[floor(mid)]) / 2;
}

// How far two stats move together (Pearson): 1 in step, 0 no link, −1 opposite ways.
export function correlation(xs, ys) {
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const [mx, my] = [mean(xs), mean(ys)];
  const sum = (f) => xs.reduce((total, x, i) => total + f(x - mx, ys[i] - my), 0);
  return sum((a, b) => a * b) / (sqrt(sum((a) => a * a) * sum((_, b) => b * b)) || 1);
}

// Round numbers to mark an axis with, n at most.
export function ticks(lo, hi, n) {
  const power = 10 ** floor(log10((hi - lo) / n));
  const step = [1, 2, 5, 10].map((k) => k * power).find((s) => (hi - lo) / s <= n);
  const first = ceil(lo / step);
  return Array.from({ length: floor(hi / step) - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(9)));
}

// Where a dot may go, in dot widths, nearest first: its own place, then rings around it, or only up and down.
const RINGS = Array.from({ length: 97 }, (_, i) => [(ceil(i / 12) / 4) * cos((i * PI) / 6), (ceil(i / 12) / 4) * sin((i * PI) / 6)]);
const stack = (high) => Array.from({ length: floor(high * 8) + 1 }, (_, i) => [0, (i % 2 ? 0.25 : -0.25) * ceil(i / 2)]);

// Players share numbers (KAST has 22 values for 320 of them), so dots would hide each other. Whoever comes first keeps
// the exact place; the rest take the nearest free one, or in a crowd the least covered, at most two widths away.
// high: dots may only stack, up to that many widths above and below their place.
export function spread(points, width, high = 0) {
  const spots = high ? stack(high) : RINGS;
  const placed = [];
  for (const p of points) {
    const near = placed.filter((q) => abs(q.x - p.x) < 3 * width && abs(q.y - p.y) < ((high || 2) + 1) * width);
    let best = { room: -1 }; // squared distance to the closest dot
    for (const [dx, dy] of spots) {
      const [x, y] = [p.x + dx * width, p.y + dy * width];
      const room = near.reduce((least, q) => min(least, (x - q.x) ** 2 + (y - q.y) ** 2), width ** 2);
      if (room > best.room + 0.1) best = { x, y, room };
      if (room > width ** 2 - 0.1) break;
    }
    placed.push({ ...p, x: best.x, y: best.y });
  }
  return placed;
}

// The dot an arrow key leads to: the nearest one on that side. dx, dy: which way, −1, 0 or 1.
export function toward(points, from, dx, dy) {
  const steps = points.map((p) => ({ p, along: (p.x - from.x) * dx + (p.y - from.y) * dy, far: hypot(p.x - from.x, p.y - from.y) }));
  const ahead = steps.filter((s) => s.along > 0 && s.along >= s.far * sin(PI / 4) - 0.01);
  return ahead.length ? ahead.reduce((a, b) => (b.far < a.far ? b : a)).p : null;
}

// Whose name is written beside their dot: the n heaviest whose name stays inside the plane and covers no other name or
// dot. points also carry id, name and weight (0: never). Returns { id: "right" or "left" }.
export function nameTags(points, plane, n) {
  const tags = {};
  const boxes = points.map((p) => ({ id: p.id, x0: p.x - 6, x1: p.x + 6, y0: p.y - 6, y1: p.y + 6 }));
  const heavy = points.filter((p) => p.weight > 0).sort((a, b) => b.weight - a.weight);
  for (const p of heavy.slice(0, 3 * n)) {
    const long = 7.4 * p.name.length;
    const side = [
      ["right", p.x + 9],
      ["left", p.x - 9 - long],
    ].find(([, x0]) => x0 >= 0 && x0 + long <= plane && boxes.every((b) => b.id === p.id || b.x0 > x0 + long || b.x1 < x0 || b.y0 > p.y + 9 || b.y1 < p.y - 9));
    if (!side) continue;
    tags[p.id] = side[0];
    boxes.push({ x0: side[1], x1: side[1] + long, y0: p.y - 9, y1: p.y + 9 });
    if (Object.keys(tags).length === n) break;
  }
  return tags;
}
