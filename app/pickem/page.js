import { pageMeta } from "@/lib/site";
import { Link } from "@/components/widgets";
import { ArrowRight, GitBranch } from "lucide-react";
import { stageOf } from "@/lib/bracket";
import { AutoRefresh } from "@/components/widgets";
import { getBracket, getEvent, getEvents, getListOdds, getResults, getUpcoming, isLive, known, safe } from "@/lib/data";
import Bracket from "@/components/Bracket";
import { eventIds } from "@/components/live";
import Pickem from "@/components/Pickem";
import { CardHead, Outage, Page, SectionHead } from "@/components/ui";

export const metadata = pageMeta({
  title: "Valorant Pick'em: bracket challenge & match predictions",
  description: "Fill in the bracket for the biggest Valorant events and call single matches, then get graded against our prediction model as results come in.",
  path: "/pickem",
});
export const revalidate = 120;

// Bracket challenges: the richest running or upcoming events whose bracket still has matches to play.
async function challenges(events) {
  const candidates = events
    .filter((e) => e.status === "ongoing" || e.status === "upcoming")
    .sort((a, b) => b.prizeValue - a.prizeValue)
    .slice(0, 3);
  const found = await Promise.all(
    candidates.map(async (e) => {
      const event = await getEvent(e.id).catch(() => null);
      const bracket = await getBracket(event).catch(() => null);
      return bracket && Object.values(bracket.graph.nodes).some((n) => n.winner == null) ? { event, bracket } : null;
    }),
  );
  return found.filter(Boolean).slice(0, 2);
}

export default async function PickemPage() {
  const [upcoming, results, events] = await Promise.all([safe(getUpcoming(), []), safe(getResults(), []), safe(getEvents(), [])]);
  // Live ones come along for people who called them: their card stays in sight until the result is in.
  const listed = [...upcoming.filter((m) => known(m) && isLive(m)), ...upcoming.filter((m) => known(m) && !isLive(m)).slice(0, 18)];
  // The odds lists show rather than a full analysis per card.
  const [brackets, q] = await Promise.all([challenges(events), getListOdds()]);
  const ids = eventIds(events);
  const matches = listed.map((m) => {
    const rated = m.teams.map((t) => q.team(t.name));
    return {
      id: m.id,
      live: isLive(m),
      day: m.day,
      eta: m.eta,
      event: m.event,
      eventId: ids[m.event] ?? null,
      series: m.series,
      teams: m.teams.map((t, j) => ({ tag: t.name, logo: rated[j]?.logo ?? null })),
      p: q.odds(m) ?? null,
    };
  });
  const finished = results
    .map((m) => ({ id: m.id, event: m.event, teams: m.teams.map((t) => t.name), winner: m.teams.findIndex((t) => t.winner) + 1 }))
    .filter((r) => r.winner > 0);

  return (
    <Page>
      <SectionHead
        level={1}
        eyebrow={<AutoRefresh at={Date.now()} every={revalidate} />}
        title={
          <>
            Valorant Pick&apos;em. <span className="hl">Beat the model.</span>
          </>
        }
        sub={
          <>
            Call matches, {brackets.length > 0 ? <a href="#bracket">fill in the bracket</a> : "fill in the bracket"}, and get graded against our prediction
            model as results land. No account needed: everything stays in this browser.
          </>
        }
      />

      {matches.length || finished.length ? <Pickem matches={matches} results={finished} /> : <Outage />}

      {brackets.length > 0 && (
        <section id="bracket" className="stack">
          <SectionHead title="Bracket challenge" sub="Call a whole tournament, from the next match to the trophy." />
          {brackets.map(({ event, bracket }) => (
            <section key={event.id} className="card reveal">
              <CardHead icon={<GitBranch size={18} />} title={event.name}>
                <Link href={`/event/${event.id}`} prefetch={false} className="btn">
                  Event <ArrowRight size={16} />
                </Link>
              </CardHead>
              <Bracket eventId={event.id} eventName={event.name} stage={stageOf(event)} {...bracket} mode="picks" />
            </section>
          ))}
        </section>
      )}
    </Page>
  );
}
