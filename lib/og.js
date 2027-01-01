// Shared parts of the generated share images (link previews on Discord, X, etc.): the site's dark theme, one thing per
// image drawn in dots.
import { readFileSync } from "node:fs";

const GRID_LOGO = `data:image/svg+xml;base64,${readFileSync("public/grid.svg", "base64")}`;
export const ogSize = { width: 1200, height: 630 };
export const display = { fontFamily: "Anybody", fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.06 };

// The dark side of tokens.css: the image renderer knows neither variables nor light-dark().
export const C = {
  bg: "#080a17",
  unlit: "#3d4478",
  text: "#f1f3ff",
  muted: "#a9afce",
  on: "#0b0d1c",
  red: "#ff4655",
  orange: "#ff8330",
  yellow: "#ffc52e",
  mint: "#1fd693",
  cyan: "#22c7ea",
  violet: "#9b7dff",
  pink: "#ff66b3",
  t1: "#00b5ad",
  t2: "#fb4d6d",
  win: "#1fc98a",
  loss: "#ff6b5e",
};

// Type as large as the space allows. The display font takes up to 0.95 em a letter, and a second line needs some slack.
export function fit(name, width, max, lines = 1) {
  const longest = Math.max(...name.split(" ").map((word) => word.length));
  return Math.floor(Math.min(max, width / (0.95 * longest), (width * lines) / ((lines > 1 ? 1.1 : 0.95) * name.length)));
}

async function get(url, init) {
  const res = await fetch(url, { signal: AbortSignal.timeout(4000), ...init });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res;
}

// The site's two fonts. Google Fonts serves TTF to non-browser clients, which the image renderer needs (it can't read
// WOFF2). If a fetch fails the images fall back to the default font.
const FONTS = "https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@125,800&family=Plus+Jakarta+Sans:wght@600";
export async function ogOptions() {
  const keep = { cache: "force-cache" };
  try {
    const css = await (await get(FONTS, keep)).text();
    const faces = [...css.matchAll(/font-family: '(.+?)'[^}]+?font-weight: (\d+)[^}]+?src: url\((.+?)\)/g)];
    const load = async ([, name, weight, url]) => ({ name, weight: Number(weight), style: "normal", data: await (await get(url, keep)).arrayBuffer() });
    if (faces.length) return { ...ogSize, fonts: await Promise.all(faces.map(load)) };
  } catch {}
  return ogSize;
}

// A picture as data. The renderer gives up on the whole image when one doesn't load, so a missing one is null.
export async function picture(url) {
  if (!url) return null;
  try {
    const res = await get(url);
    const data = Buffer.from(await res.arrayBuffer());
    const png = data.toString("latin1", 1, 4) === "PNG"; // GRID's server calls most of its logos "octet-stream"
    const type = png ? "image/png" : (res.headers.get("content-type") ?? "");
    return /png|jpe?g|gif|svg/.test(type) ? `data:${type};base64,${data.toString("base64")}` : null;
  } catch {
    return null;
  }
}

// The site's logo plate: light, because many logos are black.
export function Plate({ src, name = "", size }) {
  return (
    <div
      style={{
        display: "flex",
        flexShrink: 0,
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        borderRadius: size * 0.28,
        background: "linear-gradient(160deg, #dfe4f8, #a4acd0)",
      }}
    >
      {src ? (
        <img src={src} width={size * 0.68} height={size * 0.68} style={{ objectFit: "contain" }} />
      ) : (
        <div style={{ display: "flex", fontSize: size * 0.36, ...display, color: "#4a506f" }}>{name.slice(0, 2)}</div>
      )}
    </div>
  );
}

// dots: { x, y, r, c } in pixels.
export function Dots({ width, height, dots }) {
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {dots.map(({ x, y, r, c }) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r={r} fill={c} />
      ))}
    </svg>
  );
}

// A hundred dots, filled down each column in turn; colour: what the dot at a place (0–99) gets.
export function Hundred({ rows, gap, colour }) {
  const dots = Array.from({ length: 100 }, (_, i) => ({ x: (Math.floor(i / rows) + 0.5) * gap, y: ((i % rows) + 0.5) * gap, r: gap * 0.4, c: colour(i) }));
  return <Dots width={(100 / rows) * gap} height={rows * gap} dots={dots} />;
}

export function Frame({ children, label, glow, low = "#4a3fb0" }) {
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: "48px 56px",
        color: C.text,
        fontFamily: "Plus Jakarta Sans",
        background: `radial-gradient(circle at 88% 0%, ${glow}66, transparent 55%), radial-gradient(circle at 0% 100%, ${low}66, transparent 50%), ${C.bg}`,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          ...ogSize,
          backgroundImage: "radial-gradient(circle at 50% 50%, #ffffff1f 11%, transparent 12%)",
          backgroundSize: "24px 24px",
        }}
      />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 40 }}>
        <div style={{ display: "block", flex: 1, fontSize: 28, lineHeight: 1.2, color: C.muted, lineClamp: 2 }}>{label}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, ...display }}>
          <svg width="42" height="42" viewBox="0 0 32 32">
            <circle cx="16" cy="16" r="13.5" fill="none" stroke={C.text} strokeWidth="3" />
            <path d="M23 9l-4.4 9.6-5.2-5.2z" fill={C.orange} />
            <path d="M9 23l4.4-9.6 5.2 5.2z" fill={C.yellow} />
          </svg>
          ValoXplorers
        </div>
      </div>
      {children}
      {/* The same words as in the footer (app/layout.js): these pictures show the data too. */}
      <div style={{ position: "absolute", left: 56, bottom: 14, display: "flex", alignItems: "center", gap: 10, fontSize: 16, color: C.muted }}>
        <div style={{ display: "flex", padding: 4, borderRadius: 4, background: "#fff" }}>
          <img src={GRID_LOGO} height={24} />
        </div>
        Official Riot Esports Data powered by GRID. ValoXplorers and any product on it are not endorsed or sponsored by Riot Games or GRID.
      </div>
    </div>
  );
}
