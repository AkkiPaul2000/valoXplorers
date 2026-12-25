import { ArrowUpRight } from "lucide-react";
import { getNews, getRankings, safe, soon } from "@/lib/data";
import { kindOf, teamFinder } from "@/lib/news";
import { pageMeta } from "@/lib/site";
import { Headline, KINDS, NewsCard } from "@/components/live";
import { Flag, Outage, Page, SectionHead, shortDate } from "@/components/ui";
import { Filter } from "@/components/widgets";

export const metadata = pageMeta({
  title: "Valorant esports news",
  description: "The latest Valorant esports news: roster moves, tournament results and VCT storylines, updated through the day.",
  path: "/news",
});
export const revalidate = 900;

const FRONT = 13; // stories with a card; each cover is a page to fetch from VLR

export default async function News() {
  const [news, ranked] = await Promise.all([safe(getNews(), []), soon(getRankings(), 1500, [])]);
  const teamsIn = teamFinder(ranked.filter((t) => !/^(GC|Collegiate)$/.test(t.region)).sort((a, b) => b.rating - a.rating));
  const stories = news.map((n) => {
    const teams = teamsIn(`${n.title} ${n.teaser}`);
    return { ...n, kind: kindOf(n.title), teams, tokens: [kindOf(n.title), ...teams.map((t) => `t${t.id}`)].join(" ") };
  });
  const rest = stories.slice(FRONT);

  const kinds = Object.keys(KINDS)
    .map((kind) => ({ value: kind, label: KINDS[kind][1], count: stories.filter((n) => n.kind === kind).length }))
    .filter((o) => o.count);
  const named = [...new Set(stories.flatMap((n) => n.teams))]
    .map((t) => ({ t, count: stories.filter((n) => n.teams.includes(t)).length }))
    .filter((o) => o.count > 1)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return (
    <Page>
      <SectionHead level={1} title="Valorant esports news" sub="Headlines from VLR.gg. Tap a story to read it in full on VLR." />
      {stories.length ? (
        <div className="newsroom">
          <Filter
            color="var(--accent)"
            options={[
              { value: "all", label: "All stories", count: stories.length },
              ...kinds,
              ...named.map(({ t, count }) => ({
                value: `t${t.id}`,
                count,
                label: (
                  <>
                    {t.name}
                    <i className="mentions" style={{ "--n": count }} title="One dot per story" />
                  </>
                ),
              })),
            ]}
          >
            <div className="front">
              {stories.slice(0, FRONT).map((n, i) => (
                <NewsCard key={n.id} n={n} big={!i} />
              ))}
            </div>
            {rest.length > 0 && (
              <section className="card" data-f={[...new Set(rest.flatMap((n) => n.tokens.split(" ")))].join(" ")}>
                <h2>More stories</h2>
                <div className="more-news">
                  {rest.map((n) => (
                    <a key={n.id} href={n.url} target="_blank" rel="noopener noreferrer" className="list-row" data-f={n.tokens} data-room={KINDS[n.kind][2]}>
                      <span className="grow">
                        <b>
                          <Headline title={n.title} />
                        </b>
                        <small className="muted">
                          <b className="eyebrow">{KINDS[n.kind][0]}</b> <Flag cc={n.flag} /> {n.date ? shortDate(n.date) : ""}
                        </small>
                      </span>
                      <ArrowUpRight size={16} />
                    </a>
                  ))}
                </div>
              </section>
            )}
          </Filter>
        </div>
      ) : (
        <Outage />
      )}
    </Page>
  );
}
