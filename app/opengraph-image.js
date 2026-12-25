import { ImageResponse } from "next/og";
import { C, Dots, Frame, display, ogOptions, ogSize } from "@/lib/og";

export const alt = "ValoXplorers: Valorant match intelligence";
export const size = ogSize;
export const contentType = "image/png";

// The brand mark in halftone: its two strokes, each with the two colours it runs between.
const MARK = [
  {
    points: [
      [3, 5],
      [16, 27],
      [22, 27],
      [9, 5],
    ],
    from: [255, 70, 85],
    to: [255, 131, 48],
  },
  {
    points: [
      [29, 5],
      [21, 5],
      [16, 14],
      [20, 21],
    ],
    from: [255, 197, 46],
    to: [255, 70, 85],
  },
];
const covers = (points, x, y) =>
  points.reduce((odd, [ax, ay], i) => {
    const [bx, by] = points.at(i - 1);
    return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay) ? !odd : odd;
  }, false);

// One dot per cell of the mark's grid, as big as the part of the cell that the stroke covers.
const GAP = 17;
const PARTS = [0.125, 0.375, 0.625, 0.875];
const mark = MARK.flatMap(({ points, from, to }) =>
  Array.from({ length: 26 * 22 }, (_, i) => {
    const [x, y] = [i % 26, Math.floor(i / 26)];
    const share = PARTS.flatMap((dx) => PARTS.map((dy) => covers(points, x + 3 + dx, y + 5 + dy))).filter(Boolean).length / 16;
    const c = `rgb(${from.map((v, k) => Math.round(v + ((to[k] - v) * y) / 22))})`;
    return { x: (x + 0.5) * GAP, y: (y + 0.5) * GAP, r: GAP * 0.47 * Math.sqrt(share), c };
  }).filter((dot) => dot.r),
);

const CHIPS = [
  ["Win odds", C.orange],
  ["Veto lab", C.yellow],
  ["Role duels", C.pink],
  ["Player cards", C.violet],
];

export default async function Image() {
  return new ImageResponse(
    <Frame label="Valorant esports, decoded" glow={C.red}>
      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 640 }}>
          <div style={{ display: "flex", width: 620, fontSize: 88, ...display }}>Who wins next?</div>
          <div style={{ display: "flex", fontSize: 34, color: C.muted, marginTop: 20, textWrap: "balance" }}>
            Every pro match, forecast before it&apos;s played.
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 34 }}>
            {CHIPS.map(([text, colour]) => (
              <div key={text} style={{ display: "flex", padding: "9px 16px", borderRadius: 99, fontSize: 24, color: C.on, background: colour }}>
                {text}
              </div>
            ))}
          </div>
        </div>
        <Dots width={26 * GAP} height={22 * GAP} dots={mark} />
      </div>
    </Frame>,
    await ogOptions(),
  );
}
