// VLR.gg scraper. VLR has no public API, so this fetches pages and parses them. Plain Node on purpose:
// lib/data.js caches the parsed results, and every getter throws on a page it can't read so a bad
// response is never cached.
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { parse } from "node-html-parser";

const BASE = "https://www.vlr.gg";
const HEADERS = {
  "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36",
  cookie: "abok=1", // the stats pages redirect to themselves until this cookie is set
};

// ponytail: one cap of 2 requests in flight, starts at least 500ms apart (2 a second at most). VLR refuses an IP's
// connections for hours after a burst, so this errs slow. It covers one process: Next gives pages and route handlers a
// copy of this file each, so the state is on globalThis, and next.config.mjs keeps builds to one worker. Several servers
// or serverless instances each count for themselves; sharing the cap between those would take a store they all reach.
const gate = (globalThis.vlrGate ??= { active: 0, nextStart: 0, backoffUntil: 0, waiting: [] });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function limited(fn) {
  if (gate.active < 2) gate.active += 1;
  else await new Promise((resolve) => gate.waiting.push(resolve)); // whoever finishes hands over its place
  try {
    while (Date.now() < gate.nextStart) await sleep(gate.nextStart - Date.now());
    if (Date.now() < gate.backoffUntil) throw new Error("VLR is refusing connections; backing off");
    gate.nextStart = Date.now() + 500;
    return await fn();
  } finally {
    if (gate.waiting.length) gate.waiting.shift()();
    else gate.active -= 1;
  }
}

// When VLR refuses connections (it does after heavy use), back off for a minute: fail fast instead of
// queueing dozens of doomed requests, which makes pages slow and keeps the block going.
const refused = (error) => [error?.code, error?.cause?.code].includes("ECONNREFUSED");

// Development keeps every fetched page on disk (.cache/vlr), so reworking a parser or a page re-reads
// HTML instead of re-hitting VLR. Copies younger than VLR_CACHE_MINUTES (default 30) are used as is;
// when VLR fails, any saved copy is.
const DISK = process.env.NODE_ENV === "development" ? `${process.cwd()}/.cache/vlr` : null;
const FRESH = Number(process.env.VLR_CACHE_MINUTES ?? 30) * 60000;
const diskFile = (path) => `${DISK}/${path.replace(/[^a-z0-9]+/gi, "_")}.html`;
async function fromDisk(path, maxAge) {
  if (!DISK) return null;
  try {
    if (Date.now() - (await stat(diskFile(path))).mtimeMs > maxAge) return null;
    return await readFile(diskFile(path), "utf8");
  } catch {
    return null;
  }
}

async function download(path) {
  // VLR is slow (10–20s per page at peak) and drops the odd connection, so one retry, back through the queue.
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await limited(async () => {
        const res = await fetch(BASE + path, { headers: HEADERS, signal: AbortSignal.timeout(45000) });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`VLR responded ${res.status} for ${path}`);
        return await res.text();
      });
    } catch (error) {
      if (refused(error)) gate.backoffUntil = Date.now() + 60000;
      if (attempt === 2 || refused(error)) throw error;
    }
  }
}

// Resolves to null on 404 so "doesn't exist" can be cached; anything else unexpected throws.
async function page(path) {
  let html = await fromDisk(path, FRESH);
  if (html == null) {
    try {
      html = await download(path);
      if (DISK && html)
        await mkdir(DISK, { recursive: true })
          .then(() => writeFile(diskFile(path), html))
          .catch(() => {});
    } catch (error) {
      html = await fromDisk(path, Infinity);
      if (html == null) throw error;
    }
  }
  return html && parse(html);
}

const must = (value, what) => {
  if (!value || (Array.isArray(value) && !value.length)) throw new Error(`Couldn't read ${what} from VLR`);
  return value;
};

const text = (el) => (el?.text ?? "").replace(/\s+/g, " ").trim();
const num = (s) => {
  const m = String(s ?? "").match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};
