// Reading headlines: what kind of story it is, which rated teams it names, and the poster it gets when it has no picture.

const MOVE =
  /free agen|part(s|ed)? ways|\b(leaves?|adds?|signs?|joins?|releases?|departs?|bench(es)?|promotes?|acquires?|retires?|roster|transfer|loan|coach)\b|explore options|step(s|ped)? (down|away)/i;
const MATCH =
  /\b\d[-–]\d\b|eliminat|defeat|\bbeat|swe(ep|pt)|comeback|\b(advances?|survives?|silences?|upsets?|victory|wins?|secures?|locks|downs|stuns?|edges)\b|stay alive|hopes alive|shuts? down|playoff (spot|slot)|reach(es)? playoffs/i;

export const kindOf = (title) => (MOVE.test(title) ? "move" : MATCH.test(title) ? "match" : "other");

// What's left of a name in a headline, unless that's an ordinary word: "Team Liquid" → "Liquid", "G2 Esports" → "G2".
const short = (name) => name.replace(/^Team /, "").replace(/ (Esports|Gaming|Corp|RedForce)$/i, "");
const WORDS = /^(Global|Solid|Spirit|Secret|Nova|Oasis|University)$/;
// "JD Gaming" → "JDG", "Xi Lai Gaming" → "XLG".
const initials = (name) =>
  name
    .split(" ")
    .map((w) => (w === w.toUpperCase() ? w : w[0]))
    .join("");

// teams: [{ id, name }], best first: the better team keeps a short name two of them share. Returns a function from a
// text to the teams it names.
export function teamFinder(teams) {
  const named = teams.filter((t) => t.name);
  const names = new Map(named.map((t) => [t.name, t]));
  for (const t of named) {
    for (const alias of [short(t.name), initials(t.name)]) {
      if (alias.length > (alias === initials(t.name) ? 2 : 1) && !WORDS.test(alias) && !names.has(alias)) names.set(alias, t);
    }
  }
  if (!names.size) return () => [];
  const any = [...names.keys()].sort((a, b) => b.length - a.length).map((name) => name.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${any.join("|")})(?![\\p{L}\\p{N}])`, "gu");
  return (text) => [...new Set([...text.matchAll(pattern)].map(([name]) => names.get(name)))];
}

// The story's subject set as wide as the cover, one word a line: short words wide, long ones narrow, which is what the
// display font is made for. Sizes are for a 160 × 90 cover with a 9 margin; a letter is about 0.0067 of the font size
// wide per percent of stretch and 0.68 high.
const WIDE = 142;
export function poster(title) {
  const words = title.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]+$/u, "").replace(/['’]s$/, ""));
  const start = Math.max(
    0,
    words.findIndex((w) => !/^(a|an|the|how|why)$/i.test(w)),
  );
  const subject = words.slice(start, start + (/^[\p{Lu}\p{N}]/u.test(words[start + 1] ?? "") ? 2 : 1));
  const most = subject.length > 1 ? 47 : 84;
  let y = 79;
  return subject.reverse().map((word) => {
    const size = Math.min(most, WIDE / (0.335 * word.length));
    const line = {
      word,
      y: +y.toFixed(1),
      size: +size.toFixed(1),
      stretch: Math.round(Math.min(150, Math.max(50, WIDE / (0.0067 * size * word.length)))),
      width: WIDE,
    };
    y -= size * 0.68 + 8;
    return line;
  });
}
