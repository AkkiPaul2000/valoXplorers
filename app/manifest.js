// Lets phones install the site like an app, in the site's colours.
export default function manifest() {
  return {
    name: "ValoXplorers: Valorant predictions & odds",
    short_name: "ValoXplorers",
    description: "Valorant esports predictions, betting odds, brackets and pro player stats.",
    start_url: "/",
    display: "standalone",
    background_color: "#080a17",
    theme_color: "#080a17",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
