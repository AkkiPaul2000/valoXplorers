// What the pages read. The store (lib/grid.js) has the matches; everything a page shows is worked out from it in
// lib/stats.js, once for each change to the store. That takes milliseconds, so pages are made anew for every visit.
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import { ready } from "./grid";
import { said } from "./announced";
import { AGENT_ROLES } from "./model";
import * as stats from "./stats";

// Global, because Next gives pages and route handlers a copy of this file each.
const made = (globalThis.gridWorld ??= {});
const world = cache(async () => {
  await connection(); // builds stop here: they have no matches
  const [store, { agents }] = await Promise.all([ready(), getGameAssets()]);
  for (const agent in agents) AGENT_ROLES[agent] ??= agents[agent].role; // new ones since this was written
  if (made.version !== store.version) Object.assign(made, { version: store.version, world: stats.world(store, undefined, said()) });
  return made.world;
});
const read = (f) => cache(async (...args) => f(await world(), ...args));

export const getUpcoming = read(stats.upcoming); // live ones first, then soonest first
export const getResults = read(stats.results); // newest first
export const getAnalysis = read(stats.analysis);
export const getRankings = read(stats.rankings);
export const getClubs = read(stats.clubs); // every team, best rated first
export const getMoves = read(stats.moves); // who changed teams lately
export const getFree = read(stats.free); // who left one and has no other yet
export const getReports = read(stats.reports); // reports and other news, by team
export const getTeam = read(stats.team);
export const getTeamMatches = read(stats.teamSeries);
export const getPlayers = read(stats.players);
export const getOthers = read(stats.others); // who isn't in that table
export const getPlayer = read(stats.player);
export const getEvents = read(stats.events);
export const getEvent = read(stats.event);
export const getCups = read(stats.cups); // the tournaments to call a winner for

// Why a page has nothing to show: { failed: what went wrong last, loading: is the first fill still running? }
export async function getStatus() {
  const { failed, running } = await ready();
  return { failed, loading: !failed && !!running };
}
// When the matches were last all up to date; null until the first fill is through.
export const getUpdated = async () => (await ready()).at;

export const known = (m) => m.teams.every((t) => t.id); // both teams
export const isLive = (m) => m.state === "live";

// Agent portraits, signature colours and map art from valorant-api.com, a community mirror of Riot's
// game assets. Every image that uses it has a fallback, so pages still render if it's down.
const noAssets = { agents: {}, maps: {} };
const loadAssets = unstable_cache(
  async () => {
    const get = async (path) => (await fetch(`https://valorant-api.com/v1/${path}`, { signal: AbortSignal.timeout(8000) })).json();
    const [agents, maps] = await Promise.all([get("agents?isPlayableCharacter=true"), get("maps")]);
    const key = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
    return {
      agents: Object.fromEntries(
        agents.data.map((a) => [
          key(a.displayName),
          {
            name: a.displayName,
            role: a.role?.displayName,
            portrait: a.fullPortrait,
            icon: a.displayIcon,
            colors: a.backgroundGradientColors.map((c) => `#${c.slice(0, 6)}`),
          },
        ]),
      ),
      maps: Object.fromEntries(maps.data.map((m) => [m.displayName, { splash: m.splash, strip: m.listViewIcon }])),
    };
  },
  ["game-assets"],
  { revalidate: 86400 },
);
// Looked at again every minute, in the background: when the host hangs, only the first visitors wait for it.
let art = null;
let asked = 0;
export function getGameAssets() {
  if (Date.now() - asked > 60000) {
    asked = Date.now();
    const before = art;
    const next = loadAssets().catch(() => before ?? noAssets);
    if (before) next.then(() => (art = next));
    else art = next;
  }
  return art;
}

// A row of the player table with its main agent's art, as <PlayerCard> wants it.
export function toCard(p, assets) {
  const art = assets.agents[p.agents[0]?.agent];
  return { ...p, agents: p.agents.slice(0, 3), art: art ? { portrait: art.portrait, colors: art.colors } : null };
}
