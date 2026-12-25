import { Link } from "@/components/widgets";
import { AlertTriangle, ChartNoAxesColumn, Check, CircleGauge, History, Swords, Target, Workflow, X } from "lucide-react";
import { ELITE, getTrackRecord, soon } from "@/lib/data";
import { gradeRecord } from "@/lib/decision";
import { likely } from "@/lib/grade";
import { WEIGHTS } from "@/lib/model";
import { pageMeta } from "@/lib/site";
import { Reliability, Trials } from "@/components/Proof";
import { CardHead, Grade, Meter, Page, SectionHead, pct, shortDate } from "@/components/ui";
import { AutoRefresh } from "@/components/widgets";

export const metadata = pageMeta({
  title: "How our Valorant predictions work",
  description:
    "How ValoXplorers predicts Valorant matches (Elo, role matchups, map veto and bookmaker odds) and its track record on matches the model never saw.",
  path: "/model",
});
export const revalidate = 60; // after a restart the record takes minutes to work out, so look again soon

const COIN = { accuracy: 0.5, brier: 0.25, logLoss: Math.LN2 }; // what saying 50% every time scores

const year = (t) => new Date(t).getUTCFullYear();
const outOf100 = (range) => range.map((v) => Math.round(v * 100)).join(" to ");

function Metrics({ label, s, note }) {
  return (
    <tr>
      <td>
        <b>{label}</b>
        <small className="muted">{note}</small>
      </td>
      <td className="num">{pct(s.accuracy, 1)}</td>
      <td className="num">{s.brier.toFixed(3)}</td>
      <td className="num">{s.logLoss.toFixed(3)}</td>
    </tr>
  );
}

// One score in plain words, and how much of the way it is from a coin flip to perfect.
function Score({ name, of, r, perfect = 0, show = (v) => (v ? v.toFixed(3) : "0"), children }) {
  const way = (s) => (COIN[of] - s[of]) / (COIN[of] - perfect);
  return (
    <div className="stat-tile">
      <div className="row between">
        <span className="strong">{name}</span>
        <b>{show(r.model[of])}</b>
      </div>
      <p className="small muted">
        {children} {show(perfect)} is perfect, a coin flip gets {show(COIN[of])}.
      </p>
      <Meter value={way(r.model) * 100} color="var(--accent)" />
      <span className="tiny muted strong">
        {pct(way(r.model))} of the way from a coin flip to perfect{r.elite.n > 0 && `, ${pct(way(r.elite))} between elite teams`}
      </span>
    </div>
  );
}

const gapName = ({ lo, hi }) => (hi == null || hi === Infinity ? `${lo}+ Elo` : `${lo}–${hi} Elo`);

// How often the higher-rated team won, on one scale with the coin's 50% marked.
function Gaps({ gaps }) {
  const rows = gaps.map((g) => ({ ...g, range: likely(g.accuracy, g.n) }));
  const lo = Math.min(0.4, ...rows.map((r) => r.range[0]));
  const hi = Math.max(0.8, ...rows.map((r) => r.range[1]));
  const at = (v) => `${((v - lo) / (hi - lo)) * 100}%`;
  const guesses = rows.filter((r) => r.range[0] <= 0.5);
  return (
    <div className="gaps" style={{ "--coin": at(0.5) }}>
      {rows.map((r) => (
        <div key={r.lo}>
          <p className="row between small">
            <b>{gapName(r)}</b>
            <span className="muted">
              <b>{pct(r.accuracy, 1)}</b> of {r.n}
            </span>
          </p>
          <div className="gap" data-coin={guesses.includes(r) ? "" : undefined}>
            <i style={{ left: at(r.range[0]), right: `calc(100% - ${at(r.range[1])})` }} />
            <b style={{ left: at(r.accuracy) }} />
          </div>
        </div>
      ))}
      <span className="tiny muted strong">coin flip</span>
      {guesses.length > 0 && (
        <p className="small">
          <b>{guesses.map(gapName).join(" and ")} apart, it&apos;s guessing:</b>{" "}
          <span className="muted">the range luck allows includes the coin&apos;s 50%.</span>
        </p>
      )}
    </div>
  );
}

