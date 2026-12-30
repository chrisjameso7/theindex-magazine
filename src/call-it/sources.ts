/**
 * Public data sources for Call It. Each function takes a fetch so tests can
 * pass a fake one. All of them return null for a value they could not get,
 * so one broken artist never stops the run.
 */

type Fetch = typeof fetch;

export type TrackedArtist = {
  id: number;
  youtubeChannelId?: string | null;
  wikipediaTitle?: string | null;
  lastfmName?: string | null;
};

export type Reading = {
  ytViews: number | null;
  ytSubs: number | null;
  wikiViews7d: number | null;
  lastfmListeners: number | null;
};

const USER_AGENT = "CallIt/1.0 (https://lumiereindex.com; contact@lumiereindex.com)";

const num = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

type YtStats = { views: number | null; subs: number | null };
type YtItem = { id: string; statistics?: { viewCount?: string; subscriberCount?: string; hiddenSubscriberCount?: boolean } };

const ytStats = (item: YtItem): YtStats => {
  const s = item.statistics ?? {};
  return { views: num(s.viewCount), subs: s.hiddenSubscriberCount ? null : num(s.subscriberCount) };
};

/** A channel reference is either an ID (UC + 22 characters) or an @handle. */
export const isChannelId = (ref: string) => /^UC[\w-]{22}$/.test(ref);
export const isHandle = (ref: string) => /^@[\w.-]{3,30}$/.test(ref);

/**
 * YouTube: total views and subscribers, keyed by the reference given.
 * IDs go 50 to a request; each @handle takes one request of its own.
 */
export async function youtubeStats(refs: string[], key: string, f: Fetch = fetch) {
  const out = new Map<string, YtStats>();
  const unique = [...new Set(refs.map((r) => r.trim()))];
  const ids = unique.filter(isChannelId);
  const handles = unique.filter(isHandle);
  const call = async (params: Record<string, string>) => {
    const url = new URL("https://www.googleapis.com/youtube/v3/channels");
    url.searchParams.set("part", "statistics");
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set("key", key);
    try {
      const res = await f(url, { headers: { "User-Agent": USER_AGENT } });
      if (!res.ok) return [];
      return ((await res.json()) as { items?: YtItem[] }).items ?? [];
    } catch {
      return []; // leave it empty; the next run tries again
    }
  };
  for (let i = 0; i < ids.length; i += 50) {
    for (const item of await call({ id: ids.slice(i, i + 50).join(",") })) out.set(item.id, ytStats(item));
  }
  await pool(handles, 4, async (handle) => {
    const [item] = await call({ forHandle: handle });
    if (item) out.set(handle, ytStats(item));
  });
  return out;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");

/** Wikipedia: human page views over the 7 full days before `today` (UTC). */
export async function wikipediaViews7d(title: string, today: Date, f: Fetch = fetch) {
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 1));
  const start = new Date(end.getTime() - 6 * 86_400_000);
  const article = encodeURIComponent(title.trim().replace(/ /g, "_"));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${article}/daily/${ymd(start)}/${ymd(end)}`;
  try {
    const res = await f(url, { headers: { "User-Agent": USER_AGENT } });
    if (res.status === 404) return 0; // no views recorded in the window
    if (!res.ok) return null;
    const body = (await res.json()) as { items?: { views?: number }[] };
    return (body.items ?? []).reduce((sum, item) => sum + (num(item.views) ?? 0), 0);
  } catch {
    return null;
  }
}

/** Last.fm: lifetime listeners for an artist name, exactly as written. */
export async function lastfmListeners(name: string, key: string, f: Fetch = fetch) {
  const url = new URL("https://ws.audioscrobbler.com/2.0/");
  url.searchParams.set("method", "artist.getinfo");
  url.searchParams.set("artist", name);
  url.searchParams.set("autocorrect", "0");
  url.searchParams.set("api_key", key);
  url.searchParams.set("format", "json");
  try {
    const res = await f(url, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) return null;
    const body = (await res.json()) as { artist?: { stats?: { listeners?: string } }; error?: number };
    if (body.error) return null;
    return num(body.artist?.stats?.listeners);
  } catch {
    return null;
  }
}

/** Run `task` over `items` with at most `limit` in flight. */
export async function pool<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await task(items[i]);
      }
    }),
  );
  return results;
}

export async function readAll(
  artists: TrackedArtist[],
  keys: { youtube?: string; lastfm?: string },
  today = new Date(),
  f: Fetch = fetch,
): Promise<Map<number, Reading>> {
  const yt = keys.youtube
    ? await youtubeStats(artists.map((a) => a.youtubeChannelId ?? "").filter(Boolean), keys.youtube, f)
    : new Map();
  const readings = await pool(artists, 4, async (a) => {
    const [wiki, lastfm] = await Promise.all([
      a.wikipediaTitle ? wikipediaViews7d(a.wikipediaTitle, today, f) : Promise.resolve(null),
      a.lastfmName && keys.lastfm ? lastfmListeners(a.lastfmName, keys.lastfm, f) : Promise.resolve(null),
    ]);
    const y = a.youtubeChannelId ? yt.get(a.youtubeChannelId) : undefined;
    return {
      ytViews: y?.views ?? null,
      ytSubs: y?.subs ?? null,
      wikiViews7d: wiki,
      lastfmListeners: lastfm,
    } satisfies Reading;
  });
  return new Map(artists.map((a, i) => [a.id, readings[i]]));
}

const MUSIC = /\b(singer|rapper|musician|songwriter|band|group|duo|producer|dj|vocalist|recording artist|girl group|boy group)\b/i;

/**
 * Find an artist's English Wikipedia article. Tries the bare name, then the
 * usual disambiguated forms, and accepts only an article (not a
 * disambiguation page) whose short description says it is about a musician.
 */
export async function findWikipediaTitle(name: string, f: Fetch = fetch) {
  const base = name.trim();
  const tries = [base, `${base} (singer)`, `${base} (rapper)`, `${base} (musician)`, `${base} (band)`, `${base} (group)`];
  for (const title of tries) {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}?redirect=true`;
    try {
      const res = await f(url, { headers: { "User-Agent": USER_AGENT } });
      if (!res.ok) continue;
      const page = (await res.json()) as { type?: string; title?: string; description?: string };
      if (page.type === "standard" && MUSIC.test(page.description ?? "")) return (page.title ?? title).replace(/ /g, "_");
    } catch {
      // try the next form
    }
  }
  return null;
}
