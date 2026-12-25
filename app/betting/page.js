import { pageMeta } from "@/lib/site";
import { Link } from "@/components/widgets";
import { ArrowRight, BookOpen, NotebookPen, Scale, Store } from "lucide-react";
import { getBoard, getMarketRecord, getResults, safe, soon } from "@/lib/data";
import { bookName, margin, verdict } from "@/lib/betting";
import { BetJournal, PriceKey } from "@/components/Betting";
import { CardHead, Empty, Orb, Page, Responsible, SectionHead, Verdict, pct, shortDate, signed } from "@/components/ui";
import { AutoRefresh, Odds, OddsFormat } from "@/components/widgets";

export const metadata = pageMeta({
  title: "Valorant betting odds: best prices & value bets",
  description:
    "Valorant esports odds compared across bookmakers: the best price on every match, expected return against our model, bookmaker margins and Kelly stake sizing.",
  path: "/betting",
});
export const revalidate = 300;

const collecting = "Collecting bookmaker prices for recent matches. This fills in within a few minutes.";

// One dot per price or bet, so what looks good and what came of it are counted in the same unit.
function Dots({ groups }) {
  return (
    <span className="counts" role="img" aria-label={groups.map(([kind, n]) => `${n} ${kind.toLowerCase()}`).join(", ")}>
      {groups.flatMap(([kind, n]) => Array.from({ length: n }, (_, i) => <i key={kind + i} data-v={kind} />))}
    </span>
  );
}

const outcomes = (b) => [
  ["Won", b.won],
  ["Lost", b.bets - b.won],
];

// The two halves of the truth, side by side and the same size: how many prices look good, and how betting them has gone.
function Claims({ board, record }) {
  const verdicts = Object.groupBy(
    board.flatMap((m) => m.ev),
    verdict,
  );
  const groups = ["Value", "Thin", "No bet"].map((kind) => [kind, verdicts[kind]?.length ?? 0]);
  const [value, total] = [groups[0][1], board.length * 2];
  const b = record?.ours;
  return (
    <div className="grid g2">
      <section className="card claim">
        <h3>What looks good now</h3>
        <b>
          {value} of {total}
        </b>
        <p>best prices pay at least 3% more than we think they&apos;re worth.</p>
        <Dots groups={groups} />
        <p className="small muted">
          {groups[0][1]} value, {groups[1][1]} thin, {groups[2][1]} no bet. &ldquo;Value&rdquo; is what our estimate says, not a promise.
        </p>
      </section>
      <section className="card claim">
        <h3>How these bets have gone</h3>
        {!b ? (
          <Empty>{collecting}</Empty>
        ) : !b.bets ? (
          <Empty>None of the last {record.n} priced matches had a price like that, so there is nothing to grade yet.</Empty>
        ) : (
          <>
            <b className={b.roi < 0 ? "loss" : "win"}>{signed(b.roi * 100, 1)}%</b>
            <p>return from betting on every price like that on the last {record.n} priced matches.</p>
            <Dots groups={outcomes(b)} />
            <p className="small muted">
              {b.won} won, {b.bets - b.won} lost. {b.roi < 0 ? "These signals have been losing money." : "That's a small sample, not proof."}{" "}
              <a href="#record">See the full record</a>
            </p>
          </>
        )}
      </section>
    </div>
  );
}

