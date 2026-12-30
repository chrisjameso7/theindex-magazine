import "server-only";
import { sql } from "@payloadcms/db-postgres";
import { cookies } from "next/headers";
import { getCMS } from "@/lib/cms";
import { addMonths, EMAIL, isKind, isWeek, ITEM_KEY, KINDS, monthOf, newToken, normaliseEmail, nyDay, readVoter, sha256, toggleVote, VOTER_COOKIE, type Kind } from "./core";

async function q<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  const cms = await getCMS();
  return ((await cms.db.drizzle.execute(query)) as unknown as { rows: T[] }).rows;
}
const secret = () => {
  const s = process.env.PAYLOAD_SECRET?.trim();
  if (!s || s.length < 32) throw new Error("PAYLOAD_SECRET missing");
  return s;
};
export const currentMonth = () => monthOf(nyDay());

export type Media = { backdrop?: string | null; trailer?: string | null; genres?: string[]; runtime?: number | null; seasons?: number | null };
export type WeekRow = {
  media: Media;
  key: string; name: string; slug: string; subtitle: string | null; overview: string | null; image: string | null; credit: string | null;
  rank: number; lastWeek: number | null; peak: number; weeks: number; votes: number;
};

/** The newest chart week for a kind (or any kind), or null before the first chart. */
export async function latestWeek(kind?: Kind): Promise<string | null> {
  try {
    const r = kind
      ? await q<{ w: string | null }>(sql`SELECT to_char(max(week), 'YYYY-MM-DD') AS w FROM lumiere_index.idx_week WHERE kind = ${kind}`)
      : await q<{ w: string | null }>(sql`SELECT to_char(max(week), 'YYYY-MM-DD') AS w FROM lumiere_index.idx_week`);
    return r[0]?.w ?? null;
  } catch { return null; }
}
export async function chartWeeks(kind: Kind): Promise<string[]> {
  try { return (await q<{ w: string }>(sql`SELECT DISTINCT to_char(week, 'YYYY-MM-DD') AS w FROM lumiere_index.idx_week WHERE kind = ${kind} ORDER BY w DESC LIMIT 26`)).map((r) => r.w); }
  catch { return []; }
}

/** One week's chart with Billboard-style columns: last week, peak and weeks on chart. */
export async function weekChart(kind: Kind, week: string, limit = 100): Promise<{ rows: WeekRow[]; voters: number }> {
  if (!isKind(kind) || !isWeek(week)) return { rows: [], voters: 0 };
  const month = currentMonth();
  try {
    const rows = await q<{ key: string; name: string; slug: string; subtitle: string | null; overview: string | null; image_url: string | null; image_credit: string | null; rank: number; last_week: number | null; peak: number; weeks: number; votes: number; media: Media | null }>(sql`
      SELECT w.key, p.name, p.slug, p.subtitle, p.overview, p.image_url, p.image_credit, w.rank, to_jsonb(p) -> 'media' AS media,
        (SELECT l.rank FROM lumiere_index.idx_week l WHERE l.kind = w.kind AND l.key = w.key AND l.week = w.week - 7) AS last_week,
        (SELECT min(h.rank) FROM lumiere_index.idx_week h WHERE h.kind = w.kind AND h.key = w.key AND h.week <= w.week) AS peak,
        (SELECT count(*)::int FROM lumiere_index.idx_week h WHERE h.kind = w.kind AND h.key = w.key AND h.week <= w.week) AS weeks,
        (SELECT count(*)::int FROM lumiere_index.idx_votes v WHERE v.month = ${month} AND v.kind = w.kind AND v.qid = w.key) AS votes
      FROM lumiere_index.idx_week w JOIN lumiere_index.idx_people p ON p.kind = w.kind AND p.qid = w.key
      WHERE w.kind = ${kind} AND w.week = ${week}::date AND w.rank <= ${limit}
      ORDER BY w.rank`);
    const v = await q<{ n: number }>(sql`SELECT count(DISTINCT voter_id)::int AS n FROM lumiere_index.idx_votes WHERE month = ${month} AND kind = ${kind}`);
    return {
      rows: rows.map((r) => ({ key: r.key, name: r.name, slug: r.slug, subtitle: r.subtitle, overview: r.overview, image: r.image_url, credit: r.image_credit, rank: r.rank, lastWeek: r.last_week, peak: r.peak, weeks: r.weeks, votes: r.votes, media: r.media ?? {} })),
      voters: v[0]?.n ?? 0,
    };
  } catch { return { rows: [], voters: 0 }; }
}