const steps = (core) => [
  [
    "Rating core",
    "Fitted",
    <>
      VLR&apos;s Elo gap, rescaled by maximum likelihood on past matches because raw Elo oversells favourites. Points below 1600 count triple, since VLR&apos;s
      ratings bunch up at the bottom, and a team in its region&apos;s top 10, or from 1800 Elo up, gets an edge over one that&apos;s neither.
      {core && ` Current fit: ×${core.a}, ranked edge ${core.lam}.`} Form, momentum, layoffs, schedule strength and event tier were tested too and added nothing
      reliable.
    </>,
  ],
  [
    "Role vs role",
    `Set by hand: ${WEIGHTS.players} log-odds per σ`,
    <>
      Lineups come from the match page; each player gets a role from their agent mix and a role score from 90-day stats weighted for that role. Players are
      paired by role and the average gap moves the odds, but not by much: the stats mostly repeat what the rating already says.
    </>,
  ],
  [
    "Head-to-head",
    `Tested: ${WEIGHTS.h2h}`,
    <>Meetings in the last 12 months, shrunk with three phantom draws so one series can&apos;t swing it. A small gain over 2,121 matches.</>,
  ],
  [
    "Maps and veto",
    "Fitted",
    <>
      Before the veto, the likely maps are the ones each team plays most, and they don&apos;t move the winner&apos;s odds: guessing them made the odds slightly
      worse. Once the veto is out, each team&apos;s round share per map over 120 days does, shrunk by {WEIGHTS.priorRounds} rounds toward its average.
      Scorelines allow for a team having a good day on every map, because sweeps are more common than the odds of each map suggest.
    </>,
  ],
  [
    "Market",
    `${pct(WEIGHTS.market)} of the final say`,
    <>
      When bookmakers post odds, their margin-free consensus is pooled with the model in log-odds; if VLR hasn&apos;t rated a team, it stands alone. It prices
      in roster news and form the public data misses. On 416 matches of 2026 with prices the best share was 74%, give or take 24 points: together they called
      69% of winners, the ratings alone 66%, and strong picks won 125 of 151.
    </>,
  ],
];

