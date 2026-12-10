// Film data for The Grid, from Wikidata (CC0, free for commercial use).
// Popularity = number of Wikipedia language editions with an article on the film.
import type { Credit, Film } from "./core";

export const WDQS = "https://query.wikidata.org/sparql";
export const UA = "TheIndexGrid/1.0 (https://lumiereindex.com/grid; contact@lumiereindex.com)";
type Fetch = typeof fetch;
type Row = Record<string, { value: string }>;

const FILM_TYPES = ["Q11424", "Q24869", "Q202866", "Q29168811"]; // film, feature film, animated film, animated feature film

export function filmsQuery(minLinks: number) {
  return `SELECT ?film ?title ?date ?links WHERE {
  VALUES ?type { ${FILM_TYPES.map((t) => "wd:" + t).join(" ")} }
  ?film wdt:P31 ?type; wikibase:sitelinks ?links.
  FILTER(?links >= ${minLinks})
  ?film wdt:P577 ?date. FILTER(YEAR(?date) >= 1950)
  ?film rdfs:label ?title. FILTER(LANG(?title) = "en")
  [] schema:about ?film; schema:isPartOf <https://en.wikipedia.org/>.
}`;
}

export function creditsQuery(ids: string[]) {
  return `SELECT ?film ?role ?person ?name WHERE {
  VALUES ?film { ${ids.map((i) => "wd:" + i).join(" ")} }
  { ?film wdt:P161 ?person. BIND("cast" AS ?role) } UNION { ?film wdt:P57 ?person. BIND("director" AS ?role) }
  ?person rdfs:label ?name. FILTER(LANG(?name) = "en")
}`;
}

const qid = (uri: string) => uri.slice(uri.lastIndexOf("/") + 1);

export async function sparql(query: string, f: Fetch = fetch, attempts = 4, baseWait = 5): Promise<Row[]> {
  let last = "";
  for (let i = 0; i < attempts; i++) {
    const res = await f(WDQS, {
      method: "POST",
      headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ query }).toString(),
    });
    if (res.ok) return ((await res.json()) as { results: { bindings: Row[] } }).results.bindings;
    last = `${res.status} ${(await res.text()).slice(0, 200)}`;
    const wait = Number(res.headers.get("retry-after")) || baseWait * 2 ** i;
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
  throw new Error("Wikidata query failed: " + last);
}

/** Films with an English Wikipedia article and at least `minLinks` language editions. */
export async function fetchFilms(minLinks = 30, f: Fetch = fetch): Promise<Film[]> {
  const rows = await sparql(filmsQuery(minLinks), f);
  const byId = new Map<string, Film>();
  for (const r of rows) {
    const id = qid(r.film.value);
    const year = Number(r.date.value.slice(0, 4));
    if (!year) continue;
    const prev = byId.get(id);
    if (!prev) byId.set(id, { id, title: r.title.value, year, pop: Number(r.links.value) });
    else if (year < prev.year) prev.year = year; // earliest release wins
  }
  return [...byId.values()];
}

/**
 * Cast and directors, in small batches. A batch that keeps failing is split in
 * half and retried; a single film that still fails is skipped, not fatal.
 */
export async function fetchCredits(filmIds: string[], f: Fetch = fetch, batch = 60, pause = 1000, baseWait = 5): Promise<Credit[] & { skipped?: string[] }> {
  const out: Credit[] & { skipped?: string[] } = [];
  out.skipped = [];
  const run = async (ids: string[]): Promise<void> => {
    let rows: Row[];
    try {
      rows = await sparql(creditsQuery(ids), f, 3, baseWait);
    } catch (e) {
      if (ids.length > 1) {
        const mid = Math.ceil(ids.length / 2);
        await run(ids.slice(0, mid));
        await run(ids.slice(mid));
      } else {
        out.skipped!.push(ids[0]);
        console.warn(`Skipped credits for ${ids[0]}: ${(e as Error).message.slice(0, 80)}`);
      }
      return;
    }
    for (const r of rows) out.push({ film: qid(r.film.value), person: qid(r.person.value), name: r.name.value, role: r.role.value === "director" ? "director" : "cast" });
    if (pause) await new Promise((r) => setTimeout(r, pause));
  };
  for (let i = 0; i < filmIds.length; i += batch) await run(filmIds.slice(i, i + batch));
  return out;
}
