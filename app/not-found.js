import { BrainCircuit, Medal, Newspaper, ShieldHalf, Swords, Target, Trophy, Users } from "lucide-react";
import { Link, NotInCopy, Poster } from "@/components/widgets";
import { COPY } from "@/lib/site";

export const metadata = { title: "Page not found" };

// What the veto left.
const POOL = [
  ["matches", "Matches", Swords],
  ["events", "Tournaments", Trophy],
  ["news", "News", Newspaper],
  ["teams", "Teams", ShieldHalf],
  ["players", "Players", Users],
  ["rankings", "Rankings", Medal],
  ["pickem", "Pick'em", Target],
  ["model", "How it works", BrainCircuit],
];

export default function NotFound() {
  return (
    <div className="page">
      <section className="state">
        <div>
          <h1>
            This page didn&apos;t survive <span className="hl">the veto</span>
          </h1>
          {COPY ? <NotInCopy /> : <p className="muted">We have no match, team, player or page at this address.</p>}
          <Link href="/" className={COPY ? "btn" : "btn primary"}>
            Back home
          </Link>
        </div>
        <div className="cover" aria-hidden="true">
          <Poster words={["404"]} />
          <b className="banned">Banned</b>
        </div>
      </section>
      <nav className="stack" aria-labelledby="pool">
        <h2 id="pool">Still in the pool</h2>
        <div className="onward">
          {POOL.map(([room, label, Icon]) => (
            <Link key={room} href={`/${room}`} data-room={room}>
              <Icon size={22} />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
