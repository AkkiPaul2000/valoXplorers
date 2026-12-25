// The bet journal's arithmetic (components/Betting.js). bets, as saved in the browser:
// [{ at, match, event, teams, side: 0 | 1, book, odds, stake }]. winners: { [match id]: 0 | 1 }, the finished ones.
const sum = (list, key) => list.reduce((total, b) => total + b[key], 0);

export function settle(bets, winners) {
  const rows = bets.map((b) => {
    const won = winners[b.match] == null ? null : winners[b.match] === b.side; // null: still open
    return { ...b, won, pl: won == null ? 0 : won ? b.stake * (b.odds - 1) : -b.stake };
  });
  const done = rows.filter((b) => b.won != null);
  const staked = sum(done, "stake");
  const pl = sum(done, "pl");
  return { rows, settled: done.length, won: done.filter((b) => b.won).length, pl, roi: staked ? pl / staked : null };
}