/** Top entries of every chart for the home page. */
export async function hub(n = 5): Promise<{ kind: Kind; week: string | null; rows: WeekRow[] }[]> {
  return Promise.all(KINDS.map(async ({ key }) => {
    const week = await latestWeek(key);
    return { kind: key, week, rows: week ? (await weekChart(key, week, n)).rows : [] };
  }));
}

/** A title or person page: details, weekly chart history and daily Wikipedia readers. */
export async function item(kind: Kind, slug: string) {
  if (!isKind(kind) || !/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  try {
    const p = await q<{ qid: string; name: string; title: string; subtitle: string | null; overview: string | null; year: number | null; image_url: string | null; image_credit: string | null; image_page: string | null; ext_id: string | null; media: Media | null }>(sql`
      SELECT qid, name, title, subtitle, overview, year, image_url, image_credit, image_page, ext_id, to_jsonb(x) -> 'media' AS media FROM lumiere_index.idx_people x WHERE kind = ${kind} AND slug = ${slug}`);
    if (!p[0]) return null;
    const key = p[0].qid;
    const weeks = await q<{ week: string; rank: number }>(sql`SELECT to_char(week, 'YYYY-MM-DD') AS week, rank FROM lumiere_index.idx_week WHERE kind = ${kind} AND key = ${key} ORDER BY week DESC LIMIT 26`);
    const days = p[0].title ? await q<{ day: string; views: number }>(sql`SELECT to_char(day, 'YYYY-MM-DD') AS day, views FROM lumiere_index.idx_views
      WHERE qid = ${key} AND day > (now() - interval '92 days')::date ORDER BY day`) : [];
    const month = currentMonth();
    const votes = await q<{ mine: number; all: number }>(sql`SELECT
      (SELECT count(*)::int FROM lumiere_index.idx_votes WHERE month = ${month} AND kind = ${kind} AND qid = ${key}) AS mine,
      (SELECT count(DISTINCT voter_id)::int FROM lumiere_index.idx_votes WHERE month = ${month} AND kind = ${kind}) AS all`);
    const latest = await latestWeek(kind);
    return { ...p[0], media: p[0].media ?? {}, key, kind, slug, weeks, days, latest, votes: votes[0]?.mine ?? 0, voters: votes[0]?.all ?? 0 };
  } catch { return null; }
}

// ---------- Share cards (drawn by scripts/draw-cards.mts) ----------
/** When a card was drawn, as a version for its address, or null when there isn't one. */
export async function cardVersion(card: string, week: string | null): Promise<string | null> {
  if (!week) return null;
  try { return (await q<{ v: string }>(sql`SELECT floor(extract(epoch FROM updated_at))::bigint::text AS v FROM lumiere_index.idx_cards WHERE week = ${week}::date AND card = ${card} AND size = 'wide'`))[0]?.v ?? null; }
  catch { return null; }
}
export async function shareCard(card: string, size: string, week: string | null): Promise<Uint8Array | null> {
  try {
    const r = await q<{ image: Uint8Array }>(week
      ? sql`SELECT image FROM lumiere_index.idx_cards WHERE card = ${card} AND size = ${size} AND week = ${week}::date`
      : sql`SELECT image FROM lumiere_index.idx_cards WHERE card = ${card} AND size = ${size} ORDER BY week DESC LIMIT 1`);
    return r[0]?.image ?? null;
  } catch { return null; }
}

// ---------- Voters ----------
export async function currentVoter(): Promise<{ id: string; email: string } | null> {
  try {
    const id = await readVoter((await cookies()).get(VOTER_COOKIE)?.value, secret());
    if (!id) return null;
    const r = await q<{ id: string; email: string }>(sql`SELECT id::text, email FROM lumiere_index.idx_voters WHERE id = ${id}::uuid`);
    return r[0] ?? null;
  } catch { return null; }
}

export async function myVotes(voterId: string, month = currentMonth()): Promise<Record<Kind, string[]>> {
  const r = await q<{ kind: Kind; qid: string }>(sql`SELECT kind, qid FROM lumiere_index.idx_votes WHERE month = ${month} AND voter_id = ${voterId}::uuid ORDER BY created_at`);
  const out = Object.fromEntries(KINDS.map((k) => [k.key, [] as string[]])) as Record<Kind, string[]>;
  for (const x of r) if (out[x.kind]) out[x.kind].push(x.qid);
  return out;
}

/** Back or un-back someone in this month's chart. Only people on the chart can be backed. */
export async function castVote(voterId: string, kind: Kind, qid: string): Promise<{ votes: string[]; error?: string }> {
  const month = currentMonth();
  if (!isKind(kind) || !ITEM_KEY.test(qid)) return { votes: [], error: "That vote didn’t look right." };
  const mine = (await myVotes(voterId, month))[kind];
  const next = toggleVote(mine, qid);
  if (next.error) return next;
  if (mine.includes(qid)) {
    await q(sql`DELETE FROM lumiere_index.idx_votes WHERE month = ${month} AND kind = ${kind} AND voter_id = ${voterId}::uuid AND qid = ${qid}`);
  } else {
    const week = await latestWeek(kind);
    const onChart = week ? await q<{ ok: number }>(sql`SELECT 1 AS ok FROM lumiere_index.idx_week WHERE week = ${week}::date AND kind = ${kind} AND key = ${qid} AND rank <= 100`) : [];
    if (!onChart[0]) return { votes: mine, error: "Only entries on this week’s chart can be backed." };
    // The count check and insert run together so two quick taps can't make a fourth vote.
    await q(sql`INSERT INTO lumiere_index.idx_votes (month, kind, voter_id, qid)
      SELECT ${month}, ${kind}, ${voterId}::uuid, ${qid}
      WHERE (SELECT count(*) FROM lumiere_index.idx_votes WHERE month = ${month} AND kind = ${kind} AND voter_id = ${voterId}::uuid) < 3
      ON CONFLICT DO NOTHING`);
  }
  return { votes: (await myVotes(voterId, month))[kind] };
}

// ---------- Email sign-in ----------
export async function requestSignIn(rawEmail: string, origin: string): Promise<{ ok: boolean; error?: string }> {
  const email = normaliseEmail(rawEmail);
  if (!EMAIL.test(email)) return { ok: false, error: "That email doesn’t look right." };
  const recent = await q<{ n: number }>(sql`SELECT count(*)::int AS n FROM lumiere_index.idx_logins WHERE email = ${email} AND created_at > now() - interval '1 hour'`);
  if ((recent[0]?.n ?? 0) >= 3) return { ok: false, error: "We’ve sent a few links already. Check your inbox (and spam), or try again in an hour." };
  const token = newToken();
  await q(sql`INSERT INTO lumiere_index.idx_logins (token_hash, email, expires_at) VALUES (${await sha256(token)}, ${email}, now() + interval '30 minutes')`);
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "Sign-in email isn’t set up yet." };
  const link = `${origin}/the-index/signin?t=${encodeURIComponent(token)}`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "The Index <newsletter@lumiereindex.com>",
      to: [email],
      subject: "Your link to vote on The Index",
      html: signInHTML(link),
      text: `Tap this link to finish signing in and cast your votes on The Index:\n\n${link}\n\nIt works once and expires in 30 minutes. If you didn't ask for it, ignore this email.`,
    }),
  });
  if (!res.ok) { console.error("Sign-in email failed", res.status); return { ok: false, error: "We couldn’t send the email. Try again in a minute." }; }
  return { ok: true };
}

