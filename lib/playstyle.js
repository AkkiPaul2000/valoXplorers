// What kind of player the radar describes: the axis where they stand highest against their own role gives the name, and
// a clear weak side is said too. Clutch stays out of it, because VLR has no clutch numbers for one player in five.
const KINDS = {
  rating: ["Carry", "Rates higher", "rates lower"],
  fkpr: ["Opener", "Opens more rounds with a kill", "opens fewer rounds with a kill"],
  adr: ["Damage dealer", "Deals more damage", "deals less damage"],
  apr: ["Playmaker", "Hands out more assists", "hands out fewer assists"],
  fdpr: ["Survivor", "Dies first less often", "dies first more often"],
};

// axes, values: RADAR and radarProfile from lib/model. role: the plural to compare with, "initiators".
export function playstyle(axes, values, role) {
  const sides = axes.map(({ key }, i) => ({ kind: KINDS[key], at: values[i] })).filter((s) => s.kind);
  const best = sides.reduce((a, b) => (b.at > a.at ? b : a));
  const worst = sides.reduce((a, b) => (b.at < a.at ? b : a));
  const than = (share) => `than ${Math.min(99, share)}% of`;
  if (best.at <= 65 && worst.at >= 35) return { name: "All-rounder", text: `Stays close to the middle of the ${role} on every count, clutches aside.` };
  if (best.at < 50) return { name: "Quiet spell", text: `Sits below the middle of the ${role} on every count, clutches aside.` };
  const but = worst.at < 35 ? `, but ${worst.kind[2]} ${than(100 - worst.at)} them` : "";
  return { name: best.kind[0], text: `${best.kind[1]} ${than(best.at)} ${role}${but}.` };
}
