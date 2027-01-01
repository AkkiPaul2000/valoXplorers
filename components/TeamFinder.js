"use client";
// Every team we have a match of: a search by name, tag or player, by region, in three orders.
import { useMemo, useRef } from "react";
import { flushSync } from "react-dom";
import { Search } from "lucide-react";
import { plain } from "@/lib/search";
import { FEW, findTeams, month, winRate } from "@/lib/teams";
import { Face, Orb, hasPhoto, pct, resultOf } from "./ui";
import { Link, useAddress } from "./widgets";

const SORTS = [
  ["rating", "Rating", "best rated first"],
  ["wins", "Win rate", `best win rate first. Teams with fewer than ${FEW} matches in 12 months come last: a handful says little`],
  ["name", "Name", "from A to Z"],
];
const STEP = 24; // how many to show at a time: fills rows of three, two and one

const START = { q: "", region: "All", sort: "rating", more: "0" }; // more: how often the list was made longer

const count = (n) => (n === 1 ? "1 team" : `${n || "No"} teams`);

// teams: { id, name, tag, logo, region, rank, rating, w, l, streak, last, form: [[match, opponent, rf, ra]], players: [[id or null, name]] }
export default function TeamFinder({ teams }) {
  // Where most play these days comes first.
  const regions = useMemo(() => {
    const playing = (name) => teams.filter((t) => t.region === name && t.rank).length;
    return [...new Set(teams.map((t) => t.region))].sort((a, b) => playing(b) - playing(a));
  }, [teams]);
  const [{ q, region, sort, more }, choose] = useAddress(
    START,
    (key, value) => ({ q: true, region: regions.includes(value), sort: SORTS.some(([name]) => name === value), more: /^\d\d?$/.test(value) })[key],
  );
  const set = (change) => choose({ more: "0", ...change });
  // For a button that may be gone once it's pressed: the keyboard goes on from the first of the new cards.
  const cards = useRef(null);
  const reveal = (change, from) => {
    flushSync(() => set(change));
    cards.current.querySelectorAll(".stretch")[from]?.focus();
  };
  const words = plain(q);
  const all = useMemo(() => findTeams(teams, words, sort), [teams, words, sort]);
  const within = (name) => (name === "All" ? all : all.filter((f) => f.team.region === name));
  const found = within(region);
  const shown = STEP * (1 + Number(more));
  // Without a search the teams that play these days are a list of their own; with one, the closest match comes first.
  const first = words ? found.length : found.filter((f) => f.team.rank).length;
  const [, , order] = SORTS.find(([key]) => key === sort);
  const note = words ? found.length > 1 && "the closest match first" : `with a match in the last 120 days, ${order}.`;

  return (
    <div className="stack tfind" ref={cards}>
      <div className="tfind-bar">
        <label className="search">
          <Search size={20} />
          <input
            className="input"
            type="search"
            placeholder="Team, tag or player"
            value={q}
            onChange={(e) => set({ q: e.target.value })}
            aria-label="Search teams by name, tag or player"
          />
        </label>
        <select className="select" value={sort} onChange={(e) => set({ sort: e.target.value })} aria-label="Sort by">
          {SORTS.map(([key, label]) => (
            <option key={key} value={key}>
              Sort: {label}
            </option>
          ))}
        </select>
      </div>
      <div className="seg" role="group" aria-label="Region">
        {["All", ...regions].map((name) => (
          <button key={name} type="button" aria-pressed={region === name} onClick={() => set({ region: name })}>
            {name}
            <small>{within(name).length}</small>
          </button>
        ))}
      </div>

      <h2 className="day-label" aria-live="polite">
        {count(first)} {words && `for “${q.trim()}”`} {region !== "All" && `in ${region}`} <small>{note}</small>
      </h2>
      {found.length > 0 ? (
        <Cards found={found.slice(0, Math.min(first, shown))} />
      ) : (
        <div className="row wrapflex">
          {all.length > 0 && (
            <button type="button" className="btn primary" onClick={() => reveal({ region: "All" }, 0)}>
              {count(all.length)} in other regions
            </button>
          )}
          <Link href={`/players#q=${encodeURIComponent(q.trim())}`} className="btn">
            Search all players
          </Link>
        </div>
      )}
      {shown > first && found.length > first && (
        <>
          <h2 className="day-label">
            Not playing lately <small>{count(found.length - first)} without a match in 120 days</small>
          </h2>
          <Cards found={found.slice(first, shown)} />
        </>
      )}

      {found.length > shown && (
        <button type="button" className="btn" style={{ justifySelf: "center" }} onClick={() => reveal({ more: String(Number(more) + 1) }, shown)}>
          Show more · {found.length - shown} left
        </button>
      )}
    </div>
  );
}

const Cards = ({ found }) => (
  <div className="tcards">
    {found.map(({ team, via }) => (
      <TeamCard key={team.id} t={team} via={via} />
    ))}
  </div>
);

// via: the players a search found it by.
function TeamCard({ t, via = [] }) {
  const rate = winRate(t);
  const run = Math.abs(t.streak);
  return (
    <article className="card glow tcard" data-place={t.rank}>
      <div className="row">
        <Orb src={t.logo} size={56} name={t.name} />
        <div className="grow">
          <h3>
            <Link href={`/team/${t.id}`} prefetch={false} className="stretch">
              {t.name}
            </Link>
          </h3>
          <p className="small muted">{[t.tag !== t.name && t.tag, !t.rank && `no match since ${month(t.last)}`].filter(Boolean).join(" · ")}</p>
          {via.length > 0 && <b className="small tcard-via">with {new Intl.ListFormat("en").format(via)}</b>}
        </div>
      </div>
      <dl style={{ "--won": t.w, "--n": t.w + t.l }}>
        <div>
          <dt>{t.region}</dt>
          <dd>{t.rank ? `#${t.rank}` : "–"}</dd>
        </div>
        <div>
          <dt>Elo</dt>
          <dd>{t.rating}</dd>
        </div>
        <div>
          <dt>Win rate</dt>
          <dd>
            {rate == null ? "–" : pct(rate)}{" "}
            {rate != null && (
              <small>
                {t.w}–{t.l}
              </small>
            )}
          </dd>
        </div>
      </dl>
      <div>
        <p className="row between tiny muted">
          {t.form.length > 4 ? "Last five" : t.form.length > 1 ? `All ${t.form.length} matches` : "The only match"}
          {run > 1 && (
            <b className={t.streak > 0 ? "win" : "loss"}>
              {run} {t.streak > 0 ? "wins" : "losses"} in a row
            </b>
          )}
        </p>
        <ol>
          {t.form.map(([id, opponent, rf, ra]) => {
            const [word, tone] = resultOf({ rf, ra });
            const text = `${word} ${rf}–${ra} against ${opponent}`;
            return (
              <li key={id}>
                <Link href={`/match/${id}`} prefetch={false} className="above" data-s={tone} title={text} aria-label={text}>
                  <b className={tone}>
                    {rf}–{ra}
                  </b>
                  <small className="ellipsis">{opponent}</small>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="row wrapflex">
        {t.players.map(([id, name]) => {
          const Chip = id ? Link : "span"; // someone GRID has no match of has no page
          return (
            <Chip key={id ?? name} {...(id && { href: `/player/${id}`, prefetch: false })} className="chip above" data-via={via.includes(name) ? "" : undefined}>
              {hasPhoto(id) && <Face id={id} size={24} />} {name}
            </Chip>
          );
        })}
        {!t.players.length && <span className="small muted">No current players that we know of.</span>}
      </div>
    </article>
  );
}
