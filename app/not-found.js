import { Link } from "@/components/widgets";
import { Medal, Newspaper, Swords, Target, Trophy, Users } from "lucide-react";
import { Poster } from "@/components/widgets";

export const metadata = { title: "Page not found" };

// What the veto left.
const POOL = [
  ["matches", "Matches", Swords],
  ["events", "Tournaments", Trophy],
  ["players", "Players", Users],
  ["rankings", "Rankings", Medal],
  ["pickem", "Pick'em", Target],
  ["news", "News", Newspaper],
];

export default function NotFound() {
  return (
    <div className="page">
      <section className="state">
        <div>
          <h1>
            This page didn&apos;t survive <span className="hl">the veto</span>
          </h1>
          <p className="muted">That match, team, player or page isn&apos;t on VLR.</p>
          <Link href="/" className="btn primary">
            Back home
          </Link>
        </div>
        <div className="cover" aria-hidden="true">
          <Poster title="404" />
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
