// Data for The Index: who is tracked (Wikidata, CC0) and how much attention they get
// (Wikipedia page views from the Wikimedia API, CC0).
import { sparql, UA } from "../grid/wikidata";
import { slugify, type Kind } from "./core";

type Fetch = typeof fetch;
export type Person = { qid: string; kind: Kind; name: string; slug: string; title: string; links: number };

const ACTOR = ["Q33999", "Q10800557", "Q10798782"]; // actor, film actor, television actor
const MUSIC = ["Q177220", "Q2252262", "Q639669", "Q488205"]; // singer, rapper, musician, singer-songwriter
const GROUPS = ["Q215380", "Q641066", "Q216337", "Q5741069"]; // musical group, girl group, boy band, rock band

function peopleQuery(occupations: string[], minLinks: number, limit: number) {
  return `SELECT ?p ?name ?links ?title WHERE {
  VALUES ?occ { ${occupations.map((o) => "wd:" + o).join(" ")} }
  ?p wdt:P106 ?occ; wdt:P31 wd:Q5; wikibase:sitelinks ?links.
  FILTER(?links >= ${minLinks})
  FILTER NOT EXISTS { ?p wdt:P570 [] }
  ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
  ?p rdfs:label ?name. FILTER(LANG(?name) = "en")
} ORDER BY DESC(?links) LIMIT ${limit}`;
}
function groupsQuery(minLinks: number, limit: number) {
  return `SELECT ?p ?name ?links ?title WHERE {
  VALUES ?type { ${GROUPS.map((o) => "wd:" + o).join(" ")} }
  ?p wdt:P31 ?type; wikibase:sitelinks ?links.
  FILTER(?links >= ${minLinks})
  FILTER NOT EXISTS { ?p wdt:P576 [] }
  ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
  ?p rdfs:label ?name. FILTER(LANG(?name) = "en")
} ORDER BY DESC(?links) LIMIT ${limit}`;
}

const qid = (uri: string) => uri.slice(uri.lastIndexOf("/") + 1);

function toPeople(rows: Record<string, { value: string }>[], kind: Kind): Person[] {
  const seen = new Map<string, Person>();
  for (const r of rows) {
    const id = qid(r.p.value);
    if (seen.has(id)) continue;
    seen.set(id, { qid: id, kind, name: r.name.value, slug: slugify(r.name.value), title: r.title.value, links: Number(r.links.value) });
  }
  return [...seen.values()];
}

/** The candidate pool: well-known living actors, and musicians plus active groups. Page views decide the chart. */
export async function fetchPeople(f: Fetch = fetch, limit = 600, minLinks = 35): Promise<Person[]> {
  const actors = toPeople(await sparql(peopleQuery(ACTOR, minLinks, limit), f), "actors");
  const solo = toPeople(await sparql(peopleQuery(MUSIC, minLinks, limit), f), "music");
  const groups = toPeople(await sparql(groupsQuery(minLinks, Math.round(limit / 3)), f), "music");
  const all = [...actors, ...solo, ...groups];
  // Same name twice in one chart: keep the better-known one, and make slugs unique.
  const out: Person[] = []; const used = new Set<string>();
  for (const p of all.sort((a, b) => b.links - a.links)) {
    if (out.some((o) => o.kind === p.kind && o.qid === p.qid)) continue;
    let slug = p.slug || p.qid.toLowerCase(); if (used.has(p.kind + slug)) slug = `${slug}-${p.qid.toLowerCase()}`;
    used.add(p.kind + slug); out.push({ ...p, slug });
  }
  return out;
}

const ymd = (day: string) => day.replace(/-/g, "");

/** Daily English Wikipedia views (people, not bots) for one article. Returns [] if the article has no data. */
export async function dailyViews(title: string, from: string, to: string, f: Fetch = fetch): Promise<{ day: string; views: number }[]> {
  const t = encodeURIComponent(title.replace(/ /g, "_"));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${t}/daily/${ymd(from)}00/${ymd(to)}00`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await f(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
    if (res.status === 404) return [];
    if (res.ok) {
      const j = (await res.json()) as { items?: { timestamp: string; views: number }[] };
      return (j.items ?? []).map((i) => ({ day: `${i.timestamp.slice(0, 4)}-${i.timestamp.slice(4, 6)}-${i.timestamp.slice(6, 8)}`, views: i.views }));
    }
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  throw new Error(`Page views failed for ${title}`);
}

/** Run tasks with a small, polite concurrency limit. */
export async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}