export default async function ModelPage() {
  const r = await soon(getTrackRecord(), 20000, null);
  const grades = r && gradeRecord(r.calls);
  const eliteRange = r?.elite.n > 0 && likely(r.elite.accuracy, r.elite.n);
  return (
    <Page>
      <SectionHead
        level={1}
        title={
          <>
            Valorant predictions, <span className="hl">graded</span>
          </>
        }
        sub="How they work, and how often they're right. Every score here comes from matches the model never trained on."
      >
        <Link href="/pickem" className="btn">
          <Swords size={16} /> Try to beat it
        </Link>
      </SectionHead>

      {r ? (
        <>
          <Trials
            title={
              <>
                In a hundred matches, it calls about <span className="hl">{Math.round(r.model.accuracy * 100)} right</span>
              </>
            }
            sides={[
              {
                name: "All matches",
                who: "the model",
                rate: r.model.accuracy,
                note: `${pct(r.model.accuracy, 1)} of ${r.model.n.toLocaleString("en")} matches, so the true rate is likely ${outOf100(likely(r.model.accuracy, r.model.n))}.`,
              },
              ...(eliteRange
                ? [
                    {
                      name: "Elite vs elite",
                      who: "elite picks",
                      rate: r.elite.accuracy,
                      note: `${pct(r.elite.accuracy, 1)} when both teams have ${ELITE} Elo or more${r.elite.accuracy < 0.6 ? ", close to a coin flip" : ""}. Only ${r.elite.n} matches, so it could really be ${outOf100(eliteRange)}.`,
                    },
                  ]
                : []),
              { name: "Coin flip", who: "the coin", rate: 0.5, note: "What you'd get right by guessing." },
            ]}
          />

          <section className="card reveal">
            <CardHead icon={<CircleGauge size={18} />} color="var(--mint)" title="Track record" />
            <p className="small muted">
              {r.model.n.toLocaleString("en")} held-out matches from {shortDate(r.from)} {year(r.from)} to {shortDate(r.to)} {year(r.to)}: every rated match of
              the top {r.teams} teams, scored with both sides&apos; Elo from before it, by a model fitted only on the matches before it (the first{" "}
              {r.train.toLocaleString("en")} are used for fitting alone). Refitted as results come in, last on{" "}
              {new Date(r.fittedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC.
            </p>
            <div className="grid g3 scores">
              <Score name="Winners called" of="accuracy" r={r} perfect={1} show={(v) => `${+(v * 100).toFixed(1)}%`}>
                How often the team it favoured won.
              </Score>
              <Score name="Brier score" of="brier" r={r}>
                How far each chance was from what happened, squared, then averaged.
              </Score>
              <Score name="Log loss" of="logLoss" r={r}>
                The same idea, but being very sure and wrong costs far more.
              </Score>
            </div>
            <div className="table-wrap">
              <table className="metrics">
                <thead>
                  <tr>
                    <th>Model</th>
                    <th className="num">Accuracy</th>
                    <th className="num">Brier</th>
                    <th className="num">Log loss</th>
                  </tr>
                </thead>
                <tbody>
                  <Metrics label="Calibrated rating core" s={r.model} note="VLR Elo, rescaled on past results" />
                  <Metrics label="Raw VLR Elo" s={r.elo} note="Taken at face value: too sure of favourites" />
                  <Metrics label="Coin flip" s={COIN} note="The floor to beat" />
                  {r.ranked.n > 0 && <Metrics label="Both teams ranked" s={r.ranked} note={`Top 10 in their regions: closer, harder calls (${r.ranked.n})`} />}
                  {eliteRange && <Metrics label={`Elite vs elite (both ≥ ${ELITE})`} s={r.elite} note={`${r.elite.n} of the held-out matches`} />}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid g2">
            <section className="card reveal">
              <CardHead
                icon={<Target size={18} />}
                color="var(--mint)"
                title="What each grade has earned"
                info="Every held-out call, grouped by the label it carries on a match page. The range is where the true hit rate most likely sits (95% confidence), given how many calls there were."
              />
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Grade</th>
                      <th>Win chance</th>
                      <th className="num">Calls</th>
                      <th className="num">Right</th>
                      <th className="num">Likely range</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grades.map((g, i) => (
                      <tr key={g.key}>
                        <td>
                          <Grade p={Math.max(g.min, 0.5)} />
                        </td>
                        <td className="muted">{i ? `${pct(Math.max(g.min, 0.5))}–${pct(grades[i - 1].min)}` : `${pct(g.min)} and up`}</td>
                        <td className="num">{g.n.toLocaleString()}</td>
                        <td className="num strong">{g.n ? pct(g.rate, 1) : "–"}</td>
                        <td className="num muted">{g.n ? `${pct(g.lo)}–${pct(g.hi)}` : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="card reveal">
              <CardHead
                icon={<History size={18} />}
                color="var(--yellow)"
                title="Latest graded calls"
                info="The rating core's pick for the most recent matches in the record, from both sides' Elo before the match. Hits and misses alike."
              />
              <div className="table-wrap">
                <table>
                  <tbody>
                    {r.recent.slice(0, 8).map((c) => {
                      const s = c.p >= 0.5 ? 0 : 1;
                      const right = (s === 0) === (c.y === 1);
                      return (
                        <tr key={c.id}>
                          <td className="dim">{shortDate(c.date)}</td>
                          <td style={{ whiteSpace: "normal" }}>
                            <Link href={`/match/${c.id}`} prefetch={false}>
                              <b>{c.teams[s]}</b> <span className="muted">over {c.teams[1 - s]}</span>
                            </Link>
                          </td>
                          <td className="num">{pct(Math.max(c.p, 1 - c.p))}</td>
                          <td className={`num ${right ? "win" : "loss"}`}>
                            {right ? <Check size={15} aria-label="Right" /> : <X size={15} aria-label="Wrong" />}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <div className="split proof">
            <Reliability buckets={r.calibration.filter((b) => b.n)} />
            <section className="card reveal">
              <CardHead icon={<ChartNoAxesColumn size={18} />} color="var(--mint)" title="Accuracy by rating gap" />
              <p className="small muted">How often the higher-rated team won, by how far apart the two were before the match.</p>
              <Gaps gaps={r.gaps.filter((g) => g.n)} />
            </section>
          </div>
        </>
      ) : (
        <section className="card">
          The track record is still being worked out from 64 VLR team pages, which takes a few minutes after a restart. This page fills in by itself.{" "}
          <AutoRefresh at={Date.now()} every={revalidate} />
        </section>
      )}

      <section className="card reveal">
        <CardHead icon={<Workflow size={18} />} title="The pipeline" />
        <ol className="pipeline">
          {steps(r?.core).map(([name, how, text]) => (
            <li key={name}>
              <div>
                <h4>{name}</h4>
                <span className="chip" style={{ "--c": how.startsWith("Set") ? "var(--violet)" : "var(--mint)" }}>
                  {how}
                </span>
              </div>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="card reveal">
        <CardHead icon={<AlertTriangle size={18} />} color="var(--orange)" title="Limits worth knowing" />
        <ul className="take">
          <li>
            Nothing predicts pro Valorant near-perfectly from public data. Among elite teams the rating gap is close to a coin flip; the market is usually the
            sharpest input.
          </li>
          <li>
            The record above uses today&apos;s top-10 lists and today&apos;s 64 best teams for older matches too, which is a little hindsight. A separate check
            without it, on 287 matches played from October to December 2026 after the lists were saved, got 73.9% right, against 71.8% for the model before.
            That gain comes from the top-10 edge, first noticed on part of those matches: good evidence, not proof.
          </li>
          <li>Stand-ins, roster moves and new patches show up in results before they show up in the stats.</li>
          <li>The weight for player stats is a judgement call: VLR keeps no history of them.</li>
        </ul>
      </section>
    </Page>
  );
}
