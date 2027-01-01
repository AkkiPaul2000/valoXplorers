// Makes the copy of the site that GitHub Pages serves; .github/workflows/pages.yml runs this every few hours. Pages can only
// serve files, so this builds the app for that address, runs it, and saves what it answers in copy/:
//   npm run sync && node scripts/copy.mjs https://<name>.github.io/<repo>
// The matches come from .cache/grid.json as npm run sync left it: nothing here asks GRID, or needs the key.
// What works differently there (links, pictures, refreshing, pages that aren't in the copy) goes by COPY in lib/site.js.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import sharp from "sharp"; // comes with Next

const site = process.argv[2].replace(/\/$/, "");
const base = new URL(site).pathname;
const host = "http://127.0.0.1:3999";
const lists = ["/", "/matches", "/results", "/events", "/pickem", "/news", "/teams", "/players", "/rankings", "/model"];
const ROOM = 800e6; // bytes of pages; GitHub takes a site of up to 1 GB, pictures and scripts included
const started = Date.now();

function fail(why) {
  console.log(`::error title=No new copy::${why}, so the last one stays up.`);
  process.exit(1);
}
if (!existsSync(".cache/grid.json")) fail("There are no matches yet (npm run sync gets them)");

const env = { ...process.env, NEXT_PUBLIC_SITE_URL: site, NEXT_PUBLIC_COPY: base };
const next = "node_modules/next/dist/bin/next";
if (spawnSync(process.execPath, [next, "build"], { env, stdio: "inherit" }).status !== 0) fail("The build failed");
const server = spawn(process.execPath, [next, "start", "-p", "3999", "-H", "127.0.0.1"], { env, stdio: "inherit" });
server.on("exit", () => fail("The app stopped"));
process.on("exit", () => server.kill("SIGKILL"));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ask = (path) => fetch(`${host}${base}${path === "/" ? "" : path}`).catch(() => new Response("", { status: 504 }));
while (!(await ask("/icon.svg")).ok) await sleep(500);

// While the server is still reading its data, pages come in pieces that only a browser puts together: ask once more, then.
const whole = (html) => !html.includes('$RS("S:') && html.lastIndexOf('<div hidden id="S:') < html.indexOf("self.__next_f");
async function get(path) {
  for (let tries = 1; ; tries += 1) {
    const res = await ask(path);
    const html = await res.text();
    if (whole(html)) return { status: html.includes("<template data-dgst=") ? "an error" : res.status, html };
    if (tries === 10) return { status: res.ok ? "in pieces" : res.status };
    await sleep(1000);
  }
}

