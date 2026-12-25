import "./globals.css";
import { Link } from "@/components/widgets";
import { Suspense } from "react";
import { Anybody, Plus_Jakarta_Sans } from "next/font/google";
import { BrainCircuit, CircleDollarSign, House, Medal, Newspaper, Swords, Target, Trophy, Users } from "lucide-react";
import { DotField } from "@/components/backdrop";
import { Ticker } from "@/components/live";
import { NavLinks, ThemeSwitch } from "@/components/widgets";
import { SITE_NAME, SITE_URL, THEME_BAR, THEME_KEY } from "@/lib/site";

const display = Anybody({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display" });
const body = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-body" });

// Defaults for every page; each page sets its own title, description and canonical URL (lib/site.js).
export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "ValoXplorers: Valorant predictions, odds & esports stats", template: "%s · ValoXplorers" },
  description:
    "Valorant esports predictions for every pro match: win probabilities, map veto, role-vs-role player stats, bookmaker odds compared, live VCT brackets and Pick'em.",
  applicationName: SITE_NAME,
  category: "esports",
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_US" },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
};

export const viewport = { colorScheme: "light dark" };

// Runs before the first paint, so a saved theme never flashes the other one. The browser bar's colour lives in
// a tag of our own: Next rewrites the ones it makes on every navigation, and they only know the system's theme.
const THEME_SCRIPT = `(function(t){try{t=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch(e){}t=t||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");document.documentElement.dataset.theme=t;document.querySelector('meta[name="theme-color"]').content=${JSON.stringify(THEME_BAR)}[t]})()`;

// The image optimizer gives artwork 7 seconds to download, less than a slow connection can need: the picture then comes
// straight from its own host. One that fails there too leaves nothing, where Safari would draw a question mark.
const PICTURE_SCRIPT = `addEventListener("error",function(e){var t=e.target,u;if(t.localName!=="img")return;u=new URL(t.currentSrc||t.src).searchParams.get("url");if(u){t.srcset="";t.src=u}else if(!t.alt&&!t.dataset.name)t.style.visibility="hidden"},true)`;

const NAV = [
  // [path, label, icon, on the phone tab bar]
  ["/", "Home", House, true],
  ["/matches", "Matches", Swords, true],
  ["/events", "Tournaments", Trophy],
  ["/pickem", "Pick'em", Target, true],
  ["/betting", "Betting", CircleDollarSign],
  ["/news", "News", Newspaper],
  ["/players", "Players", Users, true],
  ["/rankings", "Rankings", Medal],
  ["/model", "Model", BrainCircuit],
].map(([href, label, Icon, tab]) => ({ href, label, tab, icon: <Icon size={17} /> }));

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content={THEME_BAR.dark} suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: `${THEME_SCRIPT};${PICTURE_SCRIPT}` }} />
      </head>
      <body>
        <a href="#content" className="btn skip">
          Skip to content
        </a>
        <DotField />
        <header className="site-header" style={{ viewTransitionName: "site-header" }}>
          <div className="wrap navbar">
            <Link href="/" className="brand">
              <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
                <defs>
                  <linearGradient id="brand-a" x1="0" x2="1" y1="0" y2="1">
                    <stop offset="0" stopColor="#ff4655" />
                    <stop offset="1" stopColor="#ff8330" />
                  </linearGradient>
                  <linearGradient id="brand-b" x1="0" x2="1" y1="0" y2="1">
                    <stop offset="0" stopColor="#ffc52e" />
                    <stop offset="1" stopColor="#ff4655" />
                  </linearGradient>
                </defs>
                <path d="M3 5l13 22h6L9 5z" fill="url(#brand-a)" />
                <path d="M29 5h-8l-5 9 4 7z" fill="url(#brand-b)" />
              </svg>
              <span>ValoXplorers</span>
            </Link>
            <nav className="nav" aria-label="Main">
              <NavLinks items={NAV} />
            </nav>
            <ThemeSwitch />
          </div>
        </header>
        <Suspense fallback={<div className="ticker" aria-hidden="true" />}>
          <Ticker />
        </Suspense>
        <main id="content" className="wrap" tabIndex={-1}>
          {children}
        </main>
        <footer className="wrap footer">
          <div className="stack" style={{ gap: 8, maxWidth: 380 }}>
            <span className="brand">ValoXplorers</span>
            <span>Pro Valorant, forecast before it&apos;s played: win odds you can pull apart, a veto you can play and every pro as a card.</span>
          </div>
          <nav className="footer-links" aria-label="Footer">
            {NAV.slice(1).map(({ href, label }) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </nav>
          <div className="stack" style={{ gap: 8, maxWidth: 380 }}>
            <span>
              Match, team, player and news data from{" "}
              <a href="https://www.vlr.gg" className="strong" style={{ color: "var(--text)" }}>
                VLR.gg
              </a>
              . Agent and map art via valorant-api.com. Not affiliated with Riot Games.
            </span>
            <span>Predictions are probabilities with a measured track record, not certainties, and not betting advice.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
