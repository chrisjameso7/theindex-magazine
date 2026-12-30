// The Index: weekly charts for film, TV, books, games and the people behind them.
// Pure logic shared by the site, the daily job and tests.

export type Kind = "films" | "tv" | "books" | "games" | "actors" | "music";
export const KINDS: { key: Kind; label: string; size: number; noun: string; source: string }[] = [
  { key: "films", label: "Films", size: 50, noun: "film", source: "what people are looking up" },
  { key: "tv", label: "TV", size: 50, noun: "show", source: "what people are looking up" },
  { key: "books", label: "Books", size: 50, noun: "book", source: "Open Library’s trending reads" },
  { key: "games", label: "Games", size: 50, noun: "game", source: "Wikipedia readers" },
  { key: "actors", label: "Actors", size: 100, noun: "actor", source: "Wikipedia readers" },
  { key: "music", label: "Music", size: 100, noun: "artist", source: "Wikipedia readers" },
];
export const PEOPLE_KINDS: Kind[] = ["actors", "music"];
/** Each chart's colour, used flat (never as a gradient). Text on these colours is near-black. */
export const KIND_COLOR: Record<Kind, string> = {
  films: "#ff5a1f", tv: "#4d8dff", books: "#35c27a", games: "#b07cff", actors: "#ff5c93", music: "#ffd33d",
};

export type MoverRow = { rank: number; lastWeek: number | null; weeks: number; size: number };
/** Pick this week's talking points across charts: biggest climber, best debut, longest run. */
export function pickMovers<T extends MoverRow & { kind: Kind; key: string }>(rows: T[]) {
  const climbs = rows.filter((r) => r.lastWeek != null && r.lastWeek > r.rank).sort((a, b) => (b.lastWeek! - b.rank) - (a.lastWeek! - a.rank) || a.rank - b.rank);
  const debuts = rows.filter((r) => r.lastWeek == null && r.weeks === 1).sort((a, b) => a.rank / a.size - b.rank / b.size);
  const runs = rows.filter((r) => r.rank <= 10).sort((a, b) => b.weeks - a.weeks || a.rank - b.rank);
  const out: { tag: string; stat: string; row: T }[] = [];
  const used = new Set<string>();
  const add = (tag: string, stat: (r: T) => string, list: T[]) => { const r = list.find((x) => !used.has(x.kind + x.key)); if (r) { used.add(r.kind + r.key); out.push({ tag, stat: stat(r), row: r }); } };
  add("Biggest climber", (r) => `▲${r.lastWeek! - r.rank}`, climbs);
  add("Hottest debut", (r) => `New at ${r.rank}`, debuts);
  add("Longest run", (r) => `${r.weeks} weeks`, runs.filter((r) => r.weeks > 1));
  add("Also climbing", (r) => `▲${r.lastWeek! - r.rank}`, climbs);
  return out.slice(0, 4);
}
export const isKind = (k: unknown): k is Kind => typeof k === "string" && KINDS.some((x) => x.key === k);
export const kindInfo = (k: Kind) => KINDS.find((x) => x.key === k)!;
export const VOTES_PER_CHART = 3;
export const CHART_SIZE = 100;
export const ITEM_KEY = /^[A-Za-z0-9-]{1,40}$/;

// ---- Weeks (UTC, Monday to Sunday, like a chart week) ----
export const utcDay = (d: Date) => d.toISOString().slice(0, 10);
export function addDays(day: string, n: number) { return utcDay(new Date(Date.parse(day + "T00:00:00Z") + n * 86400000)); }
/** The Monday that starts the chart week containing `day`. */
export function weekOf(day: string) {
  const dow = new Date(day + "T00:00:00Z").getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}
export const isWeek = (w: string) => /^\d{4}-\d{2}-\d{2}$/.test(w) && weekOf(w) === w;
/** Changes once a day, so a shared card is never yesterday's. */
export const cardVersion = (now = new Date()) => utcDay(now);
export function weekLabel(week: string) {
  const end = addDays(week, 6);
  const f = (d: string, y = false) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" });
  return `${f(week)} to ${f(end, true)}`;
}

/** Billboard-style movement: positions moved since last week. */
export function movement(rank: number, lastWeek: number | null, weeksOn: number): { label: string; tone: "up" | "down" | "same" | "new" | "re" } {
  if (lastWeek == null) return weeksOn > 1 ? { label: "Re-entry", tone: "re" } : { label: "New", tone: "new" };
  if (lastWeek === rank) return { label: "=", tone: "same" };
  return lastWeek > rank ? { label: `▲${lastWeek - rank}`, tone: "up" } : { label: `▼${rank - lastWeek}`, tone: "down" };
}