// The lists, then what they link to, then what those pages link to, and so on while there's room.
const pages = new Map(); // path → HTML
const failed = [];
let size = 0;
for (let paths = lists; paths.length && size < ROOM;) {
  const found = new Set();
  const queue = [...paths];
  const worker = async () => {
    while (queue.length && size < ROOM) {
      const path = queue.shift();
      const { status, html } = await get(path);
      if (status !== 200) {
        failed.push(`${path} (${status})`);
        continue;
      }
      pages.set(path, html);
      size += html.length;
      for (const [, to] of html.matchAll(new RegExp(`href="${base}(/(?:match|team|event|player)/\\d+)["#]`, "g"))) found.add(to);
      // Who the player page's cards and its search show later, and the teams the finder does
      if (path === "/players") for (const [, id] of html.matchAll(/(?:\\"id\\":|\[)\\"(\d+)\\",\\"/g)) found.add(`/player/${id}`);
      if (path === "/teams") for (const [, id] of html.matchAll(/\\"id\\":\\"(\d+)\\",\\"name\\":\\"[^\\]*\\",\\"tag\\"/g)) found.add(`/team/${id}`);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  paths = [...found].filter((path) => !pages.has(path));
}
const missing = `${failed.length} pages couldn't be made: ${failed.slice(0, 5).join(", ")}`;
if (lists.some((path) => !pages.has(path)) || failed.length > pages.size / 20) fail(missing);
if (![...pages.keys()].some((path) => path.startsWith("/match/"))) fail("there's no match in .cache/grid.json");
if (failed.length) console.log(`::warning title=Pages left out::${missing}`);

await rm("copy", { recursive: true, force: true });
async function write(name, data) {
  await mkdir(dirname(name), { recursive: true });
  await writeFile(name, data);
}
// React sends whatever waited for data after the rest, hidden, and moves it into place 0.3 s after the page shows. In a file it can
// be there from the start, so no loading screen flashes up and a link to a section finds it.
function inPlace(page, [div, id]) {
  const from = page.indexOf(div);
  const to = page.lastIndexOf("</div><script>", page.indexOf(`$RC("B:${id}","S:${id}")`));
  const hole = new RegExp(`<!--\\$\\?--><template id="B:${id}"></template>.*?<!--/\\$-->`, "s");
  if (to < from || !hole.test(page)) return page;
  return (page.slice(0, from) + page.slice(to + 6)).replace(hole, () => `<!--$-->${page.slice(from + div.length, to)}<!--/$-->`);
}
// What isn't in the copy can't be opened there, so it isn't a link either (a:not([href]) in styles/base.css).
const link = (all, kind, id) => (pages.has(`/${kind}/${id}`) ? all : "");
// Pages can't tell what kind of file an address without an ending is, so every page shares the one preview picture.
const tidy = (html) =>
  [...html.matchAll(/<div hidden id="S:(\w+)">/g)]
    .reduce(inPlace, html)
    .replace(new RegExp(`href="${base}/(match|team|event|player)/(\\d+)(?:#[^"]*)?"`, "g"), link)
    .replace(/(<meta (?:property|name)="(?:og|twitter):image" content=")[^"]*/g, `$1${site}/share.png`);
// The finder draws its cards later, so it's told what there is (CopyLink in components/widgets.js).
const told = `<script>PAGES=new Set("${[...pages.keys()].join(" ")}".split(" "))</script></head>`;
pages.set("/teams", pages.get("/teams").replace("</head>", told));
for (const [path, html] of pages) await write(`copy${path === "/" ? "/index" : path}.html`, tidy(html));
await write("copy/404.html", tidy((await get("/not-in-the-copy")).html));
for (const [path, name = path] of [["/icon.svg"], ["/manifest.webmanifest"], ["/opengraph-image", "/share.png"]])
  await write(`copy${name}`, Buffer.from(await (await ask(path)).arrayBuffer()));
await cp("public", "copy", { recursive: true });

// The scripts and styles of earlier builds too: for some minutes after a change, browsers still have pages that ask for them.
for (const dir of ["chunks", "media"]) await cp(`.next/static/${dir}`, `.next/cache/static/${dir}`, { recursive: true });
await cp(".next/cache/static", "copy/_next/static", { recursive: true });

// The pictures lib/copy-image.js names, each made once. When one can't be had, the browser loads the original.
const shrink = (original, width) => sharp(original).resize({ width: Number(width), withoutEnlargement: true }).webp({ quality: 75 }).toBuffer();
const originals = {};
async function make(picture) {
  const [, name, width, url] = picture.match(/\/(img\/.+-(\d+)\.webp)\?url=(https%3A%2F%2Fmedia\.valorant-api\.com%2F.+)/) ?? [];
  if (!name || existsSync(`.next/cache/${name}`)) return;
  try {
    const original = await (originals[url] ??= fetch(decodeURIComponent(url), { signal: AbortSignal.timeout(60000) }).then((res) => res.arrayBuffer()));
    await write(`.next/cache/${name}`, await shrink(Buffer.from(original), width));
  } catch {}
}
await Promise.all([...new Set([...pages.values()].flatMap((html) => html.match(new RegExp(`${base}/img/[^"\\\\\\s]+`, "g")) ?? []))].map(make));
if (existsSync(".next/cache/img")) await cp(".next/cache/img", "copy/img", { recursive: true });
// The players' photos in every size there is (next.config.mjs), because the lists that the browser draws show them too. A new photo can have
// the name of an old one, so these aren't kept.
for (const photo of (await readdir("public/photos")).filter((file) => /^\d+\./.test(file)))
  for (const width of [64, 256, 640, 1080]) await write(`copy/img/photos/${photo.split(".")[0]}-${width}.webp`, await shrink(`public/photos/${photo}`, width));

const count = (kind) => [...pages.keys()].filter((path) => path.startsWith(`/${kind}/`)).length;
console.log(
  `::notice title=New copy::${pages.size} pages with ${count("match")} matches, ${count("team")} teams, ${count("player")} players and ${count("event")} tournaments; ${Math.round(size / 1e6)} MB; ${Math.round((Date.now() - started) / 60000)} minutes`,
);
process.exit(); // and the server with it
