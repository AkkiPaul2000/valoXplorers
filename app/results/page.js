import { getResults, getUpdated } from "@/lib/data";
import { Outage, Schedule } from "@/components/live";
import { MatchTabs, Page, SectionHead } from "@/components/ui";
import { AutoRefresh } from "@/components/widgets";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: "Valorant results: latest pro match scores",
  description:
    "The latest pro Valorant results and scores from VCT, Challengers and every other tournament, grouped by day. Open a match for the full breakdown.",
  path: "/results",
});

export default async function Results() {
  const results = await getResults();
  return (
    <Page>
      <SectionHead
        level={1}
        eyebrow={<AutoRefresh at={await getUpdated()} />}
        title="Valorant results"
        sub="The latest finished series. Open any match for the full breakdown."
      >
        <MatchTabs current="results" />
      </SectionHead>
      {results.length ? <Schedule list={results} /> : <Outage />}
    </Page>
  );
}
