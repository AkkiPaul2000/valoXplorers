// The site's public address, name and per-page metadata, for <head>, the sitemap and structured data.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
// Only on the copy that GitHub Pages serves (scripts/copy.mjs): the path it lives under. Its pages are files that change every
// few hours, with no server behind them.
export const COPY = process.env.NEXT_PUBLIC_COPY;
// What a live match is called. By the time someone reads the copy, it may be over.
export const LIVE = COPY ? "Started" : "Live";
export const LIVE_NOW = COPY ? "Has started" : "Live now";
export const DUE = COPY ? LIVE : "Any minute"; // its start time has passed; GRID is minutes behind, and matches start late

// "3d 16h", "9h 47m" or "32m" for a span of time, or null once it has run out.
const SPANS = Object.entries({ w: 6048e5, d: 864e5, h: 36e5, m: 6e4 });
export function span(ms) {
  const first = SPANS.findIndex(([, size]) => ms >= size);
  if (first < 0) return null;
  let left = ms;
  return SPANS.slice(first, first + 2)
    .flatMap(([unit, size]) => {
      const n = Math.floor(left / size);
      left %= size;
      return n ? `${n}${unit}` : [];
    })
    .join(" ");
}

export const SITE_NAME = "ValoXplorers";
export const THEME_KEY = "valoxplorers-theme"; // localStorage: "light" or "dark"; nothing saved means follow the system
export const THEME_BAR = { light: "#f4f6fd", dark: "#080a17" }; // --bg in styles/tokens.css, for the browser's own bar
export const absolute = (path = "/") => `${SITE_URL}${path === "/" ? "" : path}`;

// Title, description, canonical URL and the social tags a page needs. Next replaces openGraph wholesale
// per page, so the share image goes in every time; a route's own opengraph-image file still wins.
// title: a string (gets " · ValoXplorers") or { absolute } for the full title.
export function pageMeta({ title, description, path, image = "/opengraph-image", noindex = false }) {
  const plain = typeof title === "string" ? title : title.absolute;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title: plain, description, url: path, siteName: SITE_NAME, type: "website", locale: "en_US", images: [image] },
    twitter: { card: "summary_large_image", title: plain, description },
    ...(noindex && { robots: { index: false, follow: true } }),
  };
}
