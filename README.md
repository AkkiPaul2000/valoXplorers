# ValoXplorers

Pro Valorant, forecast before it's played: a win chance for every match that you can pull apart, a veto you can play, and
every pro as a card. Built on Riot's official match data, with Next.js 16, no UI library, and a light and a dark theme.

## Run

You need Node 22.9 or newer and a free GRID key.

1. Sign up at [riot.grid.gg/register](https://riot.grid.gg/register). Riot Games Open Access is free for non-commercial
   projects by people who are at least 18, and rules out anything to do with betting.
2. Put the key into a file called `.env.local` next to `package.json`. Git ignores that file; keep the key out of everything
   else.

   ```
   GRID_API_KEY=your-key
   ```

3. Start it:

   ```bash
   npm install
   npm run dev      # http://localhost:3000
   ```

The first start reads two years of matches, newest first. That takes about half an hour, and pages fill in meanwhile.

```bash
npm run sync                     # the same without the site; ends with what your key covers: matches, results, players
npm test
npm run build && npm start
```

## The rules that come with the data

GRID's [Open Access terms](https://grid.gg/riot-open-access/) decide what this project can be. In short:

- **No betting.** No odds, no prices, no links to bookmakers, no "value" picks. The site shows win chances, for fun. Visitors' own
  calls (`/pickem`) are free: nothing is staked or won, and they stay in the browser.
- **No model may be trained, tuned, tested or graded on the data** without GRID's written approval. So the weights in
  `lib/model.js` stay as they were set before the site used this data, nothing measures how often they were right, and the
  site says so.
- **No passing the data on**: no API, no download, no data files in this repository. `.cache` stays on your machine.
- **Say where it's from** wherever it shows: "Official Riot Esports Data powered by GRID", with GRID's logo and two notices
  beside it (`app/layout.js`, `lib/og.js`). `public/grid.svg` is the logo from [grid.gg](https://www.grid.gg). The terms want
  the one from GRID's documentation, which you see once you're logged in: if it's a different one, replace the file.
- **When GRID asks** to correct or take out a player, do it promptly.
- **When your access ends**, stop using the data at once: unpublish the copy (Settings → Pages), disable both workflows, delete
  their caches (Actions → Caches) and the secret, and delete `.cache`.

## Pages

- `/` — the featured match, which you can play a hundred times, what's up next, the latest news, the clearest favourites, live tournaments, the best player in each role
- `/matches`, `/results` — the schedule by day, by tournament if you like, with the win chance on every match ahead; and what's been played
- `/match/[id]` — **the call** and the case for and against it; **why this number**, a walk from 50–50 through everything that moved it, where each step can be switched off; **what if**; a **veto lab**; role duels, map by map, attack and defence, form, past meetings. Once it's on: the score, round by round, and a scoreboard
- `/pickem` — call who wins a tournament, or matches before you see the win chance, and get graded as results come in; saved in your browser. With GRID's approval (see above), `RACE` in `lib/pickem.js` brings back the race against the model
- `/events`, `/event/[id]` — the season on one strip; each tournament's stages, standings, best players and winner; and before GRID names the teams, who's likely to play and why
- `/news` — who changed teams, what's rumoured, who has lost a place in a lineup, the latest wins with their map scores, and who's in form
- `/teams`, `/team/[id]` — every team of the last two years, to find by its name, its tag or one of its players; who's in a team today, what it has announced and who has left; its rating over time, its win rate, its map pool and everyone who has played for it
- `/players`, `/player/[id]` — everyone with 100 rounds in 90 days, as a card, on a map of any two stats, or in a table (the search finds the others too); one player against all others in the role. Someone who hasn't played lately is shown as they were after their last match, with the date
- `/rankings` — ratings by region, and your own top ten beside them
- `/model` — how the win chance works, and its limits

## The win chance

Five steps, in `lib/model.js`; `/model` explains them to readers.

1. **Rating.** Plain Elo over two years of series (`lib/stats.js`), up to 32 points a series. Teams start at 1500, in
   Challengers and qualifiers at 1300, in Game Changers at 1200.
2. **Role vs role.** The lineups' numbers from 90 days, scored by role, player against player. Before a match, a lineup is who's in the
   team today, with the signings it has announced.
3. **Past meetings** of the last 12 months.
4. **Maps.** Before the veto, the likely maps only shape the scorelines. The real ones move the chance.
5. **The score**, once it's on: maps won, and rounds on the current one.

A finished match shows the chance from before it, worked out only from what had been played by then. `lib/decision.js` turns a
chance into words: clear favourite, slight favourite, toss-up.

## How the data gets in

`lib/grid.js` is the only file that talks to GRID. It keeps a trimmed copy of everything in `.cache/grid.json` and in memory,
and stays under GRID's limits (20 schedule requests and 180 match requests a minute). `instrumentation.js` starts it with
the server, and from then on it looks every minute: at live matches each time, at the schedule every five minutes, and at a
finished match once a day for three days, because GRID corrects some. Live data runs about five minutes behind the broadcast.
Matches older than two years are dropped.

A match GRID calls inaccurate counts when its maps add up to its score, and its page says so. Photos, countries and real names
aren't part of Open Access (see below), and not every match has a veto. A new agent gets its role from the game's own data, and its picture
once its number is in `AGENT_IDS` (`components/ui.js`).

Pages read that store through `lib/data.js` and are drawn anew for every visit, which takes milliseconds. An open page
refreshes itself once a minute (`AutoRefresh` in `components/widgets.js`). "Updated 2m ago" is the age of the data, so it
keeps counting when GRID doesn't answer. Run one instance: each one asks GRID for itself, and GRID's limits go by key. The copy
on GitHub is one too, for a few minutes every three hours.

Agent portraits, colours, roles and map art come from [valorant-api.com](https://valorant-api.com). The pictures go through the
site's own address (`rewrites` in `next.config.mjs`), because Next's image optimizer gives an outside one only 7 seconds, and the
originals are up to 5 MB. So the very first visit can wait half a minute for some of them. After that they're kept for a month.

## What GRID doesn't have

- **Signings and departures.** GRID only knows who played. So what teams announce between two seasons is kept by hand, in
  `lib/announced.js`: a line for each, with its day, the players and a link to where it says so. Lineups, team pages, tournaments and the
  win chances go by it until the player's next match, and by the matches from then on, so nothing has to be taken out again. What others
  report goes in as `report`: it shows as a rumour and changes no lineup. `npm test` checks that every line can be read.
- **Photos of players.** A card shows an avatar until there's a photo. 65 of the 68 are from
  [Riot's VCT EMEA account on Flickr](https://www.flickr.com/photos/vctemea), which shares them under CC BY-NC-ND 2.0. That licence has
  conditions: the photographer's name and the licence next to the whole photo (the player's page has them), **no ads and nothing for sale on
  the site**, and no changes to the files. So they're stored as they came, and `at` and `zoom` in `public/photos/credits.json` only tell the
  browser which part to show. Riot's accounts for the Americas, the Pacific and China keep all rights, so there's hardly anyone from there.
  To add a photo you're allowed to publish, put it into `public/photos/` as `<number>.jpg` (or png, webp, avif), where the number is the one
  in the player's address (`/player/90`), give it a line in `credits.json`, and start or build the site again. Without `at` ("50% 20%": where
  the face is) and `zoom` it shows the upper middle of the picture, which suits a portrait 640 pixels wide or a cut-out.
- **Headlines.** `lib/news.js` can put the headlines of VLR.gg's RSS feed on `/news`, but that's switched off: VLR's terms want written
  permission (community@vlr.gg) before a program reads the site. With it, set `HEADLINES` to `true`. It asks for the feed at most every half
  hour, and only shows a title, a day and a link.
- **Who plays in a tournament that's weeks away.** `field` in `lib/stats.js` works it out from who won the qualifiers and, for the
  Kickoffs, from the partner teams in `lib/partners.js`. The partners of 2027 are in it, with the sources. Each winter, add the next
  season's; without them it goes by who played the last time. Masters and Champions show the best-rated teams of each region.

## The copy on GitHub Pages

GitHub Pages can only serve files. So every 3 hours, and after every push to `main`, `.github/workflows/pages.yml` gets the
new matches (`npm run sync`), runs the app on GitHub's machines, saves its pages (`scripts/copy.mjs`) and publishes them.

To set it up:

1. Settings → Secrets and variables → Actions → New repository secret: `GRID_API_KEY`, with your key.
2. Settings → Pages → Source: GitHub Actions.
3. In a fork: put your address into the `copy` script in `package.json`.
4. Actions → Copy to GitHub Pages → Run workflow. The first run takes about 45 minutes, later ones a few.

Good to know:

- Scores and chances are as old as the copy. Start times count on in the browser.
- It has the lists, every team, every player the search finds, and then older matches until it's 800 MB (GitHub's limit is
  1 GB). Names of what isn't in it are plain text there.
- When something goes wrong, the last copy stays up and the run says why.
- Between runs GitHub keeps the matches encrypted with your key, as anyone could read that cache otherwise.
- GitHub pauses the schedule after 60 days without activity here. Actions → Every 3 hours has a button to resume it.

`npm run copy` makes the same files in `copy/`. It leaves its own build behind, so run `npm run build` before the next
`npm start`.

## Design

The dot is the unit of the whole site, because every number here is a chance out of a hundred: chances are rows of dots, "Play
it 100 times" drops one dot per simulated series, rounds are dots on a strip, players and teams are dots on a map, and the
background is a field of dots that swells into a different figure for each section.

- **Themes.** `app/styles/tokens.css` writes every colour once, as `light-dark(light, dark)`. The first visit follows the
  system; the switch in the header saves a choice in the browser and sets `data-theme` on `<html>`, which only flips
  `color-scheme`. A script in `app/layout.js` applies a saved choice before the first paint. Tiles over dark artwork
  (player cards, map tiles) set `color-scheme: dark`, and everything inside them follows.
- **Colour.** Fills use a colour as it is (`--t1`); text uses its `-ink` version (`--t1-ink`), or the `ink` class with
  `--c`, which stays readable in both themes.
- **Sections.** Each section has its own colour. A new one needs a link in `app/layout.js`, a colour in the list of rooms
  in `tokens.css`, and a figure in `components/backdrop.js`.
- **Share images.** Link previews are drawn from `lib/og.js`. The image renderer reads no CSS variables, so the dark
  theme's colours are repeated there: change a colour in both places.
- **Styles.** One file per area in `app/styles/`. Animations stop with the system's "reduce motion" setting.
- **Browsers.** Chrome or Edge 123, Safari 17.5, Firefox 128 or newer (`browserslist` in `package.json`; older targets make
  the CSS compiler rewrite `light-dark()` in a way that breaks the dark tiles).

## SEO

Every page has its own title, description, canonical URL and one `h1`. Matches, teams, players and tournaments have a share card
of their own, and add breadcrumbs and structured data. `/sitemap.xml` lists the sections, upcoming and recent matches, running and
upcoming tournaments, ranked teams and the top 150 players; `/robots.txt` points to it. Metadata always renders in `<head>`
(`htmlLimitedBots` in `next.config.mjs`).

Set `NEXT_PUBLIC_SITE_URL` to the address the site runs at, for these links and pictures. On GitHub Pages all pages share one
card, and there's no sitemap or robots.txt.
