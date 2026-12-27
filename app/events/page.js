import { CalendarRange } from "lucide-react";
import { getEvents } from "@/lib/data";
import { season } from "@/lib/season";
import { Outage } from "@/components/live";
import Season from "@/components/Season";
import { CardHead, EventCard, Page, SectionHead, STATUS } from "@/components/ui";
import { Filter } from "@/components/widgets";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: "Valorant tournaments: VCT schedule, standings & prize pools",
  description:
    "Every Valorant tournament in one place: VCT Champions, Masters, regional leagues and Challengers, with stages, standings, results and prize pools.",
  path: "/events",
});

const LIST = 60; // cards; older ones have their page, but no card

export default async function Events() {
  const events = (await getEvents()).slice(0, LIST);
  const headline = events
    .filter((e) => e.status === "ongoing")
    .sort((a, b) => b.prizeValue - a.prizeValue)
    .slice(0, 3);
  const strip = season(events, Date.now());
  return (
    <Page>
      <SectionHead
        level={1}
        title="Every Valorant tournament"
        sub="From Champions down to regional qualifiers. Open one for its stages, standings, results and best players."
      />
      {!events.length && <Outage />}
      {strip && (
        <section className="card">
          <CardHead icon={<CalendarRange size={18} />} title="The season's biggest">
            <span className="season-key">
              {Object.values(STATUS).map((s) => (
                <span key={s.label} style={{ "--c": s.color }}>
                  <i /> {s.label}
                </span>
              ))}
            </span>
          </CardHead>
          <Season from={strip.from} to={strip.to} lanes={strip.lanes} items={strip.items} />
          <p className="small muted">
            The {strip.items.length} richest tournaments of the last half year and the months ahead. One dot is one day, solid once it&apos;s gone.
          </p>
        </section>
      )}
      {headline.length > 0 && (
        <div className="grid g3">
          {headline.map((e) => (
            <EventCard key={e.id} e={e} big />
          ))}
        </div>
      )}
      <div className="event-list">
        <Filter
          attr="s"
          options={[
            { value: "all", label: "All", count: events.length },
            ...Object.entries(STATUS).map(([value, { label }]) => ({ value, label, count: events.filter((e) => e.status === value).length })),
          ]}
        >
          <div className="grid g2">
            {events.map((e) => (
              <EventCard key={e.id} e={e} />
            ))}
          </div>
        </Filter>
      </div>
    </Page>
  );
}
