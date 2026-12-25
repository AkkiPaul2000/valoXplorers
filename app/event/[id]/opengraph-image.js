import { ImageResponse } from "next/og";
import { getEvent } from "@/lib/data";
import { C, Dots, Frame, Plate, display, fit, ogOptions, ogSize, picture } from "@/lib/og";

export const alt = "Tournament bracket and schedule";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

// The bracket as it stands, one dot per match, lit once it's decided. The lower bracket sits below the upper one and
// lines up from the right, as on the page.
const SIDE = 360;
function bracketDots(brackets) {
  const rounds = Math.max(...brackets.map((b) => b.cols.length));
  const slots = brackets.map((b) => Math.max(...b.cols.map((col) => col.matches.length)));
  const slot = SIDE / slots.reduce((a, b) => a + b, 0);
  const dots = [];
  const lines = [];
  brackets.forEach(({ cols }, b) => {
    const top = slot * slots.slice(0, b).reduce((a, n) => a + n, 0);
    const place = (c, i) => ({ x: ((rounds - cols.length + c + 0.5) * SIDE) / rounds, y: top + ((i + 0.5) * slot * slots[b]) / cols[c].matches.length });
    cols.forEach(({ matches }, c) =>
      matches.forEach((m, i) => {
        const at = place(c, i);
        dots.push({ ...at, r: Math.min(17, slot * 0.38), c: m.teams.some((t) => t.winner) ? C.yellow : C.unlit });
        if (!cols[c + 1]?.matches.length) return;
        const to = place(c + 1, Math.floor((i * cols[c + 1].matches.length) / matches.length));
        lines.push(`M${at.x} ${at.y}H${(at.x + to.x) / 2}V${to.y}H${to.x}`);
      }),
    );
  });
  return { dots, lines, note: `${dots.filter((d) => d.c === C.yellow).length} of ${dots.length} bracket matches decided` };
}

// Before there's a bracket: one dot per team.
function teamDots(n) {
  const wide = Math.ceil(Math.sqrt(n));
  const gap = SIDE / wide;
  return {
    dots: Array.from({ length: n }, (_, i) => ({ x: ((i % wide) + 0.5) * gap, y: (Math.floor(i / wide) + 0.5) * gap, r: gap * 0.38, c: C.yellow })),
    note: `${n} teams`,
  };
}

export default async function Image({ params }) {
  const { id } = await params;
  const event = await getEvent(id).catch(() => null);
  const logo = await picture(event?.logo);
  const name = event?.name ?? "Tournament";
  const when = [event?.dates, event?.location].filter(Boolean).join(" · ");
  const brackets = (event?.brackets ?? []).filter((b) => b.cols.some((col) => col.matches.length));
  const figure = brackets.length ? bracketDots(brackets) : event?.teams.length ? teamDots(event.teams.length) : null;
  return new ImageResponse(
    <Frame label={event?.series || "Valorant tournament"} glow={C.yellow}>
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 48 }}>
        <div style={{ display: "flex", flex: 1, flexDirection: "column" }}>
          <Plate src={logo} name={name} size={128} />
          <div style={{ display: "flex", marginTop: 24, fontSize: fit(name, 670, 76, 2), ...display }}>{name}</div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 32, color: C.yellow, marginTop: 14 }}>
            {[when, event?.prize].filter(Boolean).map((fact) => (
              <div key={fact} style={{ display: "block", lineClamp: 1 }}>
                {fact}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 26, color: C.muted, marginTop: 18 }}>Format · live bracket · title odds · schedule</div>
        </div>
        {figure && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, fontSize: 24, color: C.muted }}>
            <Dots width={SIDE} height={SIDE} dots={figure.dots} lines={figure.lines} />
            {figure.note}
          </div>
        )}
      </div>
    </Frame>,
    await ogOptions(),
  );
}
