import { pageMeta } from "@/lib/site";
import { getEvents, getResults, safe } from "@/lib/data";
import { Schedule } from "@/components/live";
import { MatchTabs, Outage, Page, SectionHead } from "@/components/ui";
import { AutoRefresh } from "@/components/widgets";

export const metadata = pageMeta({
  title: "Valorant results: latest pro match scores",
  description:
    "The latest pro Valorant results and scores from VCT, Challengers and every other tournament, grouped by day. Open a match for the full breakdown.",
  path: "/results",
});
export const revalidate = 300;

export default async function Results() {
  const [results, events] = await Promise.all([safe(getResults(), []), safe(getEvents(), [])]);
  return (
    <Page>
      <SectionHead
        level={1}
        eyebrow={<AutoRefresh at={Date.now()} every={revalidate} />}
        title="Valorant results"
        sub="The latest finished series. Open any match for the full breakdown."
      >
        <MatchTabs current="results" />
      </SectionHead>
      {results.length ? <Schedule list={results} events={events} /> : <Outage />}
    </Page>
  );
}