const pct = (s) => (num(s) == null ? null : num(s) / 100);
const teamId = (href) => href?.match(/\/team\/(\d+)/)?.[1] ?? null;
const eventId = (href) => href?.match(/\/event\/(\d+)/)?.[1] ?? null;
const playerId = (href) => href?.match(/\/player\/(\d+)/)?.[1] ?? null;
const matchId = (href) => href?.match(/^\/(\d+)\//)?.[1] ?? null;
const agentOf = (src) => src?.match(/agents\/([a-z0-9_-]+)\.png/)?.[1] ?? null;
const slashDate = (s) => Date.parse(s.replace(/\//g, "-")); // "2026/10/07"
export const asset = (src) => (!src ? null : src.startsWith("//") ? `https:${src}` : src.startsWith("/") ? BASE + src : src);
const photo = (src) => (!src || /\/ph\/sil|\/tmp\/vlr\.png/.test(src) ? null : asset(src)); // VLR's silhouette placeholders
const flag = (el) => el?.getAttribute("class")?.match(/\bmod-([a-z]{2})\b/)?.[1] ?? null; // <i class="flag mod-us">

// VLR's data-utc-ts is US Eastern wall time despite its name (brackets use Unix seconds instead).
function easternToUtc(wall) {
  if (/^\d+$/.test(wall ?? "")) return Number(wall) * 1000;
  const asUtc = Date.parse(`${wall?.replace(" ", "T")}Z`);
  if (Number.isNaN(asUtc)) return null;
  const eastern = Date.parse(`${new Date(asUtc).toLocaleString("sv-SE", { timeZone: "America/New_York" }).replace(" ", "T")}Z`);
  return asUtc + (asUtc - eastern);
}

// ---------- How long a copy stays good, in seconds ----------
// lib/data.js asks before it uses a stored page. Nearly everything VLR shows changes around a match, so that is when a
// page is read again, and otherwise it is left alone.

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// VLR's countdowns ("1w 2d", "9h 47m", "32m") in ms. A match without one has no date yet.
const UNIT = { w: 7 * DAY, d: DAY, h: HOUR, m: MINUTE };
export const etaMs = (eta) => (eta ? [...eta.matchAll(/(\d+)\s*([wdhm])/g)].reduce((ms, [, n, unit]) => ms + n * UNIT[unit] * 1000, 0) : Infinity);

// By the time left (ms) until a match starts: every minute once it's due or live, hourly when it's days away.
const beforeMatch = (left) => (left <= 0 ? MINUTE : left <= HOUR * 1000 ? 2 * MINUTE : left <= DAY * 1000 ? 10 * MINUTE : HOUR);

// A list of matches, by its next one, within bounds.
export function listLimit(list, least, most) {
  const left = list.map((m) => (/live/i.test(m.status) ? 0 : /completed/i.test(m.status) ? Infinity : etaMs(m.eta)));
  return Math.min(most, Math.max(least, beforeMatch(Math.min(...left))));
}

// A match page. Only one that says "final" counts as finished: it's read once more half a day after the match (late
// corrections and prices), then kept for a month.
export function matchLimit(match, now = Date.now()) {
  const left = (match?.time ?? 0) - now; // no such match, or no date yet: treated like one from long ago
  if (match?.state === "final") return Math.round(Math.min(30 * DAY, Math.max(DAY / 2, -left / 1000 - DAY / 2)));
  if (left < (-DAY / 2) * 1000) return HOUR; // never finished on VLR (postponed, abandoned)
  return match.state === "live" ? MINUTE : beforeMatch(left);
}

// An event page, by its bracket: that moves when a match in it ends.
export function eventLimit(event, now = Date.now()) {
  const open = (event?.brackets ?? []).flatMap((b) => b.cols.flatMap((c) => c.matches)).filter((m) => m.time && !m.teams.some((t) => t.winner));
  return Math.max(10 * MINUTE, beforeMatch(Math.min(...open.map((m) => m.time - now))));
}

// A team's pages change when it plays. One page, the rankings, has every ranked team's rating, and that moves with each
// match, so a copy with the same rating is still right. For other teams, and for match lists, the latest results tell.
const unseen = (name, ids, results) => results.some((m) => m.teams.some((t) => t.name === name) && !ids.includes(m.id));
export function teamLimit(team, rankings, results) {
  const ranked = rankings.find((t) => t.id === team?.id);
  const ids = team?.histories.flat().map((h) => h.matchId);
  return team && (ranked ? ranked.rating === team.rating : !unseen(team.name, ids, results)) ? DAY : HOUR;
}
export const seriesLimit = (team, series, results) =>
  team &&
  !unseen(
    team.name,
    series.map((s) => s.id),
    results,
  )
    ? DAY
    : HOUR / 2;

// ---------- Match lists ----------

function matchItems(root) {
  let day = "";
  const out = [];
  for (const el of root.querySelectorAll(".wf-label.mod-large, a.match-item")) {
    if (!el.classList.contains("match-item")) {
      day = text(el).replace(/\s*Today$/, "");
      continue;
    }
    const series = text(el.querySelector(".match-item-event-series"));
    out.push({
      id: matchId(el.getAttribute("href")),
      day,
      status: text(el.querySelector(".ml-status")),
      eta: text(el.querySelector(".ml-eta")),
      teams: el.querySelectorAll(".match-item-vs-team").map((t) => ({
        name: text(t.querySelector(".match-item-vs-team-name .text-of")),
        score: num(text(t.querySelector(".match-item-vs-team-score"))),
        winner: t.classList.contains("mod-winner"),
        flag: flag(t.querySelector(".flag")),
      })),
      series,
      event: text(el.querySelector(".match-item-event")).replace(series, "").trim(),
      icon: asset(el.querySelector(".match-item-icon img")?.getAttribute("src")),
    });
  }
  return out;
}

export const getUpcoming = async () => must(matchItems(await page("/matches")), "the match schedule");
export const getResults = async () => must(matchItems(await page("/matches/results")), "recent results");

// ---------- Match page ----------

export async function getMatch(id) {
  const root = await page(`/${id}`);
  if (!root) return null;
  const header = must(root.querySelector(".match-header"), `match ${id}`);
  const teams = header.querySelectorAll("a.match-header-link").map((a) => ({
    id: teamId(a.getAttribute("href")),
    name: text(a.querySelector(".wf-title-med")),
    logo: asset(a.querySelector("img")?.getAttribute("src")),
  }));
  const notes = header.querySelectorAll(".match-header-vs-note").map(text);
  const score = text(header.querySelector(".match-header-vs-score .js-spoiler, .match-header-vs-score .sp-hide")).match(/(\d+)\s*:\s*(\d+)/);
  const state = notes[0]?.toLowerCase() ?? "";

  // Bookmaker prices: both sides before the match; once it's played VLR keeps only the winner's pre-match
  // price ("closing"). The book is named by its logo file (/img/pd/ggbet.png).
  const items = root.querySelectorAll(".match-bet-item");
  const book = (a) =>
    a
      .querySelector("img")
      ?.getAttribute("src")
      ?.match(/\/pd\/([\w-]+)\./)?.[1] ?? "book";
  const books = items
    .filter((a) => !a.classList.contains("mod-post-odds"))
    .map((a) => {
      const o = [".mod-1", ".mod-2"].map((m) => num(text(a.querySelector(`.match-bet-item-odds${m}`))));
      return { book: book(a), odds: text(a.querySelector(".match-bet-item-half.mod-1 .match-bet-item-team-name")) === teams[1]?.name ? o.reverse() : o };
    })
    .filter((b) => b.odds.every((x) => x > 1));
  const closing = items
    .filter((a) => a.classList.contains("mod-post-odds"))
    .map((a) => ({
      book: book(a),
      team: text(a.querySelector(".match-bet-item-return-msg .match-bet-item-teamzzz")),
      odds: num(text(a.querySelector(".match-bet-item-return-short .match-bet-item-odds"))),
    }))
    .filter((c) => c.odds > 1);

  // Lineups: the first game's scoreboard lists all ten players, each tagged with their team.
  const lineups = {};
  for (const a of root.querySelector(".vm-stats-game")?.querySelectorAll(".ovw-player a") ?? []) {
    const tag = text(a.querySelector(".ovw-player-tag"));
    (lineups[tag] ||= []).push({ id: playerId(a.getAttribute("href")), name: text(a.querySelector(".ovw-player-name")) });
  }

  return {
    id,
    teams,
    event: text(header.querySelector(".match-header-event div div")),
    eventId: eventId(header.querySelector("a.match-header-event")?.getAttribute("href")),
    series: text(header.querySelector(".match-header-event-series")),
    eventIcon: asset(header.querySelector(".match-header-event img")?.getAttribute("src")),
    time: easternToUtc(header.querySelector("[data-utc-ts]")?.getAttribute("data-utc-ts")),
    patch: text(header).match(/Patch [\d.]+/)?.[0] ?? null,
    bo: Number(notes.join(" ").match(/Bo(\d)/i)?.[1]) || 3,
    state: state === "final" ? "final" : state === "live" ? "live" : "upcoming",
    eta: state === "final" || state === "live" ? null : notes[0],
    score: score ? [Number(score[1]), Number(score[2])] : null,
    vetoNote: text(header.querySelector(".match-header-note")),
    odds: books.map((b) => b.odds),
    books,
    closing,
    lineups: Object.entries(lineups).map(([tag, players]) => ({ tag, players })),
    h2h: root.querySelectorAll(".match-h2h-matches a").map((a) => ({
      id: matchId(a.getAttribute("href")),
      date: slashDate(text(a.querySelector(".match-h2h-matches-date"))),
      event: text(a.querySelector(".match-h2h-matches-event-name")),
      s1: num(text(a.querySelector(".rf"))),
      s2: num(text(a.querySelector(".ra"))),
    })),
  };
}

// ---------- Teams ----------

export async function getTeam(id) {
  const root = await page(`/team/${id}`);
  if (!root) return null;
  const name = must(text(root.querySelector(".team-header-name h1")), `team ${id}`);
  const blocks = root.querySelectorAll(".core-rating-block");
  const active = root.querySelector(".core-rating-block.mod-active") ?? blocks[0];
  const roster = root.querySelectorAll(".team-roster-item").map((el) => ({
    id: playerId(el.querySelector("a")?.getAttribute("href")),
    name: text(el.querySelector(".team-roster-item-name-alias")),
    real: text(el.querySelector(".team-roster-item-name-real")),
    photo: photo(el.querySelector("img")?.getAttribute("src")),
    role: text(el.querySelector(".team-roster-item-name-role")).toLowerCase(),
    captain: !!el.querySelector(".fa-star"),
  }));
  const isStaff = (p) => /coach|manager|analyst|director|performance|staff|owner|ceo/.test(p.role);
  const histories = blocks.map(ratingHistory);

  return {
    id,
    name,
    tag: text(root.querySelector(".team-header-tag")) || name,
    logo: asset(root.querySelector(".team-header-logo img")?.getAttribute("src")),
    country: text(root.querySelector(".team-header-country")),
    rank: num(text(active?.querySelector(".rank-num"))),
    region: text(active?.querySelector(".rating-txt")),
    rating: num(text(active?.querySelector(".team-rating-info-section.mod-rating .rating-num"))),
    record: [".win", ".loss"].map((c) => num(text(active?.querySelector(`.mod-streak ${c}`)))),
    history: histories[blocks.indexOf(active)] ?? [],
    histories,
    players: roster.filter((p) => !isStaff(p)),
    staff: roster.filter(isStaff),
  };
}

// One rating-graph point per match: date, result, Elo change and both teams' pre-match Elo.
function ratingHistory(block) {
  const hrefs = Object.fromEntries(
    block.querySelectorAll("circle[data-pt-id]").map((c) => [c.getAttribute("data-pt-id"), c.getAttribute("onclick")?.match(/href='\/(\d+)\//)?.[1]]),
  );
  return block
    .querySelectorAll(".tip[data-pt-id]")
    .map((tip) => {
      const [date, , event] = tip.querySelectorAll("div");
      const m = text(tip.querySelector(".result")).match(/(Win|Loss)\s*([+-]?\d+)\D+?(\d+)\s*vs\.\s*(\d+)/);
      if (!m) return null;
      return {
        matchId: hrefs[tip.getAttribute("data-pt-id")] ?? null,
        date: Date.parse(`${text(date)} UTC`),
        opponent: text(tip.querySelector(".tip-title")).replace(/^vs\.\s*/, ""),
        event: text(event),
        win: m[1] === "Win",
        delta: Number(m[2]),
        rating: Number(m[3]),
        oppRating: Number(m[4]),
      };
    })
    .filter(Boolean);
}

// Series rows (team and player pages share the markup): per-map scores and both compositions,
// newest first, from the page owner's side.
function seriesList(root) {
  return root
    .querySelectorAll("a.m-item")
    .map((a) => {
      const [rf, ra] = a.querySelectorAll(".m-item-result span").map((s) => num(text(s)));
      if (rf == null || ra == null) return null;
      const right = a.querySelector(".m-item-team.mod-right");
      const date = slashDate(text(a.querySelector(".m-item-date div")));
      const games = a.parentNode
        .querySelectorAll(".m-item-games-item")
        .map((g) => {
          const score = text(g.querySelector(".score")).match(/(\d+)\D+(\d+)/);
          const [comp, oppComp] = g.querySelectorAll(".m-item-games-comp").map((c) =>
            c
              .querySelectorAll("img")
              .map((i) => agentOf(i.getAttribute("src")))
              .filter(Boolean),
          );
          return { date, map: text(g.querySelector(".map")), rf: Number(score?.[1]), ra: Number(score?.[2]), comp, oppComp };
        })
        .filter((g) => g.map && Number.isFinite(g.rf) && Number.isFinite(g.ra));
      return {
        id: matchId(a.getAttribute("href")),
        date,
        event: text(a.querySelector(".m-item-event div")),
        eventIcon: asset(a.querySelector(".m-item-thumb img")?.getAttribute("src")),
        opponent: text(right?.querySelector(".m-item-team-name")),
        oppTag: text(right?.querySelector(".m-item-team-tag")),
        oppLogo: asset(a.querySelector(".m-item-logo.mod-right img")?.getAttribute("src")),
        rf,
        ra,
        win: rf > ra,
        games,
      };
    })
    .filter(Boolean);
}

export async function getTeamMatches(id) {
  const root = must(await page(`/team/matches/${id}/`), `team ${id} matches`);
  must(root.querySelector(".wf-nav"), `team ${id} matches`);
  return seriesList(root);
}

export async function getRankings() {
  const root = await page("/rankings");
  const teams = root?.querySelectorAll(".world-rankings-col").flatMap((col) => {
    const region = text(col.querySelector("h2"));
    return col.querySelectorAll("tr").map((tr) => ({
      id: teamId(tr.querySelector(".rank-item-team a")?.getAttribute("href")),
      region,
      rank: num(text(tr.querySelector(".rank-item-rank"))),
      name: tr.querySelector(".rank-item-team")?.getAttribute("data-sort-value") ?? "",
      country: text(tr.querySelector(".rank-item-team-country")),
      logo: asset(tr.querySelector(".rank-item-team img")?.getAttribute("src")),
      rating: num(tr.querySelector(".rank-item-rating")?.getAttribute("data-sort-value")),
    }));
  });
  return must(teams, "the rankings");
}

// ---------- Players ----------

// Every player with 100+ rounds in the last 90 days. VLR pages the table 100 rows at a time; stop at
// the first short page instead of guessing how many there are.
export async function getPlayerStats() {
  const query = "event_group_id=all&region=all&min_rounds=100&min_rating=0&agent=all&map_id=all&timespan=90d";
  const roots = [];
  for (let n = 1; n <= 10; n += 1) {
    const root = await page(`/stats/?${query}&page=${n}`);
    roots.push(root);
    if ((root?.querySelectorAll("tbody tr").length ?? 0) < 100) break;
  }
  const players = new Map();
  for (const tr of roots.flatMap((root) => root?.querySelectorAll("tbody tr") ?? [])) {
    const id = playerId(tr.querySelector("td.mod-player a")?.getAttribute("href"));
    if (!id || players.has(id)) continue;
    const col = (key) => text(tr.querySelector(`td[data-col="${key}"]`));
    const fk = num(col("fk"));
    const fd = num(col("fd"));
    players.set(id, {
      id,
      name: text(tr.querySelector(".st-pl-name")),
      team: text(tr.querySelector(".st-pl-country")), // VLR's class name; it holds the team tag
      agents: tr.querySelectorAll(".st-agent").map((s) => ({ agent: agentOf(s.querySelector("img")?.getAttribute("src")), pct: num(text(s)) ?? 0 })),
      maps: num(col("maps")),
      rounds: num(col("rnd")),
      rating: num(col("rating2")),
      acs: num(col("acs")),
      kd: num(col("kd")),
      kast: pct(col("kast")),
      adr: num(col("adr")),
      kpr: num(col("kpr")),
      apr: num(col("apr")),
      fkpr: pct(col("fbpr")),
      fdpr: pct(col("fdpr")),
      hs: pct(col("hsp")),
      clp: pct(col("clp")), // null, like any number VLR leaves blank
      fkfd: fd ? fk / fd : fk || null,
    });
  }
  return must([...players.values()], "player stats");
}

// Profile, 90-day agent pool, current and past teams, placements and recent series.
export async function getPlayer(id) {
  const root = await page(`/player/${id}/?timespan=90d`);
  if (!root) return null;
  const header = must(root.querySelector(".player-header"), `player ${id}`);
  const after = (label) => root.querySelectorAll("h2.wf-label").find((h) => text(h).startsWith(label))?.nextElementSibling;
  const teams = (label) =>
    (after(label)?.querySelectorAll("a.wf-module-item") ?? []).map((a) => ({
      id: teamId(a.getAttribute("href")),
      name: text(a.querySelector('div[style*="font-weight"]')),
      logo: asset(a.querySelector("img")?.getAttribute("src")),
      note: a.querySelectorAll(".ge-text-light").map(text).filter(Boolean).join(" · "),
    }));
  const columns = root.querySelectorAll("table.st-table thead th").map(text);
  const col = (cells, label) => cells[columns.indexOf(label)];
  const agents = root
    .querySelectorAll("table.st-table tbody tr")
    .map((tr) => {
      const cells = tr.querySelectorAll("td").map(text);
      const use = col(cells, "Use")?.match(/\((\d+)\)\s*(\d+)%/);
      const rounds = num(col(cells, "Rnd")) || 0;
      return {
        agent: agentOf(tr.querySelector("img")?.getAttribute("src")),
        maps: Number(use?.[1] ?? 0),
        use: Number(use?.[2] ?? 0) / 100,
        rounds,
        rating: num(col(cells, "R")),
        acs: num(col(cells, "ACS")),
        kd: num(col(cells, "K:D")),
        kast: pct(col(cells, "KAST")),
        adr: num(col(cells, "ADR")),
        kpr: num(col(cells, "KPR")),
        apr: num(col(cells, "APR")),
        fkpr: rounds ? num(col(cells, "FK")) / rounds : null,
        fdpr: rounds ? num(col(cells, "FD")) / rounds : null,
      };
    })
    .filter((a) => a.agent && a.rounds);
  const placements = root.querySelectorAll("a.player-event-item").map((a) => {
    const detail = text(a).replace(text(a.querySelector(".text-of")), "");
    return {
      id: eventId(a.getAttribute("href")),
      event: text(a.querySelector(".text-of")),
      place: detail.match(/\d+(?:st|nd|rd|th)(?:[–-]\d+(?:st|nd|rd|th))?/)?.[0] ?? "",
      prize: detail.match(/\$[\d,]+/)?.[0] ?? "",
      stage: detail.split(/–|-/)[0].trim(),
    };
  });
  const flagEl = header.querySelector(".flag");
  return {
    id,
    name: text(header.querySelector("h1")),
    real: text(header.querySelector(".player-real-name")),
    photo: photo(header.querySelector(".wf-avatar img")?.getAttribute("src")),
    flag: flag(flagEl),
    country: text(flagEl?.parentNode),
    socials: header.querySelectorAll("a[href^='http']").map((a) => ({ href: a.getAttribute("href"), label: text(a) })),
    agents,
    team: teams("Current Teams")[0] ?? null,
    pastTeams: teams("Past Teams"),
    winnings: text(root.querySelector(".player-event-item")?.parentNode.querySelector("span")) || null,
    placements,
    results: seriesList(root).slice(0, 10),
  };
}

// ---------- Events ----------

export async function getEvents() {
  const root = must(await page("/events"), "events");
  const events = root.querySelectorAll("a.event-item").map((a) => {
    const prize = text(a.querySelector(".mod-prize"))
      .replace(/Prize Pool$/i, "")
      .trim();
    return {
      id: eventId(a.getAttribute("href")),
      name: text(a.querySelector(".event-item-title")),
      status: text(a.querySelector(".event-item-desc-item-status")).toLowerCase(),
      prize,
      prizeValue: num(prize.replace(/,/g, "")) ?? 0,
      dates: text(a.querySelector(".mod-dates"))
        .replace(/Dates$/i, "")
        .trim(),
      flag: flag(a.querySelector(".mod-location .flag")),
      logo: asset(a.querySelector(".event-item-thumb img")?.getAttribute("src")),
    };
  });
  return must(events, "events");
}

// Header, brackets (upper/lower, column by column) and the teams with their rosters.
export async function getEvent(id) {
  const root = await page(`/event/${id}`);
  return root && parseEvent(root, id);
}

export function parseEvent(root, id) {
  const header = must(root.querySelector(".event-header"), `event ${id}`);
  const meta = Object.fromEntries(header.querySelectorAll(".event-header-main-meta > div").map((d) => [text(d.querySelector(".label")).toLowerCase(), d]));
  return {
    id,
    name: text(header.querySelector(".event-header-main-title")),
    desc: text(header.querySelector(".event-header-main-desc")),
    series: text(header.querySelector(".event-header-main-bc a")),
    logo: asset(header.querySelector(".event-header-thumb img")?.getAttribute("src")),
    dates: text(meta.dates?.querySelector(".value")),
    prize: text(meta.prize?.querySelector(".value")),
    location: text(meta.location?.querySelector(".value")),
    flag: flag(meta.location?.querySelector(".flag")),
    brackets: root.querySelectorAll(".bracket-container").map((c) => ({
      name: c.classList.contains("mod-lower") ? "Lower bracket" : c.classList.contains("mod-upper") ? "Upper bracket" : "Bracket",
      cols: c.querySelectorAll(".bracket-col").map((column) => ({
        label: text(column.querySelector(".bracket-col-label")),
        matches: column.querySelectorAll(".bracket-item").map((m) => ({
          id: matchId(m.getAttribute("href")),
          time: easternToUtc(m.querySelector("[data-utc-ts]")?.getAttribute("data-utc-ts")),
          teams: m.querySelectorAll(".bracket-item-team").map((t) => ({
            id: t.getAttribute("data-team-id"),
            name: text(t.querySelector(".bracket-item-team-name")) || "TBD",
            logo: asset(t.querySelector("img")?.getAttribute("src")),
            score: num(text(t.querySelector(".bracket-item-team-score"))),
            winner: t.classList.contains("mod-winner"),
          })),
        })),
      })),
    })),
    // Stages in VLR's order (latest first), each with its dates.
    stages: root.querySelectorAll(".wf-subnav-item").map((a) => ({
      name: text(a.querySelector(".wf-subnav-item-title")),
      dates: text(a.querySelector(".ge-text-light")),
      current: a.classList.contains("mod-active"),
    })),
    prizes: root
      .querySelectorAll(".wf-ptable--standings .row")
      .slice(1)
      .map((row) => {
        const [place, prize, team] = row.querySelectorAll(".cell");
        return {
          place: text(place),
          prize: text(prize),
          team: text(team?.querySelector(".text-of")?.childNodes[0]) || "TBD", // the country and a spoiler note follow the name
          teamId: teamId(team?.querySelector("a")?.getAttribute("href")),
          logo: photo(team?.querySelector("img")?.getAttribute("src")),
        };
      }),
    teams: root.querySelectorAll(".event-team").map((t) => ({
      id: teamId(t.querySelector(".event-team-name")?.getAttribute("href")),
      name: text(t.querySelector(".event-team-name")),
      logo: asset(t.querySelector(".event-team-players-mask-team")?.getAttribute("src")),
      note: text(t.querySelector(".event-team-note")),
      players: t
        .querySelectorAll(".event-team-players-item")
        .map((p) => ({ id: playerId(p.getAttribute("href")), name: text(p), flag: flag(p.querySelector(".flag")) })),
    })),
  };
}

export const getEventMatches = async (id) => matchItems(must(await page(`/event/matches/${id}/?series_id=all`), `event ${id} matches`));

// ---------- News ----------

export async function getNews() {
  const root = must(await page("/news"), "news");
  const items = root
    .querySelectorAll("a.wf-module-item")
    .filter((a) => /^\/\d+\//.test(a.getAttribute("href") ?? ""))
    .map((a) => {
      const [title, teaser, meta] = a.querySelector("div").childNodes.filter((n) => n.rawTagName === "div");
      const info = text(meta);
      return {
        id: matchId(a.getAttribute("href")),
        url: BASE + a.getAttribute("href"),
        title: text(title),
        teaser: text(teaser),
        flag: flag(meta?.querySelector(".flag")),
        date: Date.parse(`${info.match(/[A-Z][a-z]+ \d{1,2}, \d{4}/)?.[0]} UTC`) || null,
        author: info.match(/by\s+(.+)$/)?.[1] ?? "",
      };
    });
  return must(items, "news");
}

// The article's share image (og:image) — the cover a link preview would show.
export async function getArticleCover(id) {
  const root = await page(`/${id}`);
  const src = root?.querySelector('meta[property="og:image"]')?.getAttribute("content");
  return src && !/vlr\.gg\/img\/vlr\/logo/.test(src) ? asset(src) : null;
}
