import { ImageResponse } from "next/og";
import { getGameAssets, getPlayer } from "@/lib/data";
import { C, Frame, Hundred, display, fit, ogOptions, ogSize, picture } from "@/lib/og";
import { month } from "@/lib/teams";

export const alt = "Player card";
export const size = ogSize;
export const contentType = "image/png";

const ROLES = { Duelist: C.red, Initiator: C.yellow, Controller: C.violet, Sentinel: C.mint };

export default async function Image({ params }) {
  const { id } = await params;
  const [profile, assets] = await Promise.all([getPlayer(id), getGameAssets()]);
  const row = profile?.card.rolePct != null && profile.card;
  const art = assets.agents[profile?.agents?.[0]?.agent];
  const portrait = await picture(art?.portrait);
  const name = profile?.name ?? "Player";
  const colour = ROLES[row.role] ?? C.muted;
  const stats = row
    ? [
        ["Rating", row.rating.toFixed(2)],
        ["K:D", row.kd.toFixed(2)],
        ["ADR", row.adr.toFixed(0)],
        ["KAS", `${Math.round(row.kas * 100)}%`],
      ]
    : [];
  return new ImageResponse(
    <Frame label={profile?.team?.name ?? "Valorant pro"} glow={C.violet}>
      <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 52 }}>
        <div
          style={{
            display: "flex",
            flexShrink: 0,
            alignItems: "flex-end",
            justifyContent: "center",
            width: 380,
            height: 430,
            borderRadius: 40,
            overflow: "hidden",
            background: `linear-gradient(200deg, ${art?.colors?.[0] ?? C.violet}, #12152b 88%)`,
          }}
        >
          {portrait ? (
            <img src={portrait} width={430} height={430} style={{ objectFit: "cover" }} />
          ) : (
            <div style={{ display: "flex", alignSelf: "center", fontSize: 150, ...display }}>{name.slice(0, 2)}</div>
          )}
        </div>
        <div style={{ display: "flex", flex: 1, flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: fit(name, 640, 116), ...display }}>{name}</div>
          {row && (
            <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 14, fontSize: 32 }}>
              <div style={{ display: "flex", padding: "7px 20px", borderRadius: 99, color: C.on, background: colour }}>{row.role}</div>
              {`Role score ${row.rolePct}${row.then ? ` · ${month(row.then)}` : ""}`}
            </div>
          )}
          {row && (
            <div style={{ display: "flex", marginTop: 26 }}>
              <Hundred rows={4} gap={25.6} colour={(i) => (i < row.rolePct ? colour : C.unlit)} />
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", width: 620, marginTop: 28 }}>
            {stats.map(([label, value]) => (
              <div key={label} style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", fontSize: 26, color: C.muted }}>{label}</div>
                <div style={{ display: "flex", fontSize: 50, ...display }}>{value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Frame>,
    await ogOptions(),
  );
}
