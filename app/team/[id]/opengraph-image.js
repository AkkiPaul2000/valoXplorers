import { ImageResponse } from "next/og";
import { getTeam } from "@/lib/data";
import { C, Dots, Frame, Plate, display, fit, ogOptions, ogSize, picture } from "@/lib/og";

export const alt = "Team roster and rating";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

// Every rated match, oldest first, as a dot at the rating it led to: won or lost. Small dots fill the space below.
const [WIDE, HIGH] = [1088, 156];
function Ratings({ history }) {
  const gap = Math.min(26, WIDE / history.length);
  const after = history.map((h) => h.rating + h.delta);
  const [lo, hi] = [Math.min(...after), Math.max(...after)];
  const dots = history.flatMap((h, i) => {
    const [x, r] = [(i + 0.5) * gap, gap * 0.42];
    const y = r + (1 - (after[i] - lo) / (hi - lo || 1)) * (HIGH - 2 * r);
    const below = Array.from({ length: Math.max(0, Math.floor((HIGH - y) / gap - 0.3)) }, (_, k) => ({ x, y: HIGH - (k + 0.5) * gap, r: 2.4, c: C.unlit }));
    return [...below, { x, y, r, c: h.win ? C.win : C.loss }];
  });
  return <Dots width={WIDE} height={HIGH} dots={dots} />;
}

export default async function Image({ params }) {
  const { id } = await params;
  const team = await getTeam(id).catch(() => null);
  const logo = await picture(team?.logo);
  const name = team?.name ?? "Team";
  const history = team?.history ?? [];
  return new ImageResponse(
    <Frame label={team?.region ? `${team.region} · Valorant` : "Valorant team"} glow={C.cyan}>
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 48 }}>
        <Plate src={logo} name={name} size={216} />
        <div style={{ display: "flex", flex: 1, flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: fit(name, 820, 108, 2), ...display }}>{name}</div>
          {team && (
            <div style={{ display: "flex", fontSize: 38, color: C.cyan, marginTop: 8 }}>
              {/* VLR leaves a team it doesn't rank without a rank and a region, and sometimes without a rating. */}
              {[team.rank ? `#${team.rank} ${team.region}` : "Unranked", team.rating && `${team.rating} Elo`].filter(Boolean).join(" · ")}
            </div>
          )}
          {team?.players.length > 0 && (
            <div style={{ display: "block", fontSize: 30, color: C.muted, marginTop: 12, lineClamp: 2 }}>{team.players.map((p) => p.name).join(" · ")}</div>
          )}
        </div>
      </div>
      {history.length > 0 && <Ratings history={history} />}
      {history.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 14, fontSize: 24, color: C.muted }}>
          <div style={{ display: "flex", width: 16, height: 16, borderRadius: 8, background: C.win }} />
          Won
          <div style={{ display: "flex", width: 16, height: 16, borderRadius: 8, marginLeft: 12, background: C.loss }} />
          Lost
          <div style={{ display: "flex", marginLeft: "auto" }}>{`Rating over the last ${history.length} matches`}</div>
        </div>
      )}
    </Frame>,
    await ogOptions(),
  );
}
