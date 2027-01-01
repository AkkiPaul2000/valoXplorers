import { readFileSync, readdirSync } from "node:fs";

// Set only for the copy on GitHub Pages (scripts/copy.mjs): the path it lives under.
const copy = process.env.NEXT_PUBLIC_COPY;
const credits = JSON.parse(readFileSync("public/photos/credits.json", "utf8"));

// Agent portraits and map art from valorant-api.com are 0.6–5 MB PNGs, so they go through the image
// optimizer. They never change, hence the long cache.
export default {
  basePath: copy,
  // The players there's a photo of (Face in components/ui.js): public/photos/<GRID's id>.jpg, and from credits.json where the face is in
  // it and how much closer to go. Read when the site starts or is built, because that's also when Next looks which files there are to serve.
  env: {
    PLAYER_PHOTOS: JSON.stringify(
      Object.fromEntries(
        readdirSync("public/photos")
          .filter((file) => /^\d+\.(jpe?g|png|webp|avif)$/.test(file))
          .map((file) => [file.split(".")[0], file])
          .map(([id, file]) => [id, [file, credits[id]?.at, credits[id]?.zoom]]),
      ),
    ),
  },
  // Through our own address, because the optimizer gives an outside one only seven seconds (ours() in components/ui.js).
  ...(!copy && { rewrites: async () => [{ source: "/art/:path*", destination: "https://media.valorant-api.com/:path*" }] }),
  images: {
    remotePatterns: [new URL("https://media.valorant-api.com/**")],
    qualities: [75],
    minimumCacheTTL: 2678400,
    // Few sizes, because each one is made from the whole original. Pages can't resize pictures on request, so there the script
    // makes them beforehand.
    deviceSizes: [640, 1080],
    imageSizes: [64, 256],
    ...(copy && { loader: "custom", loaderFile: "./lib/copy-image.js" }),
  },
  // Titles, descriptions and canonical links always in <head>, for every crawler: streamed metadata
  // lands in <body>, which crawlers that don't run JavaScript can miss.
  htmlLimitedBots: /.*/,
};
