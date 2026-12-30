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
  return `SELECT ?p ?name ?links ?title ?desc WHERE {
  VALUES ?occ { ${occupations.map((o) => "wd:" + o).join(" ")} }
  ?p wdt:P106 ?occ; wdt:P31 wd:Q5; wikibase:sitelinks ?links.
  FILTER(?links >= ${minLinks})
  FILTER NOT EXISTS { ?p wdt:P570 [] }
  FILTER NOT EXISTS { ?p wdt:P106 wd:Q82955 }
  OPTIONAL { ?p schema:description ?desc. FILTER(LANG(?desc) = "en") }
  ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
  ?p rdfs:label ?name. FILTER(LANG(?name) = "en")
} ORDER BY DESC(?links) LIMIT ${limit}`;
}
function groupsQuery(minLinks: number, limit: number) {
  return `SELECT ?p ?name ?links ?title ?desc WHERE {
  VALUES ?type { ${GROUPS.map((o) => "wd:" + o).join(" ")} }
  ?p wdt:P31 ?type; wikibase:sitelinks ?links.
  FILTER(?links >= ${minLinks})
  FILTER NOT EXISTS { ?p wdt:P576 [] }
  OPTIONAL { ?p schema:description ?desc. FILTER(LANG(?desc) = "en") }
  ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
  ?p rdfs:label ?name. FILTER(LANG(?name) = "en")
} ORDER BY DESC(?links) LIMIT ${limit}`;
}

const qid = (uri: string) => uri.slice(uri.lastIndexOf("/") + 1);

const ACTING = /\b(actor|actress|comedian|filmmaker)\b/i;
const MUSICAL = /\b(singer|rapper|musician|songwriter|singer-songwriter|band|group|duo|dj|guitarist|drummer|pianist|vocalist|record producer|music producer|boy band|girl group)\b/i;
const NOT_ENTERTAINER = /\b(politician|president|governor|senator|mayor|businessman|businesswoman|athlete|footballer|wrestler|basketball|tennis|boxer|model|influencer|youtuber)\b/i;

/**
 * One chart per person, from their short description: whichever of acting or music
 * is named first wins ("American actor and singer" is an actor). People described
 * mainly as something else (a politician, an athlete) are left out.
 */
export function primaryKind(desc: string | undefined, group = false): Kind | null {
  if (group) return "music";
  if (!desc) return null;
  const a = desc.search(ACTING), m = desc.search(MUSICAL), x = desc.search(NOT_ENTERTAINER);
  const first = [a, m].filter((i) => i >= 0);
  if (!first.length) return null;
  const best = Math.min(...first);
  if (x >= 0 && x < best) return null;
  return a >= 0 && (m < 0 || a < m) ? "actors" : "music";
}

function toPeople(rows: Record<string, { value: string }>[], group = false): Person[] {
  const seen = new Map<string, Person>();
  for (const r of rows) {
    const id = qid(r.p.value);
    if (seen.has(id)) continue;
    const kind = primaryKind(r.desc?.value, group);
    if (!kind) continue;
    seen.set(id, { qid: id, kind, name: r.name.value, slug: slugify(r.name.value), title: r.title.value, links: Number(r.links.value) });
  }
  return [...seen.values()];
}

/** The candidate pool: well-known living actors, and musicians plus active groups. Page views decide the chart. */
export async function fetchPeople(f: Fetch = fetch, limit = 600, minLinks = 35): Promise<Person[]> {
  const actors = toPeople(await sparql(peopleQuery(ACTOR, minLinks, limit), f));
  const solo = toPeople(await sparql(peopleQuery(MUSIC, minLinks, limit), f));
  const groups = toPeople(await sparql(groupsQuery(minLinks, Math.round(limit / 3)), f), true);
  // Plus anyone in Wikipedia's most-read lists lately, so new stars are never missed.
  let trending: Person[] = [];
  try { trending = await trendingPeople(f); } catch (e) { console.warn("Most-read lists skipped:", (e as Error).message.slice(0, 80)); }
  const all = [...actors, ...solo, ...groups, ...trending];
  // Each person once, in one chart; slugs unique within a chart.
  const out: Person[] = []; const used = new Set<string>(); const ids = new Set<string>();
  for (const p of all.sort((a, b) => b.links - a.links)) {
    if (ids.has(p.qid)) continue;
    ids.add(p.qid);
    let slug = p.slug || p.qid.toLowerCase(); if (used.has(p.kind + slug)) slug = `${slug}-${p.qid.toLowerCase()}`;
    used.add(p.kind + slug); out.push({ ...p, slug });
  }
  return out;
}

const ymd = (day: string) => day.replace(/-/g, "");

