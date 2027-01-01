import { getGameAssets, getOthers, getPlayers, toCard } from "@/lib/data";
import { Outage } from "@/components/live";
import PlayerExplorer from "@/components/PlayerExplorer";
import { Page, SectionHead } from "@/components/ui";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: "Valorant pro player stats & ratings",
  description:
    "Rating, K:D, ADR, first kills and role scores for every pro Valorant player with 100+ rounds in the last 90 days, as collectible cards, a map or a table.",
  path: "/players",
});

export default async function Players() {
  const [players, others, assets] = await Promise.all([getPlayers(), getOthers(), getGameAssets()]);
  const cards = players.map((p) => toCard(p, assets));
  return (
    <Page>
      <SectionHead
        level={1}
        eyebrow="Last 90 days · 100+ rounds"
        title={
          <>
            Every Valorant pro, <span className="hl">card by card</span>
          </>
        }
        sub="The big number is the role score: a percentile among players of the same role, weighted for what that role is for. Rarity follows it, from Iron to Radiant."
      />
      {cards.length ? <PlayerExplorer players={cards} others={others} /> : <Outage />}
    </Page>
  );
}
