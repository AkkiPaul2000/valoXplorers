# ValoXplorers

A VLR-style Valorant esports site built around match predictions: calibrated win probabilities, a graded call on every
match with the case for and against it, role-vs-role player matchups, map pools with a simulated veto, and a track
record measured on matches the model never saw. Next.js 16 with no UI library, in a light and a dark theme.

## Run

```bash
npm install
npm run dev      # http://localhost:3000 — the first load is slow while VLR pages are fetched
npm test         # model, calls, freshness, request limits, bracket, betting, Pick'em, news, simulator and chart-layout checks
npm run build && npm start
```

## Pages

- `/` — featured match you can play a hundred times, upcoming matches, the firmest calls, best prices, news, live events, best player in each role
- `/matches`, `/results` — schedules grouped by day, filterable by tournament, with odds on every upcoming match; the next, closest and most one-sided match on top
- `/pickem` — call single matches (the model's odds stay hidden until you do) and race it on a scoreboard with streak and upset calls, plus bracket challenges for the biggest running events (pick every match, winners and losers move through the bracket); all saved in your browser
- `/match/[id]` — match center: a hundred-dot simulator, **the call** (who to pick, a grade, how calls that firm have done, the case for and against, a fair price), **why this number** (a walk from 50–50 through every factor; switch one off to see roughly where the chance lands without it), **what if** (the odds with one thing different: ratings alone, no bookmakers, every map going one way, the next map won or lost), **betting desk** (every book's price, best price per side, expected return, Kelly stakes on your bankroll, fair prices for handicaps / total maps / correct score), **veto lab** (play the veto, odds update live), role duels, map by map, Elo chart, H2H; closing prices once it's played
- `/betting` — value board (what each side is worth next to what the best price pays), with what betting those signals has returned right beside it; bookmaker margins, the model against bookmakers on recent matches, and a bet journal (tracked bets settle against results; kept in your browser)
- `/events`, `/event/[id]` — tournaments: the season on one strip; a connected bracket (point at a team to trace its path, model odds on every open match, "My picks" mode, **roll the rest** to play out one simulated future), title odds from 4,000 simulations of what's left, stages and written format, matches, prizes, rosters
- `/news` — headlines by kind of story and by team, each with a poster set from its own words until the cover photo loads, linking to the full stories on VLR
- `/players`, `/player/[id]` — every rated pro as a card (photo over main-agent art, rarity from role score), as a dot on a map of any two stats, or in a table; each player against everyone in their role, playstyle radar with compare, agent pool, trophy cabinet, career
- `/team/[id]`, `/rankings` — rosters as cards, Elo journey with its turning points, map pool with every game; regions compared on one Elo axis, regional power rankings
- `/model` — methodology and backtest: a hundred matches at its measured hit rate, to draw again and again next to a coin; what each grade of call has earned and the latest graded calls; calibration with the range luck allows; accuracy by rating gap

## Predictions

`lib/model.js` turns parsed pages into odds and `lib/decision.js` turns odds into a call: strong pick from 70%, lean from
60%, toss-up under that. The rating core has two fitted numbers: a scale for VLR's Elo gap, with points below 1600
counting triple, and an edge for a team in its region's top 10 over one outside it. It learns from the last three years
of the 64 best teams (about 4,200 matches) and refits itself as results come in.

Checked in December 2026 on the 287 rated matches played between 13 October and 23 December by teams chosen before then,
with everything fitted on earlier matches:

| | Winners called | Brier | Log loss |
| --- | --- | --- | --- |
| Previous core | 71.8% | 0.192 | 0.571 |
| This core | 73.9% | 0.182 | 0.543 |

The grades held up on the same matches: strong picks won 120 of 148 (81%), leans 49 of 67 (73%), toss-ups 43 of 72 (60%).
Between two top-10 teams calls are much harder: 62% right over the 15 months before, and 37 of 63 on these matches, no
better than the previous core. Strong picks there have too few unseen matches (19) to judge.

The better-calibrated odds are the firm result. The extra winners are not: they all come from the top-10 edge, which was
first noticed on part of these matches, and the two cores pick differently on only 18 of them (12 to 6). `/model` keeps
the running record; it applies today's top-10 lists to older matches, a little hindsight the table above doesn't have.
In 33 of the 287 matches VLR had written a new lineup's Elo back onto its first matches, which nobody knew at the time.
With the last Elo known then, both cores do slightly better (72.2% and 75.5% of 277, log loss 0.559 and 0.534), so the
comparison stands.

Two rules were added after that check, so the numbers above don't include them. A team from 1800 Elo up counts as top 10
even when it isn't in VLR's lists (`isRanked`): four strong teams were missing in December 2026, all of them top 10 in
October. And a team whose Elo VLR has taken down goes by the last one the site saw.

Maps of a series share some form, because sweeps are more common than independent maps would give (60% of 3,098 series,
against 56%). The likely veto follows what each team plays most and only moves the winner's odds once the real one is
out. During a series the odds follow the maps won, starting from the last prices bookmakers offered before it (kept if
its page or a list was opened shortly before). A number VLR leaves blank for a player counts as average. Form, momentum,
layoffs, schedule strength, event tier, region and recency weighting were tested and left out. So was giving a new
lineup part of the Elo VLR takes from it, because it didn't call winners better; the call only warns about it
(`startedOver`). The weight for player stats can't be settled with what VLR keeps, so it is a cautious value; the
comments in `lib/model.js` say what each weight rests on.

Bookmaker prices get 75% of the final say when there are any, and all of it when VLR hasn't rated both teams: a model
that knows next to nothing would call every long shot a bargain. The 75% was set by hand, then checked on 416 matches of
2026 with prices: the best share is 74% (90% range 52% to 99%). Log loss is 0.577 for the mix, 0.580 for prices alone
and 0.606 for ratings alone; the mix called 69% of winners, the ratings 66%. The grades hold for the mix too: strong
picks won 125 of 151 (83%), leans 89 of 132 (67%), toss-ups 75 of 133 (56%). So "Calls this firm" compares a call with
prices to past calls that had them too (`getMarketRecord`), and one without to the backtest's. A bookmaker's margin
comes off by the power method (`fairProb`), because taking it off in proportion makes favourites look weaker than they
are: log loss is 0.004 lower over 586 matches, though only 0.001 lower on the 170 that weren't used to find it. Leaving
matches with a new lineup to the bookmakers alone was tested too: it helped on the 25 matches since October that
suggested it and hurt on 146 earlier ones, so it's not in.

## Design

The dot is the unit of the whole site, because every number here is a chance out of a hundred: probabilities are rows of
dots, "Play it 100 times" drops one dot per simulated series, players and teams are dots on a map, and the background is
a field of dots that swells into a different figure for each section.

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

Every page has its own title, description, canonical URL, share card and one `h1`; detail pages add breadcrumbs and
structured data (`SportsEvent` for matches and tournaments, `SportsTeam`, `ProfilePage` for players, `BreadcrumbList`,
and `WebSite` + `Organization` on the home page). `/sitemap.xml` lists the sections, upcoming and recent matches, live
tournaments, ranked teams and the top 150 players; `/robots.txt` points to it. Metadata always renders in `<head>`
(`htmlLimitedBots` in `next.config.mjs`), and pages showing the "VLR isn't answering" state are marked noindex.

URLs use `NEXT_PUBLIC_SITE_URL` if set (set it for a custom domain), else Vercel's production domain. After deploying,
submit `https://<your-domain>/sitemap.xml` in Google Search Console and Bing Webmaster Tools.

## Data

Scraped from [VLR.gg](https://www.vlr.gg), which has no public API. VLR refuses an IP's connections for hours after a
burst of requests, so the scraper stays well under that: parsed results are cached (1 minute to a month, by page type
and how close the match is), at most 2 requests run at once and start at least half a second apart, and two renders
wanting the same page share one download. Lists (schedules, home cards, brackets, Pick'em) go by the rankings page, the
last Elo the 64-team pass below saw for teams it leaves out, and bookmaker prices where there are any (`getListOdds`),
so they name the same favourite as the match page unless it's close to a coin flip. That costs one VLR page per match;
only a match's own page runs the full model, which reads about 5. Keep new features inside that budget. When a team's
own page has no Elo (VLR hides it while a lineup changes), a match page uses the same rating as lists. Links load the
next page early only on hover, focus or touch (`Link` in `components/widgets.js`), and those in lists of matches,
events, teams and players not at all (`prefetch={false}`), because each is a page our server has to build. If VLR
changes its markup, `lib/vlr.js` is the only file to fix.

Pages are read again only when they may have changed. A match page is read every minute while it's live, every 2 minutes
in the hour before, every 10 on the day and hourly before that, then once more half a day after it ends and kept for a
month. A team's pages are read when VLR's rankings or latest results show it has played, otherwise once a day. The model
is refitted every hour from the 64 best-rated teams, downloading only those that have played or whose copy is a day old.
In a simulated day with every main page open and 20 teams playing, this halved the requests to VLR (8,834 to 4,366).
Prices for lists came later. They add about 300 on such a day, because the home page reads the next 10 matches anyway
and copies of the others are good for 3 hours or more; a day with nothing but a list open costs 400 (quiet) to 2,400
(busy) match pages, where it used to cost none. A build went from 172 to 32, because the 64-team pass is now left to the
running site: a first start with an empty cache reads about 330 pages in its first minutes (the 64 teams, the prices of
up to 50 matches and the 200 finished matches of the betting record, each group one page at a time), and pages show no
track record until the teams are done.

The limits count per server process. Several instances (or serverless functions) each count for themselves, so together
they can go over them; keep it to one instance, or share the count in a store they all reach.

Open pages keep themselves current. Once the copy on screen is as old as the page's window (a minute for a live match, an
hour for one days away), `AutoRefresh` in `components/widgets.js` asks our own server whether there is a newer one and
swaps it in without a reload, so typed stakes, veto steps and scroll stay. It rests while the tab is hidden or offline.
On a match page `Moved` says how far the odds have shifted since the visitor last looked.

In development every VLR page is also saved to `.cache/vlr/`, so reworking parsers and pages re-reads HTML instead of
re-hitting VLR: copies younger than `VLR_CACHE_MINUTES` (default 30) are used as they are, and any saved copy is used
when VLR is unreachable.

VLR lists brackets column by column without saying which match feeds which, so `lib/bracket.js` links them by the
standard layouts (halving columns pair up winners, upper-bracket losers drop into same-size lower-bracket rounds,
crossed over unless VLR's placed teams say otherwise). Pages it can't read fall back to VLR's plain columns.

Bookmaker prices come from the four books VLR lists on match pages (GG.BET, Thunderpick, Rainbet, Shuffle); finished
matches keep only the winner's pre-match price. The value board costs one VLR page per match; the model-vs-bookmakers
check reads the 200 latest finished matches between ranked teams, each kept for a month. Betting maths is in
`lib/betting.js`: stakes are a quarter (or half) of the Kelly stake, capped at 3% of the bankroll, because the estimate
is never exactly right. For more books (Pinnacle, the sharp benchmark) and markets beyond the match winner, an odds API
such as OddsPapi or Odds-API.io has a free tier; it needs an API key.

Tournament formats and facts (tier, venue, organizer, patch) come from [Liquipedia](https://liquipedia.net/valorant)'s
API under CC-BY-SA 3.0, at most one request every 2 seconds and cached for a day. Their API terms ask for contact
info in the User-Agent: set `LIQUIPEDIA_CONTACT` (for example an email or URL) to include yours.

Agent portraits, colours and map art come from [valorant-api.com](https://valorant-api.com) (Riot's assets, used under
Riot's fan-content policy) and go through Next's image optimizer. A picture it can't download within 7 seconds then
loads straight from there (`PICTURE_SCRIPT` in `app/layout.js`).
