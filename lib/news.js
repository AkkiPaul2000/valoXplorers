// The news: what our own matches tell (who changed teams, who won, who's in form) and, once that's allowed, VLR's headlines.
import { plain } from "./search.js";
import { FEW } from "./teams.js";

// Put VLR.gg's headlines on /news and the home page? Their terms want permission in writing (community@vlr.gg) before a program reads
// the site. Once that's there: true.
export const HEADLINES = false;

// ---------- VLR's feed ----------

// It comes from outside, so nothing in it is taken for granted.
const NAMED = new Map(Object.entries({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }));
const decode = (text) =>
  text.replace(/&(#x?)?(\w+);/gi, (all, number, name) => {
    if (!number) return NAMED.get(name) ?? all;
    const code = parseInt(name, number.length > 1 ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
function field(item, tag) {
  const text = item.split(`<${tag}>`)[1]?.split(`</${tag}>`)[0] ?? "";
  return decode(text.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "")).replace(/[\s\p{C}]+/gu, " ").trim(); // \p{C}: what can't be seen
}

// "Thu, 31 Dec 2026 12:26:09 IST" is in a zone that no parser knows. Only the day is shown, so every zone passes for UTC.
const dateOf = (text) => Date.parse(text.replace(/ [A-Z]+$/, " GMT")) || null;

// [{ title, url, date }] in the feed's order, newest first. date: null when it can't be read.
export const parseFeed = (xml) =>
  xml
    .split("<item>")
    .slice(1, 21)
    .map((item) => ({ title: field(item, "title"), url: field(item, "link"), date: dateOf(field(item, "pubDate")) }))
    .filter((n) => n.title && /^https:\/\/www\.vlr\.gg\/\S{1,300}$/.test(n.url))
    .map((n) => (n.title.length > 200 ? { ...n, title: `${n.title.slice(0, 200)}…` } : n));

// Global, because Next gives pages a copy of this file each.
const feed = (globalThis.vlrFeed ??= { asked: 0, news: [] });
async function load() {
  const res = await fetch("https://www.vlr.gg/rss", { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`status ${res.status}`);
  const news = parseFeed((await res.text()).slice(0, 2e5));
  if (!news.length) throw new Error("no headlines in it");
  feed.news = news;
}

// VLR is asked once every half hour at most, whatever comes back. The headlines from before stay until there are newer ones, so nobody
// waits for VLR but who comes before the first ones; without any it's []. Next's own cache wouldn't do: it only keeps good answers, so
// while VLR is down every visit would ask again.
export async function getNews(on = HEADLINES) {
  if (!on) return [];
  if (Date.now() - feed.asked > 18e5) {
    feed.asked = Date.now();
    feed.loading = load().catch((error) => console.warn(`VLR's feed: ${error.message}`));
  }
  if (!feed.news.length) await feed.loading;
  return feed.news;
}

// ---------- What a headline is about ----------

const MOVE =
  /free agen|\bpart(s|ed|ing)? (ways|with)\b|explore options|\bstep(s|ped|ping)? (down|away)\b|\bstand(s|ing)?[- ]in\b|\b(adds?|acquires?|bench(es|ed)?|coach(es|ing)?|departs?|departure|joins?|leaves?|line-?up|loans?|promotes?|rebuild|releases?|retires?|retirement|retool|rosters?|sign(s|ed|ing)?|transfers?|trial(s|ing)?|welcomes?)\b|^(?!riot|vct|valorant).* announces\b/i;
const MATCH =
  /\b\d[-–]\d\b|eliminat|defeat|\bbeat|swe(ep|pt)|comeback|\b(advances?|bracket|claims?|clinch(es)?|crowned|downs|draw(n|s)?|edges|finals?|locks|matches|outlasts?|playoffs?|prevails?|preview|qualif(y|ies|ied)|recap|secures?|semis|silences?|stuns?|survives?|triumphs?|upsets?|victory|wins?)\b|stay alive|hopes alive|shuts? down|takes? down/i;
// "…ushers in new era with Rossy, iamgrq, yosemite", "…looks to climb the food chain with Sharks": whoever comes last is new there.
const WITH = / with [^\s,]+(, (and )?[^\s,]+)+$|\blooks? to\b.* with [^\s,]+$/i;

// A move is the news, whatever led to it.
export const kindOf = (title) => (MOVE.test(title) ? "transfer" : MATCH.test(title) ? "match" : WITH.test(title) ? "transfer" : "other");

const short = (name) => name.replace(/^Team /i, "").replace(/ (e-?sports?|espor|gaming|corp|clan|visa|globant)( club)?$/i, "");
const NOT = /^(coo|goat|lft|\d+[bkm]?)$/i; // team names that mean something else in a headline: "hits 1M", "LFT"
const usable = (name) => (name.length > 2 || /\d/.test(name)) && !NOT.test(name);

// "Sharper" is a team and "sharper" isn't: a name is spelled the way the team does it, in capitals, or with every word starting with one.
const spelled = (text, name) =>
  /[\p{Lu}\d]/u.test(text) && (text === name || text === text.toUpperCase() || (text.includes(" ") && !/(^| )\p{Ll}/u.test(text)));

// teams: [{ name, tag }], best first. Returns a function from a headline to the teams it names. Headlines have their own ways with names:
// "KRÜ" for KRÜ Visa, "FNATIC", "2G", "QT DIG∞" without the space. When teams share a name, it means the best of them.
export function teamFinder(teams) {
  const names = new Map();
  for (const form of [(t) => t.name, (t) => short(t.name), (t) => t.tag])
    for (const team of teams) {
      const name = form(team)?.trim() ?? "";
      if (usable(name) && !names.has(plain(name))) names.set(plain(name), { name, team });
    }
  return (title) => {
    const words = title.split(/\s+/);
    const found = new Set();
    for (let i = 0; i < words.length; i += 1)
      for (let n = 5; n > 0; n -= 1) {
        const text = words
          .slice(i, i + n)
          .join(" ")
          .replace(/^[^\p{L}\d]+|(['’]s)?[\s.,:;!?'"’”)]*$/gu, "");
        const hit = !/[,:;!?] /.test(text) && names.get(plain(text)); // "Group A, Team Liquid" isn't about A TEAM
        if (!hit || !spelled(text, hit.name)) continue;
        found.add(hit.team);
        i += n - 1; // "MIBR Academy" isn't MIBR as well
        break;
      }
    return [...found];
  };
}

// ---------- What our matches tell ----------

// A move as a headline. m: an entry of getMoves(). That has nobody without a match before, so it can't say how many are new.
export function headlineOf({ team, players }) {
  const n = players.length;
  const who = n > 1 ? `${["Two", "Three", "Four", "Five"][n - 2] ?? n} players` : players[0].name;
  return `${who} ${players.every((p) => p.back) ? `${n > 1 ? "are" : "is"} back at` : "moved to"} ${team.name}`;
}

// Moves with what each newcomer plays, looked up before the page is drawn: a card that waits for something itself is sent after the rest, in a
// piece of its own.
export const withRoles = (moves, getPlayer) =>
  Promise.all(
    moves.map(async (m) => ({ ...m, players: await Promise.all(m.players.map(async (p) => ({ ...p, role: (await getPlayer(p.id)).card.role }))) })),
  );

// Finished matches from the winner's side: the winner with its record, the loser, and the maps with the winner's rounds first.
export function winsOf(results, clubs) {
  const records = new Map(clubs.map((c) => [c.id, c]));
  return results
    .filter((m) => m.teams.some((t) => t.winner))
    .map((m) => {
      const turn = (pair) => (m.teams[0].winner ? pair : pair.toReversed());
      const [winner, loser] = turn(m.teams);
      return { ...m, winner: { ...records.get(winner.id), ...winner }, loser, maps: m.maps.map((g) => ({ ...g, score: turn(g.score) })) };
    });
}

// The teams that play these days, by how much they win and by how many they've won in a row. Between equals the better rated comes first.
export function inForm(clubs) {
  const playing = clubs.filter((c) => c.rank);
  return {
    rates: playing.filter((c) => c.w + c.l >= FEW).sort((a, b) => b.share - a.share || b.w - a.w),
    runs: playing.filter((c) => c.streak > 1).sort((a, b) => b.streak - a.streak),
  };
}