// One match, a line per side. reach: the return at either end of the scale, the same for the whole board.
function BoardRow({ m, reach }) {
  return (
    <div className="bmatch">
      <Link
        href={`/match/${m.id}#betting`}
        prefetch={false}
        className="stretch"
        aria-label={`${m.teams.map((t) => t.name).join(" vs ")}: open the betting desk`}
      >
        <b>{m.eta ? `in ${m.eta}` : "Soon"}</b>
        <span className="small muted">{m.event}</span>
        <span className="small strong">
          Betting desk <ArrowRight size={14} />
        </span>
      </Link>
      {m.teams.map((t, s) => {
        const [p, ev] = [s ? 1 - m.p : m.p, m.ev[s]];
        return (
          <div key={s} className="bside">
            <span className="bteam">
              <Orb src={t.logo} size={32} name={t.name} />
              <b>{t.name}</b>
            </span>
            <span>
              <small>We say</small> {pct(p)}
            </span>
            <span>
              <small>Worth</small> <Odds value={1 / p} />
            </span>
            <span>
              <small>Pays</small>{" "}
              <b>
                <Odds value={m.best[s].odds} />
              </b>{" "}
              <em>{bookName(m.best[s].book)}</em>
            </span>
            <span className="edge" data-v={verdict(ev)} aria-hidden="true" style={{ "--at": `${50 + (50 * ev) / reach}%`, "--good": `${50 + 1.5 / reach}%` }} />
            <b className={ev >= 0 ? "win" : "loss"}>
              <small>Expected return</small> {signed(ev * 100, 1)}%
            </b>
            <Verdict ev={ev} />
          </div>
        );
      })}
    </div>
  );
}

