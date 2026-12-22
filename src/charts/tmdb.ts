// Films and TV from TMDB (beta: non-commercial use, with TMDB attribution on the site).
// "This product uses the TMDB API but is not endorsed or certified by TMDB."
import { slugify } from "../people/core";

type Fetch = typeof fetch;
const API = "https://api.themoviedb.org/3";
export const TMDB_IMG = "https://image.tmdb.org/t/p/w342";

export type TmdbTitle = {
  key: string; kind: "films" | "tv"; tmdbId: number; wikidata: string | null; name: string; slug: string;
  year: number | null; date: string | null; subtitle: string; overview: string; poster: string | null; popularity: number;
};

function auth(): { headers: Record<string, string>; query: string } {
  const token = process.env.TMDB_READ_TOKEN?.trim() || process.env.TMDB_TOKEN?.trim();
  const key = process.env.TMDB_API_KEY?.trim();
  if (token) return { headers: { Authorization: `Bearer ${token}` }, query: "" };
  if (key && key.length > 40) return { headers: { Authorization: `Bearer ${key}` }, query: "" }; // a v4 token saved under the key name
  if (key) return { headers: {}, query: `api_key=${encodeURIComponent(key)}` };
  throw new Error("No TMDB key (TMDB_API_KEY or TMDB_READ_TOKEN)");
}
export const hasTmdbKey = () => !!(process.env.TMDB_READ_TOKEN || process.env.TMDB_TOKEN || process.env.TMDB_API_KEY);

async function get<T>(path: string, params: Record<string, string | number>, f: Fetch): Promise<T> {
  const a = auth();
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  const url = `${API}${path}?${[qs, a.query].filter(Boolean).join("&")}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await f(url, { headers: { ...a.headers, Accept: "application/json" } });
    if (res.ok) return (await res.json()) as T;
    if (res.status === 401) throw new Error("TMDB rejected the key (401)");
    if (res.status === 404) throw new Error(`TMDB 404 ${path}`);
    await new Promise((r) => setTimeout(r, (Number(res.headers.get("retry-after")) || 1 + attempt * 2) * 1000));
  }
  throw new Error(`TMDB failed ${path}`);
}

type ListPage = { results: { id: number; adult?: boolean; original_language?: string }[] };

/** The candidate pool: what is trending, popular and in cinemas or on air in the US right now. */
export async function candidateIds(kind: "films" | "tv", f: Fetch = fetch): Promise<number[]> {
  const t = kind === "films" ? "movie" : "tv";
  const lists: [string, number, Record<string, string>][] = kind === "films"
    ? [[`/trending/movie/week`, 5, {}], [`/movie/popular`, 5, { region: "US" }], [`/movie/now_playing`, 3, { region: "US" }], [`/movie/upcoming`, 2, { region: "US" }]]
    : [[`/trending/tv/week`, 5, {}], [`/tv/popular`, 5, {}], [`/tv/on_the_air`, 3, {}]];
  const ids = new Set<number>();
  for (const [path, pages, extra] of lists) {
    for (let page = 1; page <= pages; page++) {
      try {
        const r = await get<ListPage>(path, { language: "en-US", page, ...extra }, f);
        for (const x of r.results ?? []) if (!x.adult) ids.add(x.id);
      } catch (e) {
        if ((e as Error).message.includes("401")) throw e;
        console.warn(`${t} list ${path} p${page} skipped`);
      }
    }
  }
  return [...ids];
}

type Details = {
  id: number; title?: string; name?: string; release_date?: string; first_air_date?: string; overview?: string;
  poster_path?: string | null; popularity?: number; adult?: boolean;
  created_by?: { name: string }[]; networks?: { name: string }[];
  external_ids?: { wikidata_id?: string | null };
  credits?: { crew?: { job: string; name: string }[]; cast?: { name: string; order: number }[] };
};

export function toTitle(kind: "films" | "tv", d: Details): TmdbTitle | null {
  const name = (kind === "films" ? d.title : d.name)?.trim();
  if (!name || d.adult) return null;
  const date = (kind === "films" ? d.release_date : d.first_air_date) || null;
  const year = date ? Number(date.slice(0, 4)) || null : null;
  const wd = d.external_ids?.wikidata_id && /^Q\d+$/.test(d.external_ids.wikidata_id) ? d.external_ids.wikidata_id : null;
  const parts: string[] = [];
  if (year) parts.push(String(year));
  if (kind === "films") {
    const dirs = (d.credits?.crew ?? []).filter((c) => c.job === "Director").map((c) => c.name);
    if (dirs.length) parts.push(`Directed by ${dirs.slice(0, 2).join(" and ")}`);
  } else {
    const by = (d.created_by ?? []).map((c) => c.name);
    if (by.length) parts.push(`Created by ${by.slice(0, 2).join(" and ")}`);
    else if (d.networks?.[0]) parts.push(d.networks[0].name);
  }
  const stars = (d.credits?.cast ?? []).sort((a, b) => a.order - b.order).slice(0, 3).map((c) => c.name);
  if (stars.length) parts.push(`With ${stars.join(", ")}`);
  const key = wd ?? `tmdb-${kind === "films" ? "m" : "t"}${d.id}`;
  return {
    key, kind, tmdbId: d.id, wikidata: wd, name, slug: slugify(year ? `${name} ${year}` : name) || key.toLowerCase(),
    year, date, subtitle: parts.join(" · "), overview: (d.overview ?? "").slice(0, 1200),
    poster: d.poster_path ? `${TMDB_IMG}${d.poster_path}` : null, popularity: d.popularity ?? 0,
  };
}

export async function fetchTitles(kind: "films" | "tv", f: Fetch = fetch, concurrency = 4): Promise<TmdbTitle[]> {
  const ids = await candidateIds(kind, f);
  const t = kind === "films" ? "movie" : "tv";
  const out: TmdbTitle[] = []; let i = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (i < ids.length) {
      const id = ids[i++];
      try {
        const d = await get<Details>(`/${t}/${id}`, { language: "en-US", append_to_response: "external_ids,credits" }, f);
        const x = toTitle(kind, d); if (x) out.push(x);
      } catch (e) { if ((e as Error).message.includes("401")) throw e; }
    }
  }));
  return out;
}
