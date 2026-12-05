// Keeps GitHub stats live and self-updating in the browser, caching across reloads and
// refreshing periodically while the page stays open. Falls back to the build snapshot offline.
import { updateGoo, type GooItem } from "./gooey";
import { setCountValue } from "./site";

type BestDay = { date: string; count: number };

type Snapshot = {
  total: number;
  publicRepos: number;
  bestDay: BestDay;
  since: string;
  contribsAt: number;
  reposAt: number;
};

const CACHE_TTL_MS = 10 * 60 * 1000;
const TICK_MS = 30 * 1000;

const formatSince = (isoDate: string) =>
  new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const formatBest = (isoDate: string) =>
  new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

function formatRelative(ts: number) {
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

async function fetchContributions(handle: string): Promise<{ total: number; bestDay: BestDay } | null> {
  const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(handle)}?y=all`, {
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    total?: Record<string, number>;
    contributions?: { date?: string; count?: number }[];
  };
  const days = Array.isArray(data.contributions) ? data.contributions : [];
  const sumTotal =
    data.total && typeof data.total === "object"
      ? Object.values(data.total).reduce((acc, n) => acc + (typeof n === "number" && Number.isFinite(n) ? n : 0), 0)
      : 0;
  const sumDays = days.reduce((acc, d) => acc + (typeof d.count === "number" && Number.isFinite(d.count) ? d.count : 0), 0);
  const total = sumTotal > 0 ? sumTotal : sumDays;
  if (!Number.isFinite(total) || total <= 0) return null;

  let bestDay: BestDay = { date: "", count: 0 };
  for (const d of days) {
    if (typeof d.date === "string" && typeof d.count === "number" && d.count > bestDay.count) {
      bestDay = { date: d.date, count: d.count };
    }
  }
  return bestDay.count > 0 && bestDay.date ? { total, bestDay } : null;
}

async function fetchUser(handle: string): Promise<{ publicRepos: number; since?: string } | null> {
  const res = await fetch(`https://api.github.com/users/${encodeURIComponent(handle)}`, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { public_repos?: number; created_at?: string };
  if (typeof data.public_repos !== "number" || !Number.isFinite(data.public_repos) || data.public_repos < 0) return null;
  return {
    publicRepos: data.public_repos,
    since: typeof data.created_at === "string" ? data.created_at.slice(0, 10) : undefined,
  };
}

function readCache(key: string): Partial<Snapshot> | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<Snapshot>) : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, snap: Snapshot) {
  try {
    localStorage.setItem(key, JSON.stringify(snap));
  } catch {}
}

export function initLiveGitHubStats() {
  const host = document.querySelector<HTMLElement>("[data-gh-stats]");
  if (!host) return;

  const handle = host.dataset.ghStats;
  const initialRaw = host.dataset.ghInitial;
  if (!handle || !initialRaw) return;

  const buildTime = Date.parse(host.dataset.ghFetched || "") || 0;
  const buildSnap = JSON.parse(initialRaw) as { total: number; publicRepos: number; bestDay: BestDay; since: string };
  const state: Snapshot = {
    total: buildSnap.total,
    publicRepos: buildSnap.publicRepos,
    bestDay: { ...buildSnap.bestDay },
    since: buildSnap.since,
    contribsAt: buildTime,
    reposAt: buildTime,
  };

  const cacheKey = `kb-gh-live:${handle}`;
  const cached = readCache(cacheKey);
  let liveSyncedAt = 0;

  if (cached) {
    if (typeof cached.contribsAt === "number" && cached.contribsAt > buildTime && typeof cached.total === "number" && cached.bestDay?.date) {
      state.total = cached.total;
      state.bestDay = cached.bestDay;
      state.contribsAt = cached.contribsAt;
      liveSyncedAt = Math.max(liveSyncedAt, cached.contribsAt);
    }
    if (typeof cached.reposAt === "number" && cached.reposAt > buildTime && typeof cached.publicRepos === "number") {
      state.publicRepos = cached.publicRepos;
      if (typeof cached.since === "string" && cached.since) state.since = cached.since;
      state.reposAt = cached.reposAt;
      liveSyncedAt = Math.max(liveSyncedAt, cached.reposAt);
    }
  }

  const repoEls = [...document.querySelectorAll<HTMLElement>("[data-gh-repos]")];
  const contribEls = [...document.querySelectorAll<HTMLElement>("[data-gh-contribs]")];
  const sinceEls = [...document.querySelectorAll<HTMLElement>("[data-gh-since]")];
  const statusEl = document.querySelector<HTMLElement>("[data-gh-status]");
  const gooEl = document.querySelector<HTMLElement>('[data-goo-id="stats"]');

  const renderStatus = () => {
    if (!statusEl || !liveSyncedAt) return;
    statusEl.textContent = `Live from GitHub · ${formatRelative(liveSyncedAt)}.`;
  };

  const render = () => {
    const sinceLabel = formatSince(state.since);
    const bestLabel = formatBest(state.bestDay.date);

    repoEls.forEach((el) => setCountValue(el, state.publicRepos));
    contribEls.forEach((el) => setCountValue(el, state.total));
    sinceEls.forEach((el) => (el.textContent = sinceLabel));

    if (gooEl) {
      const items: GooItem[] = [
        { value: state.total, label: `GitHub contributions since ${sinceLabel}` },
        { value: state.publicRepos, label: "public repositories" },
        { value: state.bestDay.count, label: `contributions on my busiest day (${bestLabel})` },
      ];
      updateGoo(gooEl, items);
    }
    renderStatus();
  };

  if (liveSyncedAt > 0) render();

  let lastAttemptAt = liveSyncedAt;
  let inFlight = false;

  async function refresh(force = false) {
    if (inFlight) return;
    const now = Date.now();
    if (!force && now - lastAttemptAt < CACHE_TTL_MS) return;

    inFlight = true;
    lastAttemptAt = now;
    try {
      const [contribsRes, userRes] = await Promise.allSettled([fetchContributions(handle!), fetchUser(handle!)]);
      const fetchedAt = Date.now();
      let updated = false;

      if (contribsRes.status === "fulfilled" && contribsRes.value) {
        state.total = contribsRes.value.total;
        state.bestDay = contribsRes.value.bestDay;
        state.contribsAt = fetchedAt;
        liveSyncedAt = fetchedAt;
        updated = true;
      }
      if (userRes.status === "fulfilled" && userRes.value) {
        state.publicRepos = userRes.value.publicRepos;
        if (userRes.value.since) state.since = userRes.value.since;
        state.reposAt = fetchedAt;
        liveSyncedAt = fetchedAt;
        updated = true;
      }

      if (updated) {
        writeCache(cacheKey, state);
        render();
      }
    } finally {
      inFlight = false;
    }
  }

  // Initial sync if cache is missing or stale.
  void refresh(liveSyncedAt === 0);

  // Keep stats self-updating over time while the tab is open or when the visitor returns.
  setInterval(() => {
    renderStatus();
    if (document.visibilityState === "visible" && Date.now() - Math.max(liveSyncedAt, lastAttemptAt) >= CACHE_TTL_MS) {
      void refresh();
    }
  }, TICK_MS);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      renderStatus();
      if (Date.now() - Math.max(liveSyncedAt, lastAttemptAt) >= CACHE_TTL_MS) {
        void refresh();
      }
    }
  });
}
