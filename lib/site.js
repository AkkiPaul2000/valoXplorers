// The site's public address, name and per-page metadata, for <head>, the sitemap and structured data.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
).replace(/\/$/, "");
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
