import { getResults, getUpcoming, getUpdated, isLive, known } from "@/lib/data";
import { Outage } from "@/components/live";
import Pickem from "@/components/Pickem";
import { Page, SectionHead } from "@/components/ui";
import { AutoRefresh } from "@/components/widgets";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: "Valorant Pick'em: call the next pro matches",
  description: "Call the next pro Valorant matches before you see our win chance, and get graded as results come in. Free, just for fun, no account needed.",
  path: "/pickem",
});

export default async function PickemPage() {
  const [upcoming, results] = await Promise.all([getUpcoming(), getResults(200)]);
  // Live ones come along for people who called them: their card stays in sight until the result is in.
  const ready = upcoming.filter(known);
  const matches = [...ready.filter(isLive), ...ready.filter((m) => !isLive(m)).slice(0, 18)].map((m) => ({ ...m, live: isLive(m) }));
  const finished = results.map((m) => ({ id: m.id, event: m.event, teams: m.teams.map((t) => t.name), winner: m.teams[0].winner ? 1 : 2 }));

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
        sub="Call matches before you see our win chance, and get graded as results land. It's just for fun, and needs no account: everything stays in this browser."
      />

      {matches.length || finished.length ? (
        <Pickem matches={matches} results={finished} soon={upcoming.find((m) => !known(m))} from={Date.now()} />
      ) : (
        <Outage />
      )}
    </Page>
  );
}
