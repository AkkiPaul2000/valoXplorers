import { Link } from "@/components/widgets";
import { CalendarRange } from "lucide-react";
import { pageMeta } from "@/lib/site";
import { getEvents, safe } from "@/lib/data";
import { season } from "@/lib/season";
import Season from "@/components/Season";
import { CardHead, EventCard, Page, SectionHead, STATUS, Outage } from "@/components/ui";
import { Filter } from "@/components/widgets";

export const metadata = pageMeta({
  title: "Valorant tournaments: VCT schedule, brackets & prize pools",
  description:
    "Every Valorant tournament in one place: VCT Champions, Masters, regional leagues and Challengers, with formats, live brackets, title odds and prize pools.",
  path: "/events",
});
export const revalidate = 1800;

export default async function Events() {
  const events = await safe(getEvents(), []);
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
        sub="From Champions down to regional qualifiers. Open one for its format, bracket, prize pool and schedule."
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
            The {strip.items.length} richest tournaments on VLR&apos;s list. One dot is one day, solid once it&apos;s gone.
            {strip.unsure.map((e) => (
              <span key={e.id}>
                {" "}
                <Link href={`/event/${e.id}`} prefetch={false}>
                  {e.name}
                </Link>{" "}
                isn&apos;t on it: VLR gives {/\d/.test(e.dates) ? `its start as ${e.dates.split("—")[0]} without the year` : "no dates for it yet"}.
              </span>
            ))}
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
