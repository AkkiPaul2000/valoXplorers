import { pageMeta } from "@/lib/site";
import { getGameAssets, getPhotoIndex, getPlayers, noAssets, safe, soon, toCard } from "@/lib/data";
import PlayerExplorer from "@/components/PlayerExplorer";
import { Outage, Page, SectionHead } from "@/components/ui";

export const metadata = pageMeta({
  title: "Valorant pro player stats & ratings",
  description:
    "Rating, ACS, K:D, KAST, ADR and role scores for every pro Valorant player with 100+ rounds in the last 90 days, as collectible cards, a map or a table.",
  path: "/players",
});
export const revalidate = 3600;

export default async function Players() {
  const [players, photos, assets] = await Promise.all([safe(getPlayers(), []), soon(getPhotoIndex(), 2500, {}), getGameAssets().catch(() => noAssets)]);
  // The model counts a missing stat as 0, so a player VLR hasn't rated would score 3 or 4: no score is truer.
  const cards = players.map((p) => ({ ...toCard(p, assets, photos), rolePct: p.rating == null ? null : p.rolePct }));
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
      {cards.length ? <PlayerExplorer players={cards} /> : <Outage />}
    </Page>
  );
}
