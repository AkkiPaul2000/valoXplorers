// Liquipedia (content under CC-BY-SA 3.0) through its MediaWiki API, following
// https://liquipedia.net/api-terms-of-use: at most one request every 2 seconds, an identifying
// User-Agent, and results cached as long as possible (lib/data.js keeps them for a day).
const API = "https://liquipedia.net/valorant/api.php";
const UA = `ValoXplorers/0.1 (Valorant fan site${process.env.LIQUIPEDIA_CONTACT ? `; ${process.env.LIQUIPEDIA_CONTACT}` : ""})`;

let nextStart = 0;
async function api(params) {
  const delay = nextStart - Date.now();
  nextStart = Math.max(Date.now(), nextStart) + 2100;
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  const res = await fetch(`${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`, {
    headers: { "user-agent": UA, "accept-encoding": "gzip" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Liquipedia responded ${res.status}`);
  return res.json();
}

// Wikitext → plain text for what a Format section uses: links, bold/italics and simple templates.
export function plain(wiki = "") {
  return wiki
    .replace(/<[^>]+>/g, "")
    .replace(/\{\{Abbr\/(\w+)\}\}/gi, "$1")
    .replace(/\{\{(?:player|team|teamshort|teampart)\|([^|}]+)[^}]*\}\}/gi, "$1")
    .replace(/\{\{[^{}|]+\|(?:[^{}|]*\|)*([^{}|=]+)\}\}/g, "$1") // other templates: their last plain argument
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, "$1")
    .replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, "$1")
    .replace(/'{2,}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// The "Format" section as nested bullets [{ depth, text }], skipping collapsible detail blocks.
export function formatSection(wikitext = "") {
  const start = wikitext.search(/^=+\s*Format\s*=+\s*$/m);
  if (start < 0) return [];
  const lines = wikitext.slice(start).split("\n");
  const level = lines[0].match(/^=+/)[0].length;
  const out = [];
  let hidden = 0;
  for (const line of lines.slice(1)) {
    const heading = line.match(/^(=+)[^=]/);
    if (heading && heading[1].length <= level) break;
    hidden += (line.match(/<div/g) ?? []).length - (line.match(/<\/div>/g) ?? []).length;
    if (hidden > 0 || line.includes("mw-customtoggle")) continue;
    const bullet = line.match(/^(\*+)\s*(.*)$/);
    const text = bullet && plain(bullet[2]);
    if (text) out.push({ depth: bullet[1].length, text });
  }
  return out;
}

// Infobox fields can share a line ("|venue1=X|venue1link=…"), so a value ends at the next "|".
const field = (wikitext, name) => wikitext.match(new RegExp(`\\|${name}=([^|\\n]*)`))?.[1].trim() || null;

// Liquipedia's page for a tournament (found by name), its format and key facts, or null.
export async function getTournamentInfo(name) {
  // Search ranks season overviews and team pages too; take the title sharing the most words with the name.
  const year = name.match(/20\d\d/)?.[0];
  const words = name.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const overlap = (title) => words.filter((w) => title.toLowerCase().includes(w)).length;
  const hits = (await api({ action: "query", list: "search", srsearch: name, srlimit: "10", srnamespace: "0" })).query.search;
  const hit = hits.filter((h) => !year || h.title.includes(year)).sort((a, b) => overlap(b.title) - overlap(a.title))[0];
  if (!hit) return null;
  const page = (await api({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: hit.title })).query.pages[0];
  const wikitext = page?.revisions?.[0]?.slots?.main?.content ?? "";
  if (!wikitext.includes("{{Infobox league")) return null;
  return {
    title: page.title,
    url: `https://liquipedia.net/valorant/${encodeURI(page.title.replace(/ /g, "_"))}`,
    format: formatSection(wikitext),
    tier: field(wikitext, "liquipediatier"),
    type: field(wikitext, "type"),
    venue: plain(field(wikitext, "venue1") ?? field(wikitext, "venue") ?? ""),
    city: field(wikitext, "city"),
    organizer: plain(field(wikitext, "organizer") ?? ""),
    patch: field(wikitext, "patch"),
  };
}
