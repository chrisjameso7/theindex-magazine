// The Index: who's biggest this month. Pure logic shared by the site, the daily job and tests.

export type Kind = "actors" | "music";
export const KINDS: { key: Kind; label: string }[] = [
  { key: "actors", label: "Actors" },
  { key: "music", label: "Music" },
];
export const isKind = (k: unknown): k is Kind => k === "actors" || k === "music";
export const VOTES_PER_CHART = 3;
export const CHART_SIZE = 100;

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
