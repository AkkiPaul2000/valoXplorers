import { getUpcoming, getUpdated, isLive, known } from "@/lib/data";
import { MatchRow, Outage, Schedule, clearest } from "@/components/live";
import { MatchTabs, Orb, Page, SectionHead, pct } from "@/components/ui";
import { AutoRefresh, Link, StartsIn } from "@/components/widgets";
import { COPY, LIVE_NOW, pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: "Valorant matches today: schedule & predictions",
  description: "Every upcoming and live pro Valorant match with our win chance: VCT, Challengers and Game Changers, grouped by day and tournament.",
  path: "/matches",
});

// The matches to open first: what's on or next, the closest one and the clearest favourite. One match can be more than one
// of them.
function Highlights({ list }) {
  const next = list.find(isLive) ?? list[0];
  const rated = list.filter((m) => m.p != null && !isLive(m)).sort((x, y) => Math.abs(x.p - 0.5) - Math.abs(y.p - 0.5));
  const picks = new Map();
  const add = (label, x) => picks.set(x, [...(picks.get(x) ?? []), label]);
  if (next) add(isLive(next) ? LIVE_NOW : COPY ? "First up" : "Next up", next);
  if (rated.length > 1) {
    add("Closest call", rated[0]);
    add("Clearest favourite", clearest(rated, 1)[0]);
  }
  if (!picks.size) return null;
  return (
    <section className="picks" aria-label="Highlights">
      {[...picks].map(([m, labels]) => (
        <Link
          key={m.id}
          href={`/match/${m.id}`}
          prefetch={false}
          className="floor"
          data-even={m.p == null ? "" : undefined}
          style={{ "--p": (m.p ?? 0.5) * 100 }}
        >
          <span className="picks-head">
            <b>{labels.join(", ")}</b>
            {isLive(m) ? (
              <b>
                <span className="live-dot" /> {m.teams.map((t) => t.score).join("–")}
              </b>
            ) : (
              <span className="small">
                <StartsIn ts={m.time} from={Date.now()} />
              </span>
            )}
          </span>
          {m.teams.map((t, i) => (
            <div key={i}>
              <Orb src={t.logo} name={t.name} size={44} />
              <span className={`t${i + 1} strong ellipsis`}>{t.name}</span>
              {m.p != null && <b className={`t${i + 1} big`}>{pct(i ? 1 - m.p : m.p)}</b>}
            </div>
          ))}
          <span className="picks-foot small ellipsis">{m.event}</span>
        </Link>
      ))}
    </section>
  );
}

export default async function Matches() {
  const upcoming = await getUpcoming();
  const live = upcoming.filter(isLive);
  return (
    <Page>
      <SectionHead
        level={1}
        eyebrow={<AutoRefresh at={await getUpdated()} />}
        title="Valorant matches & predictions"
        sub="Every scheduled pro match with our win chance, from team ratings, lineups and past meetings. Each match page has the full read."
      >
        <MatchTabs current="upcoming" />
      </SectionHead>
      {upcoming.length ? <Highlights list={upcoming.filter(known)} /> : <Outage />}
      {live.length > 0 && (
        <section className="day">
          <h2 className="day-label">
            <span className="live-dot" /> {LIVE_NOW}
          </h2>
          {live.map((m) => (
            <MatchRow key={m.id} m={m} />
          ))}
        </section>
      )}
      <Schedule list={upcoming.filter((m) => !isLive(m))} />
    </Page>
  );
}
