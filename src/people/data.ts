import "server-only";
import { sql } from "@payloadcms/db-postgres";
import { cookies } from "next/headers";
import { getCMS } from "@/lib/cms";
import { addMonths, EMAIL, isKind, isMonth, monthOf, newToken, normaliseEmail, nyDay, readVoter, sha256, toggleVote, VOTER_COOKIE, type Kind } from "./core";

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

export type ChartRow = { qid: string; name: string; slug: string; rank: number; views: number; days: number; prevViews: number; prevDays: number; votes: number; image: string | null };

/** The newest month that has a chart, or null if nothing has been built yet. */
export async function latestMonth(): Promise<string | null> {
  try {
    const r = await q<{ m: string | null }>(sql`SELECT max(month) AS m FROM lumiere_index.idx_month`);
    return r[0]?.m ?? null;
  } catch { return null; }
}
export async function chartMonths(): Promise<string[]> {
  try { return (await q<{ month: string }>(sql`SELECT DISTINCT month FROM lumiere_index.idx_month ORDER BY month DESC LIMIT 24`)).map((r) => r.month); }
  catch { return []; }
}

export async function chart(month: string, kind: Kind, limit = 100): Promise<{ rows: ChartRow[]; voters: number }> {
  if (!isMonth(month) || !isKind(kind)) return { rows: [], voters: 0 };
  try {
    const rows = await q<{ qid: string; name: string; slug: string; rank: number; views: number; days: number; prev_views: number; prev_days: number; votes: number; image_url: string | null }>(sql`
      SELECT m.qid, p.name, p.slug, m.rank, m.views, m.days, m.prev_views, m.prev_days, p.image_url,
        (SELECT count(*)::int FROM lumiere_index.idx_votes v WHERE v.month = m.month AND v.kind = m.kind AND v.qid = m.qid) AS votes
      FROM lumiere_index.idx_month m JOIN lumiere_index.idx_people p ON p.kind = m.kind AND p.qid = m.qid
      WHERE m.month = ${month} AND m.kind = ${kind} AND m.rank <= ${limit}
      ORDER BY m.rank`);
    const v = await q<{ n: number }>(sql`SELECT count(DISTINCT voter_id)::int AS n FROM lumiere_index.idx_votes WHERE month = ${month} AND kind = ${kind}`);
    return { rows: rows.map((r) => ({ qid: r.qid, name: r.name, slug: r.slug, rank: r.rank, views: r.views, days: r.days, prevViews: r.prev_views, prevDays: r.prev_days, votes: r.votes, image: r.image_url ?? null })), voters: v[0]?.n ?? 0 };
  } catch { return { rows: [], voters: 0 }; }
}

export async function person(kind: Kind, slug: string) {
  if (!isKind(kind) || !/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  try {
    const p = await q<{ qid: string; name: string; title: string; image_url: string | null; image_credit: string | null; image_page: string | null }>(sql`
      SELECT qid, name, title, image_url, image_credit, image_page FROM lumiere_index.idx_people WHERE kind = ${kind} AND slug = ${slug}`);
    if (!p[0]) return null;
    const { qid } = p[0];
    const days = await q<{ day: string; views: number }>(sql`SELECT to_char(day, 'YYYY-MM-DD') AS day, views FROM lumiere_index.idx_views
      WHERE qid = ${qid} AND day > (now() - interval '92 days')::date ORDER BY day`);
    const history = await q<{ month: string; rank: number; views: number; days: number; prev_views: number; prev_days: number }>(sql`
      SELECT month, rank, views, days, prev_views, prev_days FROM lumiere_index.idx_month WHERE kind = ${kind} AND qid = ${qid} ORDER BY month DESC LIMIT 12`);
    const month = currentMonth();
    const votes = await q<{ mine: number; all: number }>(sql`SELECT
      (SELECT count(*)::int FROM lumiere_index.idx_votes WHERE month = ${month} AND kind = ${kind} AND qid = ${qid}) AS mine,
      (SELECT count(DISTINCT voter_id)::int FROM lumiere_index.idx_votes WHERE month = ${month} AND kind = ${kind}) AS all`);
    return { ...p[0], kind, slug, days, history, month, votes: votes[0]?.mine ?? 0, voters: votes[0]?.all ?? 0 };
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
  return { actors: r.filter((x) => x.kind === "actors").map((x) => x.qid), music: r.filter((x) => x.kind === "music").map((x) => x.qid) };
}

/** Back or un-back someone in this month's chart. Only people on the chart can be backed. */
export async function castVote(voterId: string, kind: Kind, qid: string): Promise<{ votes: string[]; error?: string }> {
  const month = currentMonth();
  if (!isKind(kind) || !/^Q[A-Z0-9]{1,15}$/.test(qid)) return { votes: [], error: "That vote didn’t look right." };
  const mine = (await myVotes(voterId, month))[kind];
  const next = toggleVote(mine, qid);
  if (next.error) return next;
  if (mine.includes(qid)) {
    await q(sql`DELETE FROM lumiere_index.idx_votes WHERE month = ${month} AND kind = ${kind} AND voter_id = ${voterId}::uuid AND qid = ${qid}`);
  } else {
    const onChart = await q<{ ok: number }>(sql`SELECT 1 AS ok FROM lumiere_index.idx_month WHERE month = ${month} AND kind = ${kind} AND qid = ${qid} AND rank <= 100`);
    if (!onChart[0]) return { votes: mine, error: "Only people on this month’s chart can be backed." };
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
