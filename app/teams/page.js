import { getClubs } from "@/lib/data";
import { Outage } from "@/components/live";
import TeamFinder from "@/components/TeamFinder";
import { Page, SectionHead } from "@/components/ui";
import { Link } from "@/components/widgets";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: "Valorant teams: rosters, records & ratings",
  description:
    "Find any pro Valorant team by name, tag or player: who plays there now, our rating, the win rate over 12 months and the last five results.",
  path: "/teams",
});

// The browser gets all of them, so only what the cards show, and lists instead of objects where there are thousands.
const slim = ({ id, name, tag, logo, region, rank, rating, w, l, streak, form, players }) => ({
  ...{ id, name, tag, logo, region, rank, rating, w, l, streak, last: form[0].date },
  form: form.map((r) => [r.id, r.opponent, r.rf, r.ra]),
  players: players.map((p) => [p.id, p.name]),
});

export default async function Teams() {
  const teams = await getClubs();
  return (
    <Page>
      <SectionHead
        level={1}
        eyebrow={teams.length > 0 && `${teams.length} teams · two years of matches`}
        title={
          <>
            Find any <span className="hl">Valorant team</span>
          </>
        }
        sub={
          <>
            Search by its name, its tag or someone who plays there. Elo is our own rating (
            <Link href="/model" className="inline-link">
              how it works
            </Link>
            ). Win rates count the last 12 months, with a dot for every match: lit when it was won.
          </>
        }
      />
      {teams.length ? <TeamFinder teams={teams.map(slim)} /> : <Outage />}
    </Page>
  );
}