/** Percentile ranks (0 to 1, higher = bigger) for a list of values. Ties share a rank. */
export function percentiles(values: number[]): number[] {
  if (values.length <= 1) return values.map(() => 1);
  const sorted = [...values].sort((a, b) => a - b);
  return values.map((v) => {
    let lo = 0, hi = sorted.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < v) lo = m + 1; else hi = m; }
    let last = lo; while (last + 1 < sorted.length && sorted[last + 1] === v) last++;
    return ((lo + last) / 2) / (sorted.length - 1);
  });
}

export type Signals = { key: string; tmdb?: number; wiki?: number; points?: number };
/**
 * The Index score for one chart. Films and TV blend TMDB popularity (60%) with Wikipedia
 * readers (40%); a title without a Wikipedia page counts on TMDB alone, and with no TMDB
 * data at all the chart runs on Wikipedia readers. Books use Open
 * Library trending points; games and people use Wikipedia readers.
 */
export function scoreChart(rows: Signals[]): { key: string; score: number }[] {
  const tm = percentiles(rows.map((r) => r.tmdb ?? 0));
  const wk = percentiles(rows.map((r) => r.wiki ?? 0));
  return rows.map((r, i) => {
    let score: number;
    if (r.tmdb != null) score = r.wiki != null && r.wiki > 0 ? 0.6 * tm[i] + 0.4 * wk[i] : tm[i];
    else if (r.points != null) score = r.points;
    else score = r.wiki ?? 0;
    return { key: r.key, score };
  }).sort((a, b) => b.score - a.score);
}

/** The month a day belongs to, "2026-12". The site runs on New York time. */
export function nyDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export const monthOf = (day: string) => day.slice(0, 7);
export const isMonth = (m: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
export function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}
export function daysInMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function slugify(name: string) {
  return name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export type MonthRow = { qid: string; views: number; days: number; prevViews: number; prevDays: number };
export type Ranked = MonthRow & { rank: number; perDay: number; change: number | null };

/**
 * Rank by average daily views this month (fair to a month still in progress).
 * Change = this month's daily average against last month's, as a percentage.
 */
export function rankMonth(rows: MonthRow[], size = CHART_SIZE): Ranked[] {
  return rows
    .filter((r) => r.days > 0 && r.views > 0)
    .map((r) => {
      const perDay = r.views / r.days;
      const prev = r.prevDays > 0 ? r.prevViews / r.prevDays : 0;
      return { ...r, perDay, change: prev > 0 ? Math.round(((perDay - prev) / prev) * 100) : null };
    })
    .sort((a, b) => b.perDay - a.perDay)
    .slice(0, size)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

export function changeLabel(change: number | null) {
  if (change == null) return "New";
  if (change === 0) return "Flat";
  return `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}%`;
}

export function compact(n: number) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K`;
  return String(Math.round(n));
}

/** Toggle a vote: returns the new list, or an error if the voter already has three in this chart. */
export function toggleVote(current: string[], qid: string, limit = VOTES_PER_CHART): { votes: string[]; error?: string } {
  if (current.includes(qid)) return { votes: current.filter((q) => q !== qid) };
  if (current.length >= limit) return { votes: current, error: `You can back ${limit} people a month in each chart. Remove one first.` };
  return { votes: [...current, qid] };
}

export const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
export const normaliseEmail = (e: string) => e.trim().toLowerCase();

// ---- Tokens and signed cookies (Web Crypto, works on Workers and Node) ----
const enc = new TextEncoder();
function b64url(bytes: ArrayBuffer | Uint8Array) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = ""; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function newToken() { return b64url(crypto.getRandomValues(new Uint8Array(32))); }
export async function sha256(s: string) { return b64url(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}
export async function signVoter(id: string, secret: string) { return `${id}.${await hmac(secret, "voter:" + id)}`; }
export async function readVoter(cookie: string | undefined, secret: string): Promise<string | null> {
  if (!cookie) return null;
  const i = cookie.lastIndexOf(".");
  if (i < 1) return null;
  const id = cookie.slice(0, i), sig = cookie.slice(i + 1);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const want = await hmac(secret, "voter:" + id);
  if (want.length !== sig.length) return null;
  let diff = 0; for (let k = 0; k < want.length; k++) diff |= want.charCodeAt(k) ^ sig.charCodeAt(k);
  return diff === 0 ? id : null;
}
export const VOTER_COOKIE = "ix_voter";
