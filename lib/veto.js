// Finishing a veto someone else started, for the veto lab (components/VetoLab.js).

// steps: what's been banned and picked so far. script: [{ team, action }], who does what at every step before
// the decider. The steps nobody has played yet go the way the model plays them (simulateVeto in lib/model.js):
// each side bans the map left it plays least and picks the one it plays most (vetoWorth). The last map is the decider.
export function finishVeto(steps, script, pool, worth) {
  const left = pool.filter((map) => !steps.some((s) => s.map === map));
  const rest = script.slice(steps.length).map(({ team, action }) => {
    const value = (map) => worth(map, team) * (action === "ban" ? -1 : 1);
    const map = left.reduce((x, y) => (value(y) > value(x) ? y : x));
    left.splice(left.indexOf(map), 1);
    return { team, action, map };
  });
  return [...steps, ...rest, ...left.map((map) => ({ team: 0, action: "decider", map }))];
}
