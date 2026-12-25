import { pageMeta } from "@/lib/site";
import { Link } from "@/components/widgets";
import { getRankings, getTrackRecord, safe, soon } from "@/lib/data";
import { median, ticks } from "@/lib/dots";
import { CORE, coreProb, eloLogit } from "@/lib/model";
import DotMap from "@/components/DotMap";
import { slug } from "@/components/live";
import { Logo, Meter, Orb, Page, SectionHead, pct, Outage } from "@/components/ui";
import { Filter } from "@/components/widgets";

export const metadata = pageMeta({
  title: "Valorant team rankings: Elo power rankings by region",
  description: "Valorant team rankings for every region by VLR Elo, with each team's chance to beat the world's best in a series.",
  path: "/rankings",
});
export const revalidate = 3600;

// Game Changers and college teams have circuits of their own, so they stay out of the world order.
const MAIN = ({ region }) => !/^(GC|Collegiate)$/.test(region);

export default async function Rankings() {
  const [rows, record] = await Promise.all([safe(getRankings(), []), soon(getTrackRecord(), 1500, null)]);
  const teams = rows.filter((t) => t.id); // VLR pads a region with fewer than ten teams with blank rows
  if (!teams.length) {
    return (
      <Page>
        <SectionHead level={1} eyebrow="VLR Elo" title="Valorant power rankings" />
        <Outage />
      </Page>
    );
  }
  const core = record?.core ?? CORE;
  const world = teams.filter(MAIN).sort((a, b) => b.rating - a.rating);
  const best = world[0];
  const chance = (t) => pct(coreProb(eloLogit(t.rating, best.rating), core));
  const level = world.slice(3).filter((t) => t.rating === world[2].rating);
  const low = Math.min(...teams.map((t) => t.rating));
  const regions = Object.entries(Object.groupBy(teams, (t) => t.region)).map(([region, list]) => ({ region, list, mid: median(list.map((t) => t.rating)) }));

  return (
    <Page>
      <SectionHead level={1} eyebrow="VLR Elo" title="Valorant power rankings" sub="Every region's highest-rated teams, and who leads the world." />
      <div className="stack">
        <div className="podium">
          {world.slice(0, 3).map((t, i) => (
            <div key={t.id}>
              <Link href={`/team/${t.id}`} prefetch={false} className="card glow stack">
                <Orb src={t.logo} size={84} name={t.name} />
                <h3>{t.name}</h3>
                <span className="tiny muted">{t.region}</span>
                <b className="display hl">{t.rating}</b>
                <span className="small muted">{i ? `${chance(t)} vs #1` : "World #1"}</span>
              </Link>
              <b className="step" data-place={i + 1}>
                {i + 1}
              </b>
            </div>
          ))}
        </div>
        {level.length > 0 && (
          <p className="small muted center">
            {level.map((t) => t.name).join(" and ")} {level.length > 1 ? "are" : "is"} level with {world[2].name} on {world[2].rating}.
          </p>
        )}
      </div>

      <Regions regions={regions} low={low} best={best} chance={chance} />

      <SectionHead
        title="Region by region"
        sub={`“vs #1” is each team's chance to beat ${best.name}, the highest-rated team in the world, in a series: rating alone, calibrated on past results.`}
      />
      <Filter
        attr="r"
        color="var(--cyan)"
        options={[{ value: "all", label: "All regions" }, ...regions.map(({ region, list }) => ({ value: slug(region), label: region, count: list.length }))]}
      >
        <div className="grid g2 lists">
          {regions.map(({ region, list }) => (
            <section key={region} id={slug(region)} className="card" data-r={slug(region)}>
              <h3 style={{ marginBottom: 6 }}>{region}</h3>
              {list.map((t) => (
                <Link key={t.id} href={`/team/${t.id}`} prefetch={false} className="list-row">
                  <b className="place" data-place={t.rank}>
                    {t.rank}
                  </b>
                  <Logo src={t.logo} size={30} />
                  <span className="grow stack" style={{ gap: 4 }}>
                    <span className="row" style={{ gap: 8 }}>
                      <b className="ellipsis" style={{ flexShrink: 0, maxWidth: "100%" }}>
                        {t.name}
                      </b>
                      <span className="tiny dim ellipsis">{t.country}</span>
                    </span>
                    <Meter value={((t.rating - low) / (best.rating - low || 1)) * 100} color="var(--accent)" />
                  </span>
                  <span className="right" style={{ minWidth: 70 }}>
                    <b className="display">{t.rating}</b>
                    <span className="tiny dim" style={{ display: "block" }}>
                      {t.id === best.id ? "world #1" : `${chance(t)} vs #1`}
                    </span>
                  </span>
                </Link>
              ))}
            </section>
          ))}
        </div>
      </Filter>
    </Page>
  );
}

// How do the regions compare? One row each on one Elo axis, every ranked team a dot, strongest typical team first.
function Regions({ regions, low, best, chance }) {
  const [lo, hi] = [low - 25, best.rating + 25];
  const at = (rating) => (rating - lo) / (hi - lo);
  const left = (rating) => ({ left: `${at(rating) * 100}%` });
  const marks = ticks(lo, hi, 8);
  const order = regions.toSorted((a, b) => MAIN(b) - MAIN(a) || b.mid - a.mid);
  return (
    <section className="stack">
      <SectionHead
        title="How do the regions compare?"
        sub={`${order[0].region} has the strongest top ten, with a median Elo of ${Math.round(order[0].mid)}. The best single team, ${best.name}, plays in ${best.region}.`}
      />
      <div className="card regions">
        <div className="region" aria-hidden="true">
          <span className="tiny dim">
            Region <span>Median Elo</span>
          </span>
          <div className="scale">
            {marks.map((v) => (
              <i key={v} className="tx" style={left(v)}>
                <span>{v}</span>
              </i>
            ))}
          </div>
        </div>
        {order.map(({ region, list, mid }) => (
          <div key={region} className="region" data-apart={MAIN({ region }) ? undefined : ""}>
            <a href={`#${slug(region)}`}>
              <b>{region}</b> <b className="display">{Math.round(mid)}</b>
            </a>
            <DotMap
              strip
              size={14}
              names={1}
              label={`${region}: ${list.length} teams by Elo, median ${Math.round(mid)}`}
              dots={list.map((t, i) => ({
                id: t.id,
                href: `/team/${t.id}`,
                x: at(t.rating),
                y: 0.5,
                color: MAIN(t) ? "var(--accent)" : "var(--dim)",
                name: t.name,
                note: `#${t.rank} in ${region}`,
                values: [["Elo", String(t.rating)], ...(t.id === best.id ? [] : [["Beats world #1", chance(t)]])],
                weight: i ? 0 : 1,
              }))}
            >
              <div className="scale" aria-hidden="true">
                {marks.map((v) => (
                  <i key={v} className="tx" style={left(v)} />
                ))}
                <i className="mid" style={left(mid)} />
              </div>
            </DotMap>
          </div>
        ))}
        <p className="small muted">
          Every dot is a ranked team, and the bar marks the middle of its region&apos;s list. Elo only moves when teams meet, so regions that rarely play each
          other are harder to compare, most of all GC (Game Changers) and Collegiate, which have circuits of their own.
        </p>
      </div>
    </section>
  );
}
