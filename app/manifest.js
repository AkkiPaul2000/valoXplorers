// Lets phones install the site like an app, in the site's colours.
export default function manifest() {
  return {
    name: "ValoXplorers: Valorant predictions & stats",
    short_name: "ValoXplorers",
    description: "Valorant esports predictions, team ratings, tournaments and pro player stats.",
    start_url: ".", // both from here: on GitHub Pages the site lives under a path
    display: "standalone",
    background_color: "#080a17",
    theme_color: "#080a17",
    icons: [{ src: "icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
