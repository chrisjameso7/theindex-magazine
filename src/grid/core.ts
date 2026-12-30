// The Grid: a daily 3x3 film puzzle. Pure logic only, shared by the site,
// the build script and the tests.

export type Film = { id: string; title: string; year: number; pop: number };
export type Credit = { film: string; person: string; name: string; role: "cast" | "director" };
export type Clue =
  | { type: "actor"; id: string; label: string }
  | { type: "director"; id: string; label: string }
  | { type: "decade"; id: string; label: string };
export type Puzzle = { day: string; rows: Clue[]; cols: Clue[]; cells: string[][] };

export const MIN_ANSWERS = 3;
export const GUESSES = 9;

/** Today's puzzle date. The grid turns over at midnight New York time. */
export function gridDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
export function addDays(day: string, n: number) {
  const d = new Date(day + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}

export function clueText(c: Clue) {
  if (c.type === "actor") return { pre: "Starring", main: c.label };
  if (c.type === "director") return { pre: "Directed by", main: c.label };
  return { pre: "Released in the", main: c.label };
}

/** Index every clue to the set of film ids it allows. */
export function buildIndex(films: Film[], credits: Credit[]) {
  const byId = new Map(films.map((f) => [f.id, f]));
  const sets = new Map<string, { clue: Clue; films: Set<string>; pop: number }>();
  const put = (clue: Clue, film: string) => {
    const key = `${clue.type}:${clue.id}`;
    let e = sets.get(key);
    if (!e) sets.set(key, (e = { clue, films: new Set(), pop: 0 }));
    if (!e.films.has(film)) { e.films.add(film); e.pop += byId.get(film)?.pop ?? 0; }
  };
  for (const c of credits) {
    if (!byId.has(c.film)) continue;
    put({ type: c.role === "cast" ? "actor" : "director", id: c.person, label: c.name }, c.film);
  }
  for (const f of films) {
    if (f.year < 1950) continue;
    const dec = Math.floor(f.year / 10) * 10;
    put({ type: "decade", id: String(dec), label: `${dec}s` }, f.id);
  }
  return { byId, sets };
}

export function answersFor(a: Set<string>, b: Set<string>) {
  const out: string[] = [];
  for (const id of a) if (b.has(id)) out.push(id);
  return out;
}

// Small seeded RNG so the same day always generates the same grid.
export function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

export type Pools = { actors: number; directors: number; minFilms: number; minAnswers: number };
const DEFAULT_POOLS: Pools = { actors: 160, directors: 45, minFilms: 6, minAnswers: MIN_ANSWERS };

/**
 * Build one grid for `day`. Rules: every cell has at least MIN_ANSWERS films,
 * no clue repeats, at most one decade per side, and clues used in `recent`
 * are avoided. Returns null if no grid fits.
 */
export function generatePuzzle(day: string, index: ReturnType<typeof buildIndex>, recent = new Set<string>(), pools: Partial<Pools> = {}, tries = 40000): Puzzle | null {
  const p = { ...DEFAULT_POOLS, ...pools };
  const all = [...index.sets.entries()].filter(([, e]) => e.films.size >= p.minFilms);
  const top = (t: Clue["type"], n: number) => all.filter(([, e]) => e.clue.type === t).sort((a, b) => b[1].pop - a[1].pop).slice(0, n);
  const pool = [...top("actor", p.actors), ...top("director", p.directors), ...top("decade", 20)].filter(([k]) => !recent.has(k));
  if (pool.length < 6) return null;
  const r = rng(day);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  for (let t = 0; t < tries; t++) {
    const cols: typeof pool = [];
    for (let guard = 0; cols.length < 3 && guard < 200; guard++) {
      const c = pick(pool);
      if (cols.includes(c)) continue;
      if (c[1].clue.type === "decade" && cols.some((x) => x[1].clue.type === "decade")) continue;
      cols.push(c);
    }
    const rows: typeof pool = [];
    let ok = true;
    for (let k = 0; k < 3 && ok; k++) {
      // a row needs >= MIN_ANSWERS in each column
      const cands = pool.filter((c) => !cols.includes(c) && !rows.includes(c) &&
        !(c[1].clue.type === "decade" && rows.some((x) => x[1].clue.type === "decade")) &&
        cols.every((col) => !(col[1].clue.type === "decade" && c[1].clue.type === "decade") && answersFor(c[1].films, col[1].films).length >= p.minAnswers));
      if (!cands.length) { ok = false; break; }
      rows.push(pick(cands));
    }
    if (cols.length < 3 || !ok || rows.length < 3) continue;
    // At least two of the six clues should be stars, or it stops feeling like a film-buff game.
    if ([...rows, ...cols].filter((x) => x[1].clue.type === "actor").length < 2) continue;
    const cells = rows.flatMap((row) => cols.map((col) =>
      answersFor(row[1].films, col[1].films).sort((a, b) => (index.byId.get(b)?.pop ?? 0) - (index.byId.get(a)?.pop ?? 0))));
    return { day, rows: rows.map((x) => x[1].clue), cols: cols.map((x) => x[1].clue), cells };
  }
  return null;
}

export const clueKey = (c: Clue) => `${c.type}:${c.id}`;

/** Rarity: the share of correct answers for that cell that picked the same film (0-100). Empty cells count 100. Lower is better. */
export function rarityScore(pcts: (number | null)[]) {
  return Math.round(pcts.reduce<number>((s, p) => s + (p == null ? 100 : p), 0));
}

export function shareText(number: number, cells: (number | null)[], url: string) {
  const got = cells.filter((c) => c != null).length;
  const rows = [0, 1, 2].map((r) => [0, 1, 2].map((c) => (cells[r * 3 + c] != null ? "🟧" : "⬛")).join("")).join("\n");
  return `The Index Grid #${number} · ${got}/9\n${rows}\nRarity ${rarityScore(cells)}\n${url}`;
}

/** Search the film list: every word must match the start of a word in the title. Ranked by popularity. */
export function normalise(s: string) {
  return s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
}
export function searchFilms(list: [string, string, number, number][], q: string, limit = 8) {
  const words = normalise(q).split(" ").filter(Boolean);
  if (!words.length) return [];
  const out: [string, string, number, number][] = [];
  for (const f of list) {
    const t = " " + normalise(f[1]);
    if (words.every((w) => t.includes(" " + w))) out.push(f);
  }
  return out.sort((a, b) => b[3] - a[3]).slice(0, limit);
}