const OCC_ALL = [...ACTOR, ...MUSIC];
function resolveQuery(titles: string[]) {
  const lit = titles.map((t) => JSON.stringify(t) + "@en").join(" ");
  return `SELECT ?p ?name ?links ?title ?desc ?group WHERE {
  VALUES ?title { ${lit} }
  ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
  ?p wikibase:sitelinks ?links.
  {
    ?p wdt:P31 wd:Q5.
    FILTER EXISTS { VALUES ?occ { ${OCC_ALL.map((o) => "wd:" + o).join(" ")} } ?p wdt:P106 ?occ }
    FILTER NOT EXISTS { ?p wdt:P570 [] }
    FILTER NOT EXISTS { ?p wdt:P106 wd:Q82955 }
    BIND("person" AS ?group)
  } UNION {
    VALUES ?type { ${GROUPS.map((o) => "wd:" + o).join(" ")} }
    ?p wdt:P31 ?type.
    FILTER NOT EXISTS { ?p wdt:P576 [] }
    BIND("group" AS ?group)
  }
  ?p rdfs:label ?name. FILTER(LANG(?name) = "en")
  OPTIONAL { ?p schema:description ?desc. FILTER(LANG(?desc) = "en") }
}`;
}

/** Titles in Wikipedia's top-1,000 most-read lists: the last two full months and the last 7 days. */
export async function mostReadTitles(f: Fetch = fetch, today = new Date()): Promise<string[]> {
  const urls: string[] = [];
  const base = "https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access";
  for (const back of [1, 2]) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - back, 1));
    urls.push(`${base}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/all-days`);
  }
  for (let k = 1; k <= 7; k++) {
    const d = new Date(today.getTime() - k * 86400000);
    urls.push(`${base}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}`);
  }
  const titles = new Set<string>();
  for (const u of urls) {
    const res = await f(u, { headers: { "User-Agent": UA, Accept: "application/json" } });
    if (!res.ok) continue;
    const j = (await res.json()) as { items?: { articles?: { article: string }[] }[] };
    for (const a of j.items?.[0]?.articles ?? []) {
      if (a.article === "Main_Page" || a.article.includes(":")) continue;
      titles.add(a.article.replace(/_/g, " "));
    }
  }
  return [...titles];
}

/** Living actors and musicians (and active bands) among the most-read articles. */
export async function trendingPeople(f: Fetch = fetch): Promise<Person[]> {
  const titles = await mostReadTitles(f);
  const out: Person[] = [];
  for (let i = 0; i < titles.length; i += 150) {
    const rows = await sparql(resolveQuery(titles.slice(i, i + 150)), f, 3, 2);
    for (const r of rows) {
      const kind = primaryKind(r.desc?.value, r.group?.value === "group");
      if (!kind) continue;
      out.push({ qid: qid(r.p.value), kind, name: r.name.value, slug: slugify(r.name.value), title: r.title.value, links: Number(r.links.value) });
    }
  }
  return out;
}

