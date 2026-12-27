// Set only for the copy on GitHub Pages (scripts/copy.mjs): the path it lives under.
const copy = process.env.NEXT_PUBLIC_COPY;

// Agent portraits and map art from valorant-api.com are 0.6–5 MB PNGs, so they go through the image
// optimizer. They never change, hence the long cache.
export default {
  basePath: copy,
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