/** Exchange a link token for a voter id. One use, 30 minutes. */
export async function consumeToken(token: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const used = await q<{ email: string }>(sql`UPDATE lumiere_index.idx_logins SET used_at = now()
    WHERE token_hash = ${await sha256(token)} AND used_at IS NULL AND expires_at > now() RETURNING email`);
  const email = used[0]?.email;
  if (!email) return null;
  const v = await q<{ id: string }>(sql`INSERT INTO lumiere_index.idx_voters (email) VALUES (${email})
    ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id::text`);
  return v[0]?.id ?? null;
}

export const voterSecret = secret;
export const previousMonth = (m: string) => addMonths(m, -1);

function signInHTML(link: string) {
  return `<!doctype html><html><body style="margin:0;background:#F4F1EA;padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:2px solid #121212">
<tr><td style="padding:22px 28px;background:#121212"><p style="margin:0;font:28px Georgia,'Times New Roman',serif;color:#F4F1EA">the <i>index</i></p></td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 14px;font:30px/1.1 Georgia,'Times New Roman',serif;color:#121212">Cast your <i>votes.</i></p>
<p style="margin:0 0 22px;font:16px/1.6 Arial,Helvetica,sans-serif;color:#3D3A35">Tap the button to finish signing in. The link works once and expires in 30 minutes.</p>
<p style="margin:0 0 22px"><a href="${link}" style="display:inline-block;background:#FF5A1F;color:#121212;border:2px solid #121212;border-radius:999px;padding:12px 22px;font:bold 15px Arial,Helvetica,sans-serif;text-decoration:none">Sign in and vote</a></p>
<p style="margin:0;font:13px/1.6 Arial,Helvetica,sans-serif;color:#6B6257">Didn’t ask for this? Ignore it and nothing happens.</p>
</td></tr></table></td></tr></table></body></html>`;
}