// Each book across the board: its average margin and how often it has the best price on a side.
function Books({ board }) {
  const stats = {};
  for (const m of board) {
    for (const b of m.books) {
      const s = (stats[b.book] ??= { book: b.book, n: 0, margin: 0, best: 0 });
      s.n += 1;
      s.margin += margin(b.odds);
      s.best += m.best.filter((x) => x.book === b.book).length;
    }
  }
  const rows = Object.values(stats)
    .map((s) => ({ ...s, margin: s.margin / s.n }))
    .sort((a, b) => a.margin - b.margin);
  if (!rows.length) return <Empty>No bookmaker prices on the board right now.</Empty>;
  return (
    <>
      <p className="small muted" style={{ marginBottom: 8 }}>
        Lower margin means better prices on average. Right now <b style={{ color: "var(--text)" }}>{bookName(rows[0].book)}</b> keeps the least, but the best
        price changes match to match, so compare every time.
      </p>
      <div className="table-wrap books">
        <table>
          <thead>
            <tr>
              <th>Bookmaker</th>
              <th className="num">Avg margin</th>
              <th className="num">Best price</th>
              <th className="num">Matches</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={s.book}>
                <td className="strong">{bookName(s.book)}</td>
                <td className={`num${i === 0 ? " best" : ""}`}>{pct(s.margin, 1)}</td>
                <td className="num">
                  {s.best} of {board.length * 2}
                </td>
                <td className="num">{s.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tiny dim" style={{ marginTop: 10 }}>
        These are the books VLR lists. Availability and licensing differ by country; other books and exchanges price these matches too.
      </p>
    </>
  );
}

// One unit on every side with 3%+ expected return: what that returned on recent matches.
function Betted({ label, b }) {
  return (
    <div className="betted">
      <b className="small">{label}</b>
      <b className={`display ${b.roi == null ? "" : b.roi >= 0 ? "win" : "loss"}`}>{b.roi == null ? "—" : `${signed(b.roi * 100, 1)}%`}</b>
      <Dots groups={outcomes(b)} />
      <span className="small muted">
        {b.bets} bets · {b.bets ? pct(b.won / b.bets) : "—"} won
      </span>
    </div>
  );
}

function MarketRecord({ r }) {
  if (!r) return <Empty>{collecting}</Empty>;
  const booksSharper = r.market.brier <= r.model.brier;
  return (
    <div className="stack" style={{ gap: 14 }}>
      <p className="small">
        On the {r.n} latest priced matches between top teams ({shortDate(r.from)} – {shortDate(r.to)}),{" "}
        <b>{booksSharper ? "the bookmakers forecast better than the rating model" : "the rating model forecast better than the bookmakers"}</b>: Brier score{" "}
        {r.model.brier.toFixed(3)} for the model, {r.market.brier.toFixed(3)} for the books (lower is better).
      </p>
      <Betted label="Our estimate (what the desk and board use)" b={r.ours} />
      <Betted label="Rating model alone" b={r.raw} />
      <p className="tiny muted">
        Return on one unit per bet, taking every side with 3%+ expected return at the books&apos; average closing price. VLR keeps only the winner&apos;s price,
        so the loser&apos;s is rebuilt from a {pct(r.margin)} margin. {r.n} matches is a small sample: read it as a warning light, not proof.
      </p>
    </div>
  );
}

export default async function Betting() {
  const [board, results, record] = await Promise.all([getBoard().catch(() => []), safe(getResults(), []), soon(getMarketRecord(), 2500, null)]);
  const sorted = [...board].sort((a, b) => Math.max(...b.ev) - Math.max(...a.ev));
  const reach = Math.max(0.1, ...board.flatMap((m) => m.ev.map(Math.abs))) * 1.06;
  const finished = results.map((m) => ({ id: m.id, winner: m.teams.findIndex((t) => t.winner) }));
  return (
    <Page>
      <SectionHead
        level={1}
        eyebrow={<AutoRefresh at={Date.now()} every={revalidate} />}
        title={
          <>
            Valorant odds: <span className="hl">are they fair?</span>
          </>
        }
        sub="The best price on every upcoming match next to what we think it's worth, and which bookmaker keeps the least. Open a match for the full desk, with stakes and other markets."
      />
      <Responsible />

      <section className="stack">
        <SectionHead title="Value board" />
        {sorted.length ? (
          <>
            <Claims board={board} record={record} />
            <div className="card">
              <div className="board-top">
                <p className="small muted">
                  Sorted by expected return at the best price. Our estimate here is the rating model pooled with the books; a match&apos;s own page adds
                  lineups, maps and head-to-head, so its number can differ.
                </p>
                <OddsFormat />
              </div>
              <div className="board">
                <div className="bhead" aria-hidden="true">
                  {["Match", "Side", "We say", "Worth", "Pays", "Expected return"].map((label) => (
                    <span key={label}>{label}</span>
                  ))}
                </div>
                {sorted.map((m) => (
                  <BoardRow key={m.id} m={m} reach={reach} />
                ))}
              </div>
              <PriceKey />
            </div>
          </>
        ) : (
          <Empty>No upcoming match has bookmaker prices on VLR right now.</Empty>
        )}
      </section>

      <div className="grid g2" style={{ alignItems: "start" }}>
        <section className="card reveal">
          <CardHead
            icon={<Store size={18} />}
            color="var(--yellow)"
            title="Which bookmaker"
            info="Margin: 1/price₁ + 1/price₂ − 1, what the book keeps on each match."
          />
          <Books board={board} />
        </section>
        <section id="record" className="card reveal">
          <CardHead
            icon={<Scale size={18} />}
            color="var(--mint)"
            title="Model vs bookmakers"
            info="Does betting the model's edges beat the books? Graded on matches the model's ratings date from before, against VLR's recorded pre-match prices."
          />
          <MarketRecord r={record} />
        </section>
      </div>

      <section id="journal" className="card reveal">
        <CardHead
          icon={<NotebookPen size={18} />}
          color="var(--orange)"
          title="Your bet journal"
          info="Bets you track from a match's betting desk, settled against VLR's results. Kept in this browser only."
        />
        <BetJournal results={finished} />
      </section>

      <section className="card reveal">
        <CardHead icon={<BookOpen size={18} />} title="How to read this" />
        <ul className="take">
          <li>
            <b>Expected return</b> is our probability × the price − 1. +5% means that price pays 5% more than our estimate says it should; it&apos;s an average
            over many bets, and any single bet still loses often.
          </li>
          <li>
            <b>Margin</b> is what a book keeps. At a 7% margin the bookmakers&apos; prices add up to 107%, so an edge has to clear that before it&apos;s worth
            anything. Always take the best price on offer.
          </li>
          <li>
            <b>Stakes</b> follow the Kelly rule, which sizes a bet by its edge. Full Kelly assumes our numbers are exactly right and they aren&apos;t, so the
            desk uses a quarter (or half) of it and never more than 3% of your bankroll.
          </li>
          <li>
            <b>Value</b> means +3% or better, <b>thin</b> 0–3%, <b>no bet</b> below zero. Most prices are no bet, and that&apos;s the point.
          </li>
        </ul>
      </section>
    </Page>
  );
}
