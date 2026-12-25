"use client";
import { usePathname } from "next/navigation";

// The first screen of every page as rows of blocks, [height, how many, stacked?], so what arrives takes the place of its
// ghost and nothing jumps.
const SCREENS = {
  "": [[560], [250, 3]],
  matches: [[140, 3], [46], [64, 6, true]],
  results: [[46], [64, 8, true]],
  events: [[535], [310, 3]],
  pickem: [[292], [440]],
  betting: [[64], [184, 2], [420]],
  news: [[86], [390], [420, 3]],
  players: [[46], [46], [472]],
  rankings: [[370], [600]],
  model: [[366], [500]],
  match: [[650], [49], [400]],
  event: [[497], [49], [600]],
  player: [[479], [648, 2]],
  team: [[225], [322, 5], [367]],
};

export default function Loading() {
  const [, page, id] = usePathname().split("/");
  return (
    <div className="page loading" aria-busy="true">
      <div>
        {!id && <div className="ghost title" />}
        <p className={id ? "small muted" : "muted"} role="status">
          Pulling the latest from VLR… a cold page can take a moment.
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