/** Daily English Wikipedia views (people, not bots) for one article. Returns [] if the article has no data. */
export async function dailyViews(title: string, from: string, to: string, f: Fetch = fetch): Promise<{ day: string; views: number }[]> {
  const t = encodeURIComponent(title.replace(/ /g, "_"));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${t}/daily/${ymd(from)}00/${ymd(to)}00`;
  let last = 0;
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await f(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
    if (res.status === 404) return [];
    if (res.ok) {
      const j = (await res.json()) as { items?: { timestamp: string; views: number }[] };
      return (j.items ?? []).map((i) => ({ day: `${i.timestamp.slice(0, 4)}-${i.timestamp.slice(4, 6)}-${i.timestamp.slice(6, 8)}`, views: i.views }));
    }
    last = res.status;
    const wait = Number(res.headers.get("retry-after")) * 1000 || (res.status === 429 ? 4000 : 1500) * (attempt + 1);
    await new Promise((r) => setTimeout(r, wait));
  }
  throw new Error(`Page views failed for ${title} (${last})`);
}

/** Run tasks with a small, polite concurrency limit. */
export async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}


export type Photo = { qid: string; url: string; credit: string; page: string };
const COMMONS = "https://commons.wikimedia.org/w/api.php";
const strip = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, " ").trim();

/**
 * A freely licensed photo for each person, from Wikimedia Commons (Wikidata's main image),
 * with the credit line its licence asks for. People without one are simply skipped.
 */
export async function fetchPhotos(qids: string[], f: Fetch = fetch, width = 360): Promise<Photo[]> {
  const files = new Map<string, string>(); // file name -> qid
  for (let i = 0; i < qids.length; i += 200) {
    const rows = await sparql(`SELECT ?p ?img WHERE { VALUES ?p { ${qids.slice(i, i + 200).map((q) => "wd:" + q).join(" ")} } ?p wdt:P18 ?img. }`, f, 3, 2);
    for (const r of rows) {
      const name = decodeURIComponent(r.img.value.slice(r.img.value.lastIndexOf("/") + 1)).replace(/_/g, " ");
      const id = qid(r.p.value);
      if (![...files.values()].includes(id)) files.set(name, id);
    }
  }
  const out: Photo[] = [];
  const names = [...files.keys()];
  for (let i = 0; i < names.length; i += 50) {
    const chunk = names.slice(i, i + 50);
    const url = `${COMMONS}?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=${width}&titles=${encodeURIComponent(chunk.map((n) => "File:" + n).join("|"))}`;
    const res = await f(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
    if (!res.ok) continue;
    const j = (await res.json()) as { query?: { normalized?: { from: string; to: string }[]; pages?: Record<string, { title: string; imageinfo?: { thumburl?: string; descriptionurl?: string; extmetadata?: Record<string, { value: string }> }[] }> } };
    const back = new Map((j.query?.normalized ?? []).map((n) => [n.to, n.from]));
    for (const pg of Object.values(j.query?.pages ?? {})) {
      const info = pg.imageinfo?.[0];
      if (!info?.thumburl) continue;
      const md = info.extmetadata ?? {};
      const licence = md.LicenseShortName?.value ?? "";
      // Only free licences: CC0, public domain, CC BY, CC BY-SA. Anything else is skipped.
      if (!/^(cc0|public domain|pd|cc by(-sa)?( \d\.\d)?)/i.test(licence)) continue;
      const artist = strip(md.Artist?.value ?? "") || "Unknown photographer";
      const fileName = (back.get(pg.title) ?? pg.title).replace(/^File:/, "");
      const id = files.get(fileName) ?? files.get(pg.title.replace(/^File:/, ""));
      if (!id) continue;
      out.push({ qid: id, url: info.thumburl, credit: `${artist.slice(0, 80)} / ${licence}`, page: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(pg.title)}` });
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return out;
}

// ---------- Games (Wikidata + Wikipedia readers) ----------
export type Game = { qid: string; name: string; slug: string; title: string; links: number; year: number | null; subtitle: string; trailer: string | null };

function gamesQuery(sinceYear: number, minLinks: number, limit: number, titles?: string[]) {
  const filter = titles
    ? `VALUES ?title { ${titles.map((t) => JSON.stringify(t) + "@en").join(" ")} }`
    : `?p wdt:P577 ?d. FILTER(YEAR(?d) >= ${sinceYear}) FILTER(?links >= ${minLinks})`;
  return `SELECT ?p ?name ?links ?title (MIN(?date) AS ?first) (SAMPLE(?devName) AS ?dev) (SAMPLE(?yt) AS ?video) WHERE {
  ${filter}
  ?p wdt:P31 wd:Q7889; wikibase:sitelinks ?links.
  ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
  ?p rdfs:label ?name. FILTER(LANG(?name) = "en")
  OPTIONAL { ?p wdt:P577 ?date. }
  OPTIONAL { ?p wdt:P178 ?devItem. ?devItem rdfs:label ?devName. FILTER(LANG(?devName) = "en") }
  OPTIONAL { ?p wdt:P1651 ?yt. }
} GROUP BY ?p ?name ?links ?title ${titles ? "" : `ORDER BY DESC(?links) LIMIT ${limit}`}`;
}

function toGames(rows: Record<string, { value: string }>[]): Game[] {
  const out = new Map<string, Game>();
  for (const r of rows) {
    const id = qid(r.p.value);
    if (out.has(id)) continue;
    const year = r.first?.value ? Number(r.first.value.slice(0, 4)) || null : null;
    out.set(id, {
      qid: id, name: r.name.value, slug: slugify(r.name.value) || id.toLowerCase(), title: r.title.value, links: Number(r.links.value), year,
      subtitle: [year ? String(year) : null, r.dev?.value ? `By ${r.dev.value}` : null].filter(Boolean).join(" · "),
      trailer: r.video?.value && /^[A-Za-z0-9_-]{6,20}$/.test(r.video.value) ? r.video.value : null,
    });
  }
  return [...out.values()];
}

