import { ImageResponse } from "next/og";
import { getAnalysis } from "@/lib/data";
import { C, Frame, Hundred, Plate, display, fit, ogOptions, ogSize, picture } from "@/lib/og";

export const alt = "Match prediction";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 600;

export default async function Image({ params }) {
  const { id } = await params;
  const a = await getAnalysis(id).catch(() => null);
  const teams = a?.match?.teams ?? [];
  const logos = await Promise.all([0, 1].map((i) => picture(teams[i]?.logo)));
  const chance = a?.prediction && Math.round(a.prediction.p * 100);
  const tags = [a?.team1, a?.team2].map((team, i) => team?.tag ?? teams[i]?.name ?? "TBD");
  const fontSize = Math.min(...tags.map((tag) => fit(tag, 330, 58, 2))); // one size, so the logos stay level
  const side = (i) => (
    <div style={{ display: "flex", flex: 1, flexDirection: "column", alignItems: "center" }}>
      <Plate src={logos[i]} name={tags[i]} size={164} />
      <div style={{ display: "flex", marginTop: 20, textAlign: "center", fontSize, ...display }}>{tags[i]}</div>
      {chance != null && <div style={{ display: "flex", fontSize: 92, ...display, color: i ? C.t2 : C.t1 }}>{i ? 100 - chance : chance}%</div>}
    </div>
  );
  return new ImageResponse(
    <Frame label={[a?.match?.event ?? "Valorant", a?.match?.series].filter(Boolean).join(" · ")} glow={C.t2} low={C.t1}>
      <div style={{ display: "flex", flex: 1, alignItems: "center" }}>
        {side(0)}
        {chance != null ? (
          <Hundred rows={10} gap={37} colour={(i) => (i < chance ? C.t1 : C.t2)} />
        ) : (
          <div style={{ display: "flex", fontSize: 72, ...display, color: C.muted }}>vs</div>
        )}
        {side(1)}
      </div>
      <div style={{ display: "flex", justifyContent: "center", fontSize: 26, color: C.muted }}>Win probability · veto lab · role duels · map odds</div>
    </Frame>,
    await ogOptions(),
  );
}
