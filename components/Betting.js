"use client";
// The betting desk (match page) and the bet journal (/betting). Bankroll, stake size and tracked bets stay in this
// browser. Plain on purpose: colour only says what a price is worth, and nothing here celebrates a stake.
import { useEffect, useState } from "react";
import { Link } from "./widgets";
import { AlertTriangle, Check, Plus, Trash2 } from "lucide-react";
import { altMarkets, bestPrices, bookName, ev, margin, stake } from "@/lib/betting";
import { settle } from "@/lib/journal";
import { load, save } from "@/lib/saved";
import Field from "./Field";
import { Empty, Verdict, pct, signed } from "./ui";
import { Odds, OddsFormat } from "./widgets";

const BANKROLL = "valoxplorers-bankroll";
const KELLY = "valoxplorers-kelly";
const BETS = "valoxplorers-bets";
const WINNERS = "valoxplorers-bet-results"; // { [match id]: winning side } of the matches you tracked a bet on

// 25, 21.60: whole or to the cent.
const money = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2, trailingZeroDisplay: "stripIfInteger" });

// What the words around a price mean: all of them under the board, only the verdicts in the desk, which spells out the rest.
export function PriceKey({ verdicts }) {
  const words = [
    ["Worth", "the price that matches our chance: 1 divided by it."],
    ["Pays", "the best price on offer, and the bookmaker that has it."],
    ["Expected return", "how much more it pays than it's worth, on average over many bets. A single bet still loses often."],
  ];
  return (
    <dl className="price-key">
      {[
        ...(verdicts ? [] : words),
        [<Verdict key="value" ev={0.03} />, "3% or more above its worth."],
        [<Verdict key="thin" ev={0} />, "0 to 3% above: too close to the doubt in our own estimate."],
        [<Verdict key="no" ev={-1} />, "below its worth. Most prices are."],
      ].map(([term, meaning], i) => (
        <div key={i}>
          <dt>{term}</dt>
          <dd>{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

// Is the price right? A dot is one series in a hundred: the ones this price needs to break even, and what our estimate
// has to spare or falls short of.
function PriceCheck({ side, n }) {
  const { team, prob, price } = side;
  const ours = Math.round(prob * 100);
  const needs = price ? Math.round(100 / price.odds) : ours;
  const gap = ours - needs;
  return (
    <div className="check">
      <div className="row between">
        <b className={`display t${n}`}>{team.name}</b>
        <Verdict ev={side.ev} />
      </div>
      <dl>
        <div>
          <dt>Pays</dt>
          <dd>{price ? <Odds value={price.odds} /> : "—"}</dd>
          <dd>{price ? bookName(price.book) : "no book yet"}</dd>
        </div>
        <div>
          <dt>Worth</dt>
          <dd>
            <Odds value={1 / prob} />
          </dd>
          <dd>our fair price</dd>
        </div>
        <div>
          <dt>Expected return</dt>
          <dd className={side.ev == null ? "" : side.ev >= 0 ? "win" : "loss"}>{side.ev == null ? "—" : `${signed(side.ev * 100, 1)}%`}</dd>
          <dd>{side.ev == null ? "needs a price" : `${signed(side.ev * 100, 2)} per 100 staked`}</dd>
        </div>
      </dl>
      <Field
        runs={[
          [Math.min(ours, needs), "has"],
          [Math.abs(gap), gap > 0 ? "spare" : "short"],
        ]}
      />
      <p className="small">
        We say <b>{pct(prob, 1)}</b>.{" "}
        {price && (
          <>
            This price needs <b>{pct(1 / price.odds, 1)}</b> to break even:{" "}
            <b className={gap > 0 ? "win" : gap < 0 ? "loss" : ""}>
              {gap > 0 ? `${gap} in 100 to spare` : gap < 0 ? `${-gap} in 100 short` : "about the same"}
            </b>
            .
          </>
        )}
      </p>
      <p className="tiny muted">
        Model alone {side.model == null ? "—" : pct(side.model)} · bookmakers {side.market == null ? "—" : pct(side.market)} without their margin
      </p>
    </div>
  );
}

// p, model, market: probabilities for team 1 (our estimate, the model alone, the books without margin).
export function BettingDesk({ matchId, event, t1, t2, books, p, model, market, scores, bo, warnings = [] }) {
  const [typed, setTyped] = useState("1000"); // the bankroll as typed, so the field can be emptied and retyped
  const [fraction, setFraction] = useState(0.25);
  const [tracked, setTracked] = useState([]);
  useEffect(() => {
    setTyped(String(load(BANKROLL, 1000)));
    setFraction(load(KELLY, 0.25));
  }, []);
  const bankroll = Math.max(0, Number(typed) || 0);
  const best = bestPrices(books);
  const lowest = Math.min(...books.map((b) => margin(b.odds)));
  const sides = [t1, t2].map((team, s) => {
    const prob = s ? 1 - p : p;
    const price = best[s];
    return {
      team,
      prob,
      model: model == null ? null : s ? 1 - model : model,
      market: market == null ? null : s ? 1 - market : market,
      price,
      ev: price ? ev(prob, price.odds) : null,
      stake: price ? stake(bankroll, prob, price.odds, fraction) : 0,
    };
  });
  // Without an edge there's no stake to suggest; logging a bet you placed anyway takes 1% of the bankroll.
  const amount = (side) => Math.round((side.stake || bankroll * 0.01) * 100) / 100;
  const track = (s) => {
    const { price } = sides[s];
    const bet = { at: Date.now(), match: matchId, event, teams: [t1.name, t2.name], side: s, book: price.book, odds: price.odds, stake: amount(sides[s]) };
    save(BETS, [...load(BETS, []), bet]);
    setTracked([...tracked, s]);
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      <OddsFormat />
      <div className="grid g2">
        {sides.map((side, s) => (
          <PriceCheck key={s} side={side} n={s + 1} />
        ))}
      </div>
      <PriceKey verdicts />

      {warnings.length > 0 && (
        <ul className="warnings">
          {warnings.map((w) => (
            <li key={w}>
              <AlertTriangle size={15} /> {w}
            </li>
          ))}
        </ul>
      )}

      <div className="calc">
        <div>
          <h3>Size a stake</h3>
          <label>
            <b>Your bankroll</b>
            <input
              className="input"
              type="number"
              inputMode="decimal"
              min="0"
              step="10"
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                if (Number(e.target.value) > 0) save(BANKROLL, Number(e.target.value));
              }}
            />
          </label>
          <p className="tiny muted">Money set aside for betting, that you can afford to lose. 18+ only.</p>
          <div className="seg" role="group" aria-label="Stake size" style={{ "--seg-c": "var(--yellow)" }}>
            {[
              [0.25, "¼ Kelly"],
              [0.5, "½ Kelly"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={fraction === value}
                onClick={() => {
                  setFraction(value);
                  save(KELLY, value);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="tiny muted">
            The Kelly rule sizes a bet by its edge, as if our estimate were exactly right. It isn&apos;t, so this takes{" "}
            {fraction === 0.5 ? "half of that, with bigger swings," : "a quarter of that"} and never more than 3% of your bankroll.
          </p>
        </div>
        <div>
          <Field runs={sides.map((side) => [side.stake > 0 ? Math.max(1, Math.round((100 * side.stake) / bankroll)) : 0, "stake"])} />
          <p className="tiny muted">One dot is 1% of your bankroll. The filled ones are what these stakes put at risk.</p>
          {sides.map((side, s) => (
            <div key={s} className="calc-side">
              <b className={`t${s + 1}`}>{side.team.name}</b>
              <output>{money(side.stake)}</output>
              <small>
                {!side.price
                  ? "No price yet."
                  : !bankroll
                    ? "Enter your bankroll to see a stake."
                    : side.stake > 0
                      ? `${pct(side.stake / bankroll, 1)} of your bankroll. Wins ${money(side.stake * (side.price.odds - 1))} or loses ${money(side.stake)}.`
                      : "No edge at this price, so no stake."}
              </small>
              {side.price && (
                <button type="button" className="btn" onClick={() => track(s)} disabled={tracked.includes(s) || !bankroll}>
                  {tracked.includes(s) ? <Check size={16} /> : <Plus size={16} />}
                  {tracked.includes(s) ? "In your journal" : side.stake > 0 || !bankroll ? "Track this bet" : `Track ${money(amount(side))} anyway`}
                </button>
              )}
            </div>
          ))}
          <p className="tiny muted" aria-live="polite">
            {tracked.length > 0 ? "Logged. " : "Tracking logs a bet you placed elsewhere, to see how your betting really goes. "}
            <Link href="/betting#journal">Open your journal</Link>
          </p>
        </div>
      </div>

      {books.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Bookmaker</th>
                <th className="num">{t1.tag}</th>
                <th className="num">{t2.tag}</th>
                <th className="num">Margin</th>
              </tr>
            </thead>
            <tbody>
              {books.map((b) => (
                <tr key={b.book}>
                  <td className="strong">{bookName(b.book)}</td>
                  {b.odds.map((o, s) => (
                    <td key={s} className={`num${best[s]?.book === b.book ? " best" : ""}`}>
                      <Odds value={o} />
                    </td>
                  ))}
                  <td className={`num${margin(b.odds) === lowest ? " best" : ""}`}>{pct(margin(b.odds), 1)}</td>
                </tr>
              ))}
              <tr className="fair">
                <td>Our fair price</td>
                <td className="num">
                  <Odds value={1 / p} />
                </td>
                <td className="num">
                  <Odds value={1 / (1 - p)} />
                </td>
                <td className="num dim">0%</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div>
        <h3 style={{ marginBottom: 4 }}>Fair prices for other markets</h3>
        <p className="tiny muted" style={{ marginBottom: 8 }}>
          From the scoreline odds above. A bookmaker&apos;s price only has value if it&apos;s higher than ours.
        </p>
        <div className="markets">
          {altMarkets(scores, bo, [t1.tag, t2.tag]).map((m, i) => (
            <div key={i} className="market">
              <b className="tiny muted">{m.name}</b>
              {m.sides.map((side) => (
                <div key={side.label} className="row between small">
                  <span>{side.label}</span>
                  <span className="row" style={{ gap: 10 }}>
                    <span className="dim">{pct(side.p)}</span>
                    <b className="display">
                      <Odds value={1 / side.p} />
                    </b>
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Bets tracked from the betting desk, settled against VLR's results. A result stays known here after it drops off VLR's
// list, which only goes back 50 matches: otherwise old losses would quietly go back to open.
// results: [{ id, winner: 0 | 1 | -1 }]
export function BetJournal({ results }) {
  const [bets, setBets] = useState([]);
  const [winners, setWinners] = useState({});
  useEffect(() => {
    const saved = load(BETS, []);
    const listed = Object.fromEntries(results.filter((r) => r.winner >= 0).map((r) => [r.id, r.winner]));
    const known = { ...load(WINNERS, {}), ...Object.fromEntries(saved.filter((b) => listed[b.match] != null).map((b) => [b.match, listed[b.match]])) };
    setBets(saved);
    setWinners(known);
    save(WINNERS, known);
  }, [results]);
  const j = settle(bets, winners);
  const remove = (bet) => {
    const next = bets.filter((b) => b.at !== bet.at);
    setBets(next);
    save(BETS, next);
  };
  const plus = (n) => `${n < 0 ? "−" : "+"}${money(Math.abs(n))}`;
  const tone = j.pl > 0 ? "win" : j.pl < 0 ? "loss" : "";

  if (!bets.length) {
    return <Empty>No bets tracked yet. Open a match&apos;s betting desk and press &ldquo;Track this bet&rdquo; on a side to log it here.</Empty>;
  }
  return (
    <div className="stack">
      <div className="bet-sums">
        {[
          ["Tracked", bets.length],
          ["Won–lost", j.settled ? `${j.won}–${j.settled - j.won}` : "—"],
          ["Profit / loss", j.settled ? plus(j.pl) : "—", tone],
          ["Return on stakes", j.roi == null ? "—" : `${signed(j.roi * 100, 1)}%`, tone],
        ].map(([label, value, cls]) => (
          <div key={label} className="stat-tile">
            <span className="tiny muted strong">{label}</span>
            <b className={cls}>{value}</b>
          </div>
        ))}
      </div>
      <div>
        {j.rows.toReversed().map((b) => (
          <div key={b.at} className="list-row bet">
            <span className="grow">
              <Link href={`/match/${b.match}`} prefetch={false}>
                {b.teams.join(" vs ")}
              </Link>
              <small>
                {money(b.stake)} on {b.teams[b.side]} at <Odds value={b.odds} /> with {bookName(b.book)} · {b.event}
              </small>
            </span>
            <b className={b.won == null ? "muted" : b.won ? "win" : "loss"}>{b.won == null ? "Open" : plus(b.pl)}</b>
            <button type="button" className="icon-btn" onClick={() => remove(b)} aria-label={`Remove ${b.teams.join(" vs ")} bet`}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
