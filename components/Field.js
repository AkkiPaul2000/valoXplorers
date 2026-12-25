// A hundred dots, filled column by column: one is one series in a hundred.
// runs: [[how many, kind]] from the left, dots without a kind stay unlit (.field in styles/play.css colours the kinds).

// Milliseconds until the nth dot lights up when both teams' dots race in from their own ends: quick at first, slower
// the further they get, so for a moment you can't tell who crosses the middle.
export const lightsAt = (n) => Math.round(2200 * (n / 100) ** 1.4);

export default function Field({ runs = [], race }) {
  const kinds = runs.flatMap(([n, kind]) => Array(n).fill(kind));
  return (
    <span className="field" data-race={race ? "" : undefined} aria-hidden="true">
      {Array.from({ length: 100 }, (_, i) => (
        <i key={i} data-k={kinds[i]} style={race ? { "--at": `${lightsAt(kinds[i] === "t2" ? 99 - i : i)}ms` } : undefined} />
      ))}
    </span>
  );
}
