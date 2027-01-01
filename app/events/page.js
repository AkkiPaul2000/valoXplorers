import { ArrowRight } from "lucide-react";
import { getEvent, getEvents } from "@/lib/data";
import { season } from "@/lib/season";
import { Outage } from "@/components/live";
import Season from "@/components/Season";
import { EventCard, Orb, Page, SectionHead, STATUS } from "@/components/ui";
import { Filter, Link, StartsIn } from "@/components/widgets";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta({
  title: "Valorant tournaments: VCT schedule, standings & prize pools",
  description:
    "Every Valorant tournament in one place: VCT Champions, Masters, regional leagues and Challengers, with likely teams, standings, results and prize pools.",
  path: "/events",
});

const LIST = 60; // cards; older ones have their page, but no card

// One that's ahead, with its teams by name: the likely ones until the schedule has them.
async function Next({ e }) {
  const { teams, open } = e.field ?? (await getEvent(e.id));
  return (
    <div className="card enext glow">
      <div className="row">
        <Orb src={e.logo} size={72} name={e.name} />
        <div>
          <h3>
            <Link href={`/event/${e.id}`} prefetch={false} className="stretch">
              {e.name}
            </Link>
          </h3>
          <span className="muted">
            {e.dates} · <StartsIn ts={e.first} from={Date.now()} />
          </span>
        </div>
      </div>
      {teams.length > 0 ? (
        <>
          <p className="small strong">
            {teams.length} {e.field && "likely"} {teams.length > 1 ? "teams" : "team"}
            {open > 0 && <span className="muted">, {open} more to come</span>}
          </p>
          <ul>
            {teams.map((t) => (
              <li key={t.id ?? t.name}>
                <Orb src={t.logo} size={30} name={t.name} />
                {t.id ? (
                  <Link href={`/team/${t.id}`} prefetch={false} className="above">
                    {t.name}
                  </Link>
                ) : (
                  t.name
                )}
              </li>
            ))}
          </ul>
          <Link href={`/event/${e.id}#teams`} prefetch={false} className="row small strong above">
            {e.field ? "Why these, and who plays for them" : "Who plays for them"} <ArrowRight size={15} />
          </Link>
        </>
      ) : (
        <p className="small muted">No teams known yet</p>
      )}
    </div>
  );
}

export default async function Events() {
  const events = (await getEvents()).slice(0, LIST);
  const headline = events
    .filter((e) => e.status === "ongoing")
    .sort((a, b) => b.prizeValue - a.prizeValue)
    .slice(0, 3);
  const next = events.filter((e) => e.status === "upcoming").slice(0, 4);
  const strip = season(
    events.map(({ field, won, ...e }) => e), // the browser gets these
    Date.now(),
  );
  return (
    <Page>
      <SectionHead
        level={1}
        title="Every Valorant tournament"
        sub="From Champions down to regional qualifiers. Open one for its stages, standings, results and best players."
      />
      {!events.length && <Outage />}
      {headline.length > 0 && (
        <section className="stack">
          <SectionHead title="On now" />
          <div className="grid g3">
            {headline.map((e) => (
              <EventCard key={e.id} e={e} big />
            ))}
          </div>
        </section>
      )}
      {next.length > 0 && (
        <section className="stack">
          <SectionHead title="Coming up" sub={next.some((e) => e.field) && "The teams we expect, until the schedule names them."} />
          <div className="grid g2">
            {next.map((e) => (
              <Next key={e.id} e={e} />
            ))}
          </div>
        </section>
      )}
      {strip && (
        <section className="stack">
          <SectionHead
            title="The season at a glance"
            sub="The biggest prizes of the last half year, the latest tournaments and what's next. One dot is one day, solid once it's gone."
          >
            <span className="event-key">
              {Object.values(STATUS).map((s) => (
                <span key={s.label} style={{ "--c": s.color }}>
                  <i /> {s.label}
                </span>
              ))}
            </span>
          </SectionHead>
          <div className="card">
            <Season from={strip.from} to={strip.to} lanes={strip.lanes} items={strip.items} />
          </div>
        </section>
      )}
      {events.length > 0 && (
        <section className="stack event-list">
          <SectionHead title="Tournament by tournament" />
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
        </section>
      )}
    </Page>
  );
}
