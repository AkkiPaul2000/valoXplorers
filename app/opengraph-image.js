import { ImageResponse } from "next/og";
import { C, Dots, Frame, display, ogOptions, ogSize } from "@/lib/og";

export const alt = "ValoXplorers: Valorant match intelligence";
export const size = ogSize;
export const contentType = "image/png";

// The brand mark (app/icon.svg) in halftone: the ring and the two halves of the needle.
const within = (points, x, y) =>
  points.reduce((odd, [ax, ay], i) => {
    const [bx, by] = points.at(i - 1);
    return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay) ? !odd : odd;
  }, false);
const MIDDLE = [
  [18.6, 18.6],
  [13.4, 13.4],
];
const MARK = [
  [C.text, (x, y) => Math.abs(Math.hypot(x - 16, y - 16) - 13.5) < 1.5],
  [C.orange, (x, y) => within([[23, 9], ...MIDDLE], x, y)],
  [C.yellow, (x, y) => within([[9, 23], ...MIDDLE], x, y)],
];

// Dots two thirds of the mark's grid apart, each as big as the part of its cell that the shape covers.
const N = 42;
const GAP = 10;
const PARTS = [0.125, 0.375, 0.625, 0.875];
const mark = MARK.flatMap(([c, covers]) =>
  Array.from({ length: N * N }, (_, i) => {
    const [x, y] = [i % N, Math.floor(i / N)];
    const at = (v) => 1 + (v * 30) / N;
    const share = PARTS.flatMap((dx) => PARTS.map((dy) => covers(at(x + dx), at(y + dy)))).filter(Boolean).length / 16;
    return { x: (x + 0.5) * GAP, y: (y + 0.5) * GAP, r: GAP * 0.47 * Math.sqrt(share), c };
  }).filter((dot) => dot.r),
);

const CHIPS = [
  ["Win chances", C.orange],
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
              <div
                key={text}
                style={{
                  display: "flex",
                  flexShrink: 0,
                  padding: "9px 14px",
                  borderRadius: 99,
                  fontSize: 22,
                  whiteSpace: "nowrap",
                  color: C.on,
                  background: colour,
                }}
              >
                {text}
              </div>
            ))}
          </div>
        </div>
        <Dots width={N * GAP} height={N * GAP} dots={mark} />
      </div>
    </Frame>,
    await ogOptions(),
  );
}