/** Recent, well-known video games, plus any game in Wikipedia's most-read lists lately. */
export async function fetchGames(f: Fetch = fetch, now = new Date()): Promise<Game[]> {
  const recent = toGames(await sparql(gamesQuery(now.getUTCFullYear() - 3, 8, 600), f, 3, 2));
  let trending: Game[] = [];
  try {
    const titles = await mostReadTitles(f, now);
    for (let i = 0; i < titles.length; i += 150) trending.push(...toGames(await sparql(gamesQuery(0, 0, 0, titles.slice(i, i + 150)), f, 3, 2)));
  } catch (e) { console.warn("Game most-read lists skipped:", (e as Error).message.slice(0, 80)); trending = []; }
  const all = new Map<string, Game>();
  for (const g of [...recent, ...trending]) if (!all.has(g.qid)) all.set(g.qid, g);
  const used = new Set<string>();
  return [...all.values()].sort((a, b) => b.links - a.links).map((g) => {
    let slug = g.slug; if (used.has(slug)) slug = `${slug}-${g.qid.toLowerCase()}`; used.add(slug);
    return { ...g, slug };
  });
}

// ---------- Films and TV without TMDB (Wikidata + Wikipedia readers) ----------
export type Screen = { qid: string; name: string; slug: string; title: string; links: number; year: number | null; subtitle: string | null };
const SCREEN = {
  // film, feature film, animated film, animated feature film; released (P577), director (P57)
  films: { types: ["Q11424", "Q24869", "Q202866", "Q29168811"], date: "P577", by: "P57", verb: "Directed" },
  // TV series, miniseries, animated series, anime series, TV programme; first aired (P580), creator (P170)
  tv: { types: ["Q5398426", "Q1259759", "Q581714", "Q63952888", "Q15416"], date: "P580", by: "P170", verb: "Created" },
} as const;

function screenQuery(kind: "films" | "tv", pick: { since: string } | { titles: string[] }) {
  const k = SCREEN[kind];
  const recent = "since" in pick;
  return `SELECT ?p ?name ?links ?title (MIN(?date) AS ?first) (SAMPLE(?byName) AS ?by) WHERE {
  ${recent
    ? `?p wdt:${k.date} ?d. FILTER(?d >= "${pick.since}T00:00:00Z"^^<http://www.w3.org/2001/XMLSchema#dateTime>)`
    : `VALUES ?title { ${pick.titles.map((t) => JSON.stringify(t) + "@en").join(" ")} }`}
  VALUES ?type { ${k.types.map((t) => "wd:" + t).join(" ")} }
  ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
  ?p wdt:P31 ?type; wikibase:sitelinks ?links.
  ${recent ? "FILTER(?links >= 8)" : ""}
  ?p rdfs:label ?name. FILTER(LANG(?name) = "en")
  OPTIONAL { ?p wdt:${k.date} ?date. }
  OPTIONAL { ?p wdt:${k.by} ?byItem. ?byItem rdfs:label ?byName. FILTER(LANG(?byName) = "en") }
} GROUP BY ?p ?name ?links ?title ${recent ? "ORDER BY DESC(?links) LIMIT 400" : ""}`;
}

/** Recent films or shows, plus any in Wikipedia's most-read lists lately. Used when there is no TMDB key. */
export async function fetchScreen(kind: "films" | "tv", f: Fetch = fetch, now = new Date()): Promise<Screen[]> {
  const rows = await sparql(screenQuery(kind, { since: `${now.getUTCFullYear() - 1}-01-01` }), f, 3, 2);
  try {
    const titles = await mostReadTitles(f, now);
    for (let i = 0; i < titles.length; i += 150) rows.push(...await sparql(screenQuery(kind, { titles: titles.slice(i, i + 150) }), f, 3, 2));
  } catch (e) { console.warn(`${kind} most-read lists skipped:`, (e as Error).message.slice(0, 80)); }
  const out = new Map<string, Screen>();
  for (const r of rows) {
    const id = qid(r.p.value);
    if (out.has(id)) continue;
    const year = r.first?.value ? Number(r.first.value.slice(0, 4)) || null : null;
    const name = r.name.value;
    out.set(id, {
      qid: id, name, slug: slugify(year ? `${name} ${year}` : name) || id.toLowerCase(), title: r.title.value, links: Number(r.links.value), year,
      subtitle: [year ? String(year) : null, r.by?.value ? `${SCREEN[kind].verb} by ${r.by.value}` : null].filter(Boolean).join(" · ") || null,
    });
  }
  return [...out.values()];
}

/** English Wikipedia article titles for Wikidata items (films and shows from TMDB). */
export async function enwikiTitles(qids: string[], f: Fetch = fetch): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < qids.length; i += 200) {
    const rows = await sparql(`SELECT ?p ?title WHERE {
  VALUES ?p { ${qids.slice(i, i + 200).map((q) => "wd:" + q).join(" ")} }
  ?article schema:about ?p; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
}`, f, 3, 2);
    for (const r of rows) out.set(qid(r.p.value), r.title.value);
  }
  return out;
}
