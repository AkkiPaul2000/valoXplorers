import { ImageResponse } from "next/og";
import { getEvent } from "@/lib/data";
import { C, Dots, Frame, Plate, display, fit, ogOptions, ogSize, picture } from "@/lib/og";

export const alt = "Tournament schedule and results";
export const size = ogSize;
export const contentType = "image/png";

// One dot per match, lit once it's played.
const SIDE = 360;
function matchDots(matches) {
  const wide = Math.ceil(Math.sqrt(matches.length));
  const gap = SIDE / wide;
  return matches.map((m, i) => ({
    x: ((i % wide) + 0.5) * gap,
    y: (Math.floor(i / wide) + 0.5) * gap,
    r: Math.min(26, gap * 0.38),
    c: m.state === "final" ? C.yellow : C.unlit,
  }));
}

export default async function Image({ params }) {
  const { id } = await params;
  const event = await getEvent(id);
  const logo = await picture(event?.logo);
  const name = event?.name ?? "Tournament";
  const matches = event?.stages.flatMap((s) => s.matches) ?? [];
  return new ImageResponse(
    <Frame label={event?.parent?.name ?? "Valorant tournament"} glow={C.yellow}>
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 48 }}>
        <div style={{ display: "flex", flex: 1, flexDirection: "column" }}>
          <Plate src={logo} name={name} size={128} />
          <div style={{ display: "flex", marginTop: 24, fontSize: fit(name, 670, 76, 2), ...display }}>{name}</div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 32, color: C.yellow, marginTop: 14 }}>
            {[event?.dates, event?.prize].filter(Boolean).map((fact) => (
              <div key={fact} style={{ display: "block", lineClamp: 1 }}>
                {fact}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 26, color: C.muted, marginTop: 18 }}>Win chances · results · standings · best players</div>
        </div>
        {matches.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, fontSize: 24, color: C.muted }}>
            <Dots width={SIDE} height={SIDE} dots={matchDots(matches)} />
            {`${matches.filter((m) => m.state === "final").length} of ${matches.length} matches played`}
          </div>
        )}
      </div>
    </Frame>,
    await ogOptions(),
  );
}
