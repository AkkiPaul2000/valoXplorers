import { ImageResponse } from "next/og";
import { getGameAssets, getPlayerProfile, getPlayers, noAssets } from "@/lib/data";
import { C, Frame, Hundred, display, fit, ogOptions, ogSize, picture } from "@/lib/og";

export const alt = "Player card";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

const ROLES = { Duelist: C.red, Initiator: C.yellow, Controller: C.violet, Sentinel: C.mint };

export default async function Image({ params }) {
  const { id } = await params;
  const [profile, players, assets] = await Promise.all([
    getPlayerProfile(id).catch(() => null),
    getPlayers().catch(() => []),
    getGameAssets().catch(() => noAssets),
  ]);
  const row = players.find((p) => p.id === id);
  const art = assets.agents[profile?.agents?.[0]?.agent];
  const photo = await picture(profile?.photo);
  const name = profile?.name ?? "Player";
  const colour = ROLES[row?.role] ?? C.muted;
  const stats = row
    ? [
        ["Rating", row.rating?.toFixed(2)],
        ["ACS", row.acs?.toFixed(0)],
        ["K:D", row.kd?.toFixed(2)],
        ["KAST", row.kast == null ? null : `${Math.round(row.kast * 100)}%`],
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
          {photo ? (
            <img src={photo} width={380} height={380} style={{ objectFit: "contain" }} />
          ) : (
            <div style={{ display: "flex", alignSelf: "center", fontSize: 150, ...display }}>{name.slice(0, 2)}</div>
          )}
        </div>
        <div style={{ display: "flex", flex: 1, flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: fit(name, 640, 116), ...display }}>{name}</div>
          {row && (
            <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 14, fontSize: 32 }}>
              <div style={{ display: "flex", padding: "7px 20px", borderRadius: 99, color: C.on, background: colour }}>{row.role}</div>
              {row.rolePct != null && `Role score ${row.rolePct}`}
            </div>
          )}
          {row?.rolePct != null && (
            <div style={{ display: "flex", marginTop: 26 }}>
              <Hundred rows={4} gap={25.6} colour={(i) => (i < row.rolePct ? colour : C.unlit)} />
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", width: 620, marginTop: 28 }}>
            {stats.map(([label, value]) => (
              <div key={label} style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", fontSize: 26, color: C.muted }}>{label}</div>
                <div style={{ display: "flex", fontSize: 50, ...display }}>{value ?? "–"}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Frame>,
    await ogOptions(),
  );
}
