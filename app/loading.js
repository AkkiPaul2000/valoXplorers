"use client";
import { usePathname } from "next/navigation";

// The first screen of every page as rows of blocks, [height, how many, stacked?], so what arrives takes the place of its
// ghost and nothing jumps.
const SCREENS = {
  "": [[560], [250, 3]],
  matches: [[140, 3], [46], [64, 6, true]],
  results: [[46], [64, 8, true]],
  events: [[364, 2], [414]],
  pickem: [[82], [639, 2]],
  news: [[49], [400], [300, 3]],
  teams: [[56], [45], [310, 3], [310, 3]],
  players: [[46], [46], [472]],
  rankings: [[370], [789]],
  model: [[620], [420, 2]],
  match: [[650], [49], [400]],
  event: [[497], [49], [600]],
  player: [[479], [648, 2]],
  team: [[274], [49], [359, 5]],
};

export default function Loading() {
  const [, page, id] = usePathname().split("/");
  return (
    <div className="page loading" aria-busy="true">
      <div>
        {!id && <div className="ghost title" />}
        <p className={id ? "small muted" : "muted"} role="status">
          One moment…
        </p>
      </div>
      {(SCREENS[page] ?? SCREENS.events).map(([height, n = 1, stacked], row) => (
        <div key={row} className="ghosts" data-stacked={stacked ? "" : undefined}>
          {Array.from({ length: n }, (_, i) => (
            <div key={i} className="ghost" style={{ height }} />
          ))}
        </div>
      ))}
    </div>
  );
}
