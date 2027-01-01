import "./globals.css";
import { Link } from "@/components/widgets";
import { Suspense } from "react";
import { Anybody, Plus_Jakarta_Sans } from "next/font/google";
import { BrainCircuit, House, Medal, Newspaper, ShieldHalf, Swords, Target, Trophy, Users } from "lucide-react";
import { DotField } from "@/components/backdrop";
import { Ticker } from "@/components/live";
import { NavLinks, ThemeSwitch } from "@/components/widgets";
import { COPY, SITE_NAME, SITE_URL, THEME_BAR, THEME_KEY } from "@/lib/site";

const display = Anybody({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display" });
const body = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-body" });

// Defaults for every page; each page sets its own title, description and canonical URL (lib/site.js).
export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "ValoXplorers: Valorant predictions & esports stats", template: "%s · ValoXplorers" },
  description:
    "Valorant esports predictions for every pro match: win chances you can take apart, map veto, role-vs-role player stats, team ratings, tournaments and Pick'em.",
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

// On the copy every link opens a new document, and the browser's Back shows the last one the way it was left: without the theme
// or the winner picked since. Then it's loaded again.
const BACK_SCRIPT = `;(function(s){addEventListener("pagehide",function(){s=JSON.stringify(localStorage)});addEventListener("pageshow",function(e){e.persisted&&s!==JSON.stringify(localStorage)&&location.reload()})})()`;

const NAV = [
  // [path, label, icon, on the phone tab bar]
  ["/", "Home", House, true],
  ["/matches", "Matches", Swords, true],
  ["/events", "Tournaments", Trophy],
  ["/pickem", "Pick'em", Target, true],
  ["/news", "News", Newspaper],
  ["/teams", "Teams", ShieldHalf],
  ["/players", "Players", Users, true],
  ["/rankings", "Rankings", Medal],
  ["/model", "Model", BrainCircuit],
].map(([href, label, Icon, tab]) => ({ href, label, tab, icon: <Icon size={17} /> }));

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} data-scroll-behavior="smooth" data-made={COPY && Date.now()} suppressHydrationWarning>
      <head>
        <meta name="theme-color" content={THEME_BAR.dark} suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: `${THEME_SCRIPT};${PICTURE_SCRIPT}${COPY ? BACK_SCRIPT : ""}` }} />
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
                <circle cx="16" cy="16" r="13.5" fill="none" stroke="currentColor" strokeWidth="3" />
                <path d="M23 9l-4.4 9.6-5.2-5.2z" fill="var(--orange)" />
                <path d="M9 23l4.4-9.6 5.2 5.2z" fill="var(--yellow)" />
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
            <span>Pro Valorant, forecast before it&apos;s played: a win chance you can pull apart, a veto you can play and every pro as a card.</span>
            <span>Win chances are estimates, made for fun. They&apos;re not certainties, and not for betting.</span>
          </div>
          <nav className="footer-links" aria-label="Footer">
            {NAV.slice(1).map(({ href, label }) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </nav>
          <div className="stack" style={{ gap: 8, maxWidth: 380 }}>
            {/* GRID's terms (9.5, 9.6) and Riot's legal policy ask for these, in these words, wherever the data shows. */}
            <a href="https://grid.gg" target="_blank" rel="noopener noreferrer" className="row strong" style={{ color: "var(--text)" }}>
              <img src={`${COPY ?? ""}/grid.svg`} alt="" height={44} className="grid-logo" />
              Official Riot Esports Data powered by GRID
            </a>
            <span>{SITE_NAME} and any product on it are not endorsed or sponsored by Riot Games or GRID.</span>
            <span>
              {SITE_NAME} was created under Riot Games&apos; &quot;Legal Jibber Jabber&quot; policy using assets owned by Riot Games. Riot Games does not
              endorse or sponsor this project.
            </span>
            <span>Agent and map art via valorant-api.com. Who took a player&apos;s photo is on that player&apos;s page.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
