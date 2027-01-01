import { AlertTriangle, Scale, Swords, Timer, Workflow } from "lucide-react";
import { CardHead, Page, ProbBar, SectionHead } from "@/components/ui";
import { Link } from "@/components/widgets";
import { WEIGHTS, eloProb, mapNow, pts, seriesChance } from "@/lib/model";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: "How our Valorant win chances work",
  description:
    "How ValoXplorers works out who wins a Valorant match: Elo ratings from official results, role matchups, head-to-head, the map veto and the live score.",
  path: "/model",
});

const GAPS = [0, 50, 100, 200, 300, 400].map((gap) => [gap ? `${gap} points apart` : "Level", eloProb(1500 + gap, 1500)]);

// Two even teams, and one of them ahead: in a best of three, or on its last map.
const even = (score, rounds) => seriesChance([0.5, 0.5, rounds ? mapNow(0.5, rounds) : 0.5], 3, score).win;
const LEADS = [
  ["1–0 up", even([1, 0])],
  ["1–1, and 3–0 on the last map", even([1, 1], [3, 0])],
  ["1–1, and 8–4 at half-time", even([1, 1], [8, 4])],
  ["1–1, and 10–8", even([1, 1], [10, 8])],
  ["1–1, and 12–10: two match points", even([1, 1], [12, 10])],
];

function Worth({ icon, color, title, text, rows }) {
  return (
    <section className="card reveal">
      <CardHead icon={icon} color={color} title={title} />
      <p className="small muted">{text}</p>
      <div className="worth">
        {rows.map(([label, p]) => (
          <div key={label}>
            <b className="small">{label}</b>
            <ProbBar p={p} />
          </div>
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  [
    "Team rating",
    "Elo",
    <>
      Every series moves up to 32 points from the loser to the winner, and the bigger the surprise, the more. New teams start at 1500, in Challengers and
      qualifiers at 1300 and in Game Changers at 1200, so that beating each other there doesn&apos;t make them look ready for the top. The gap between two
      ratings gives the chance to start from.
    </>,
  ],
  [
    "Role vs role",
    `About ${pts(WEIGHTS.players)} points per σ`,
    <>
      The lineup is the five on the server; before the match, who&apos;s in the team today, with the signings it has announced. Each player gets a role from the
      agents they play and a score from 90 days of numbers, weighted for that role: a duelist for opening rounds, a sentinel for staying alive. Players meet role
      by role, and the average gap moves the chance, though not by much, as the rating already knows how good they are.
    </>,
  ],
  [
    "Head-to-head",
    `${pts(WEIGHTS.h2h)} points at most`,
    <>Meetings in the last 12 months, shrunk with three imaginary draws so that one series can&apos;t swing it.</>,
  ],
  [
    "Maps and veto",
    "Exact series maths",
    <>
      Before the veto, the likely maps are the ones each team plays most, and they don&apos;t move the chance: they&apos;re a guess. Once the real ones are
      known, each team&apos;s share of rounds on them over 120 days does, shrunk by {WEIGHTS.priorRounds} rounds toward its average. Scorelines allow for a team
      having a good day on every map.
    </>,
  ],
  [
    "The score",
    "Exact series maths",
    <>Once a match is on, the maps won and the rounds on the current one count too. The data runs a few minutes behind the broadcast.</>,
  ],
];

export default function ModelPage() {
  return (
    <Page>
      <SectionHead
        level={1}
        title={
          <>
            How the <span className="hl">win chance</span> works
          </>
        }
        sub="Five steps from two lineups to one number. Every match page shows what each of them added, and lets you switch them off."
      >
        <Link href="/pickem" className="btn">
          <Swords size={16} /> Make your own calls
        </Link>
      </SectionHead>

      <section className="card reveal">
        <CardHead icon={<Workflow size={18} />} title="Step by step" />
        <ol className="pipeline">
          {STEPS.map(([name, how, text]) => (
            <li key={name}>
              <div>
                <h4>{name}</h4>
                <span className="chip" style={{ "--c": how.includes("points") ? "var(--violet)" : "var(--mint)" }}>
                  {how}
                </span>
              </div>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid g2">
        <Worth
          icon={<Scale size={18} />}
          color="var(--cyan)"
          title="What a rating gap is worth"
          text="The chance to win a series, going by the ratings alone, for the team with more Elo."
          rows={GAPS}
        />
        <Worth
          icon={<Timer size={18} />}
          color="var(--red)"
          title="What a lead is worth"
          text="Two teams the model holds for equal, in a best of three: the chance of the one that's ahead."
          rows={LEADS}
        />
      </div>

      <section className="card reveal">
        <CardHead icon={<AlertTriangle size={18} />} color="var(--orange)" title="Limits worth knowing" />
        <ul className="take">
          <li>A win chance isn&apos;t a promise. If ten matches carry a 70%, about three of them should go the other way.</li>
          <li>
            There&apos;s no track record here. The data comes with a rule that nobody grades a model on it without written approval, so take these numbers as a
            careful estimate that hasn&apos;t been proven.
          </li>
          <li>The weights for players and past meetings were set by hand, cautiously. They nudge the rating; they don&apos;t overrule it.</li>
          <li>Stand-ins, roster moves and new patches show up in results before they show up in the numbers.</li>
          <li>Regions seldom meet, so a gap between two of them says less than one within a league.</li>
        </ul>
      </section>
    </Page>
  );
}
