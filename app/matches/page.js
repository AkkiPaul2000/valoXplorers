import { pageMeta } from "@/lib/site";
import { Suspense } from "react";
import { Link } from "@/components/widgets";
import { getEvents, getListOdds, getUpcoming, isLive, known, safe } from "@/lib/data";
import { MatchRow, Schedule, eventIds } from "@/components/live";
import { MatchTabs, Orb, Outage, Page, SectionHead, pct } from "@/components/ui";
import { AutoRefresh } from "@/components/widgets";

export const metadata = pageMeta({
  title: "Valorant matches today: schedule & predictions",
  description: "Every upcoming and live pro Valorant match with our win probability: VCT, Challengers and Game Changers, grouped by day and tournament.",
  path: "/matches",
});
export const revalidate = 60;

// The matches to open first, picked from the same odds as the list below: what's on or next, the closest call and the
// firmest one. One match can be more than one of them.
async function Highlights({ list }) {
  const q = await getListOdds();
  const all = list.filter(known).map((m) => {
    const rated = m.teams.map((t) => q.team(t.name));
    return { m, p: isLive(m) ? null : q.odds(m), logos: rated.map((t) => t?.logo) }; // these odds don't know a live score
  });
  const live = all.filter((x) => isLive(x.m));
  const next = live.find((x) => x.p != null) ?? live[0] ?? all[0];
  const odds = all.filter((x) => x.p != null).sort((x, y) => Math.abs(x.p - 0.5) - Math.abs(y.p - 0.5));
  const [top] = await q.firmest(list.filter(known), 1);
  const favourite = odds.slice(1).find((x) => x.m === top?.m);
  const picks = new Map();
  const add = (label, x) => picks.set(x, [...(picks.get(x) ?? []), label]);
  if (next) add(isLive(next.m) ? "Live now" : "Next up", next);
  if (odds.length > 1) {
    add("Closest call", odds[0]);
    if (favourite) add("Firmest call", favourite);
  }
  if (!picks.size) return null;
  return (
    <section className="picks" aria-label="Highlights">
      {[...picks].map(([{ m, p, logos }, labels]) => (
        <Link key={m.id} href={`/match/${m.id}`} prefetch={false} className="floor" data-even={p == null ? "" : undefined} style={{ "--p": (p ?? 0.5) * 100 }}>
          <span className="picks-head">
            <b>{labels.join(", ")}</b>
            {isLive(m) ? (
              <b>
                <span className="live-dot" /> {m.teams.map((t) => t.score ?? 0).join("–")}
              </b>
            ) : (
              <span className="small">{m.eta ? `in ${m.eta}` : m.status}</span>
            )}
          </span>
          {m.teams.map((t, i) => (
            <div key={i}>
              <Orb src={logos[i]} name={t.name} size={44} />
              <span className={`t${i + 1} strong ellipsis`}>{t.name}</span>
              {p != null && <b className={`t${i + 1} big`}>{pct(i ? 1 - p : p)}</b>}
            </div>
          ))}
          <span className="picks-foot small ellipsis">
            {p == null && (isLive(m) ? "Live odds inside. " : "Odds inside. ")}
            {m.event}
          </span>
        </Link>
      ))}
    </section>
  );
}

export default async function Matches() {
  const [upcoming, events] = await Promise.all([safe(getUpcoming(), []), safe(getEvents(), [])]);
  const live = upcoming.filter(isLive);
  const ids = eventIds(events);
  return (
    <Page>
      <SectionHead
        level={1}
        eyebrow={<AutoRefresh at={Date.now()} every={revalidate} />}
        title="Valorant matches & predictions"
        sub="Every scheduled pro match with our win probability, from team ratings and bookmaker prices; each match page has the full read. Tap a tournament to see its format and bracket."
      >
        <MatchTabs current="upcoming" />
      </SectionHead>
      {upcoming.length ? (
        <Suspense fallback={<div className="skeleton" style={{ height: 150 }} />}>
          <Highlights list={upcoming} />
        </Suspense>
      ) : (
        <Outage />
      )}
      {live.length > 0 && (
        <section className="day">
          <h2 className="day-label">
            <span className="live-dot" /> Live now
          </h2>
          {live.map((m) => (
            <MatchRow key={m.id} m={m} eventId={ids[m.event]} />
          ))}
        </section>
      )}
      <Schedule list={upcoming.filter((m) => !isLive(m))} events={events} />
    </Page>
  );
}
