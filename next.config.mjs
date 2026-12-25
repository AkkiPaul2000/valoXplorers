// Agent portraits and map art from valorant-api.com are 0.6–5 MB PNGs, so they go through the image
// optimizer. They never change, hence the long cache.
export default {
  images: {
    remotePatterns: [new URL("https://media.valorant-api.com/**")],
    qualities: [75],
    minimumCacheTTL: 2678400,
  },
  // Titles, descriptions and canonical links always in <head>, for every crawler: streamed metadata
  // lands in <body>, which crawlers that don't run JavaScript can miss.
  htmlLimitedBots: /.*/,
  // One build worker, because the cap on VLR requests (lib/vlr.js) counts per process. Pages stop waiting for VLR after
  // two minutes in a build (lib/data.js), so this limit is only a backstop.
  experimental: { cpus: 1 },
  staticPageGenerationTimeout: 180,
};
