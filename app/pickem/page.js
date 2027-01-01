import { getCups, getEvents, getResults, getUpcoming, getUpdated, isLive, known } from "@/lib/data";
import CupCalls from "@/components/CupCalls";
import { Outage } from "@/components/live";
import Pickem from "@/components/Pickem";
import { Page, SectionHead } from "@/components/ui";
import { AutoRefresh } from "@/components/widgets";
import { closed } from "@/lib/mine";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: "Valorant Pick'em: call tournaments and pro matches",
  description:
    "Call who wins the next Valorant tournaments, and pro matches before you see our win chance. Graded as results come in. Just for fun, no account needed.",
  path: "/pickem",
});

export default async function PickemPage() {
  const [upcoming, results, { open, won }, events] = await Promise.all([getUpcoming(), getResults(200), getCups(), getEvents()]);
  const now = Date.now();
  // Live ones come along for people who called them: their card stays in sight until the result is in.
  const ready = upcoming.filter(known);
  const matches = [...ready.filter(isLive), ...ready.filter((m) => !isLive(m)).slice(0, 18)].map((m) => ({ ...m, live: isLive(m) }));
  const finished = results.map((m) => ({ id: m.id, event: m.event, teams: m.teams.map((t) => t.name), winner: m.teams[0].winner ? 1 : 2 }));
  const cups = open.map((c) => {
    const { field } = events.find((e) => e.id === c.id);
    return { ...c, teams: c.teams.toSorted((a, b) => b.rating - a.rating), likely: !!field, places: field?.open };
  });
  const tournaments = <CupCalls open={cups} won={won} from={now} />;
  const first = cups.some((c) => !closed(c, now)); // one to call? There are few, and not for long

  return (
    <Page>
      <SectionHead
        level={1}
        eyebrow={<AutoRefresh at={await getUpdated()} />}
        title={
          <>
            Valorant Pick&apos;em. <span className="hl">Call it first.</span>
          </>
        }
        sub={
          <>
            Call who wins{" "}
            <a href="#cups" className="inline-link">
              a tournament
            </a>
            , or{" "}
            <a href="#matches" className="inline-link">
              a match
            </a>{" "}
            before you see our win chance, and get graded as results land. It&apos;s just for fun, and needs no account: everything stays in this browser.
          </>
        }
      />

      {matches.length || finished.length ? (
        <>
          {first && tournaments}
          <Pickem matches={matches} results={finished} soon={upcoming.find((m) => !known(m))} from={now} />
          {!first && tournaments}
        </>
      ) : (
        <Outage />
      )}
    </Page>
  );
}
