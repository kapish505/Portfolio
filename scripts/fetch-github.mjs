// Pulls Kapish's public GitHub data into src/data/*.json.
// Run with `npm run data` (no token needed). Re-run before each deploy to refresh the hero soundwave.
import { writeFile, mkdir } from "node:fs/promises";

const USER = "kapish505";
const OUT = new URL("../src/data/", import.meta.url);
const UA = { "User-Agent": "kapish505-portfolio-build", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
import { readFile } from "node:fs/promises";
const CACHE = new URL("./cache/", import.meta.url);

// API call with an on-disk cache, so a rate-limited build still works.
async function api(path, file) {
  try {
    const json = await (await get(`https://api.github.com${path}`)).json();
    await mkdir(CACHE, { recursive: true });
    await writeFile(new URL(file, CACHE), JSON.stringify(json));
    return json;
  } catch (e) {
    console.warn(`GitHub API unavailable (${e.message}); using scripts/cache/${file}`);
    return JSON.parse(await readFile(new URL(file, CACHE), "utf8"));
  }
}

async function get(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

// All-time contribution calendar, one request per year since the account was created.
async function contributions(createdYear) {
  const days = [];
  const thisYear = new Date().getFullYear();
  try {
    for (let y = createdYear; y <= thisYear; y++) {
      const html = await (await get(`https://github.com/users/${USER}/contributions?from=${y}-01-01&to=${y}-12-31`)).text();
      const dateById = new Map();
      for (const m of html.matchAll(/data-date="(\d{4}-\d{2}-\d{2})"\s+id="([^"]+)"/g)) dateById.set(m[2], m[1]);
      for (const m of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]*)</g)) {
        const date = dateById.get(m[1]);
        if (!date) continue;
        const n = /^(\d[\d,]*) contribution/.exec(m[2].trim());
        days.push({ date, count: n ? Number(n[1].replace(/,/g, "")) : 0 });
      }
    }
    if (!days.length) throw new Error("no contribution cells parsed");
    days.sort((a, b) => a.date.localeCompare(b.date));
    await mkdir(CACHE, { recursive: true });
    await writeFile(new URL("contributions.json", CACHE), JSON.stringify(days));
    return days;
  } catch (e) {
    console.warn(`GitHub contributions HTML unavailable (${e.message}); trying fallback API`);
    try {
      const json = await (await get(`https://github-contributions-api.jogruber.de/v4/${USER}?y=all`)).json();
      const fallbackDays = (json.contributions || [])
        .filter((d) => typeof d.date === "string" && typeof d.count === "number")
        .map((d) => ({ date: d.date, count: d.count }))
        .sort((a, b) => a.date.localeCompare(b.date));
      if (!fallbackDays.length) throw new Error("empty fallback contributions");
      await mkdir(CACHE, { recursive: true });
      await writeFile(new URL("contributions.json", CACHE), JSON.stringify(fallbackDays));
      return fallbackDays;
    } catch (fallbackErr) {
      console.warn(`Fallback contributions API unavailable (${fallbackErr.message}); using scripts/cache/contributions.json`);
      return JSON.parse(await readFile(new URL("contributions.json", CACHE), "utf8"));
    }
  }
}

function toWeeks(days, from) {
  const weeks = [];
  for (const d of days) {
    if (d.date < from) continue;
    const dt = new Date(d.date + "T00:00:00Z");
    const monday = new Date(dt);
    monday.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
    const key = monday.toISOString().slice(0, 10);
    const last = weeks[weeks.length - 1];
    if (last && last.week === key) last.count += d.count;
    else weeks.push({ week: key, count: d.count });
  }
  const today = new Date().toISOString().slice(0, 10);
  return weeks.filter((w) => w.week <= today);
}

const user = await api(`/users/${USER}`, "user.json");
const repos = await api(`/users/${USER}/repos?per_page=100&sort=pushed`, "repos.json");
const created = user.created_at.slice(0, 10);
const days = await contributions(Number(created.slice(0, 4)));
const weeks = toWeeks(days, created);
const total = days.reduce((s, d) => s + d.count, 0);
const best = days.reduce((a, d) => (d.count > a.count ? d : a), { date: "", count: 0 });

await mkdir(OUT, { recursive: true });
await writeFile(
  new URL("github.json", OUT),
  JSON.stringify(
    {
      fetchedAt: new Date().toISOString(),
      user: { login: user.login, name: user.name, bio: user.bio, location: user.location, createdAt: created, publicRepos: user.public_repos },
      contributions: { total, since: created, bestDay: best, weeks },
      repos: repos
        .filter((r) => !r.fork)
        .map((r) => ({ name: r.name, language: r.language, stars: r.stargazers_count, homepage: r.homepage || null, pushedAt: r.pushed_at.slice(0, 10) })),
    },
    null,
    2,
  ),
);
console.log(`github.json: ${total} contributions since ${created}, ${weeks.length} weeks, ${repos.length} repos`);
