/**
 * The Index daily refresh.
 *
 * 1. Weekly (Mondays, or when the list is empty): refresh who is tracked from Wikidata.
 * 2. Daily: pull English Wikipedia page views for everyone tracked, up to yesterday.
 * 3. Recompute this month's and last month's charts.
 *
 * Needs GRID_DATABASE_URL (or CALL_IT_DATABASE_URL). INDEX_FIXTURE=1 uses made-up local data.
 */
import pg from "pg";
import { addMonths, daysInMonth, KINDS, monthOf, rankMonth, type MonthRow } from "../src/people/core";
import { dailyViews, fetchPeople, fetchPhotos, pool, type Person } from "../src/people/sources";

const url = (process.env.GRID_DATABASE_URL || process.env.CALL_IT_DATABASE_URL)?.trim();
if (!url) { console.error("Database URL is not set."); process.exit(1); }
const fixture = process.env.INDEX_FIXTURE === "1";
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const db = new pg.Client({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: false } });
await db.connect();

const utcDay = (d: Date) => d.toISOString().slice(0, 10);
const yesterday = utcDay(new Date(Date.now() - 86400000));
const addDays = (day: string, n: number) => utcDay(new Date(Date.parse(day + "T00:00:00Z") + n * 86400000));

try {
  // 1. Who is tracked
  const { rows: [{ n }] } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM lumiere_index.idx_people WHERE active`);
  if (fixture || n === 0 || new Date().getUTCDay() === 1 || process.env.INDEX_REFRESH_PEOPLE === "1") {
    const people: Person[] = fixture ? (await import("../tests/fixtures/index-people")).fixturePeople : await fetchPeople();
    console.log(`Tracked people: ${people.length} (${people.filter((p) => p.kind === "actors").length} actors, ${people.filter((p) => p.kind === "music").length} music)`);
    if (!fixture && people.length < 200) { console.error("Too few people came back; keeping the old list."); }
    else {
      await db.query("BEGIN");
      await db.query(`UPDATE lumiere_index.idx_people SET active = false`);
      for (let i = 0; i < people.length; i += 500) {
        const c = people.slice(i, i + 500);
        await db.query(
          `INSERT INTO lumiere_index.idx_people (kind, qid, name, slug, title, links, active)
           SELECT k, q, n, s, t, l, true FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::int[]) AS x(k, q, n, s, t, l)
           ON CONFLICT (kind, qid) DO UPDATE SET name = EXCLUDED.name, title = EXCLUDED.title, links = EXCLUDED.links, active = true, updated_at = now()`,
          [c.map((p) => p.kind), c.map((p) => p.qid), c.map((p) => p.name), c.map((p) => p.slug), c.map((p) => p.title), c.map((p) => p.links)],
        );
      }
      await db.query("COMMIT");
    }
  }

  // 1b. Photos (Wikimedia Commons, free licences, with credits). Columns are added here if missing.
  await db.query(`ALTER TABLE lumiere_index.idx_people
    ADD COLUMN IF NOT EXISTS image_url text, ADD COLUMN IF NOT EXISTS image_credit text, ADD COLUMN IF NOT EXISTS image_page text,
    ADD COLUMN IF NOT EXISTS image_checked_at timestamptz`);
  if (!fixture) {
    const { rows: need } = await db.query<{ qid: string }>(`SELECT DISTINCT qid FROM lumiere_index.idx_people
      WHERE active AND (image_checked_at IS NULL OR image_checked_at < now() - interval '7 days')`);
    if (need.length) {
      try {
        const photos = await fetchPhotos(need.map((r) => r.qid));
        const byQid = new Map(photos.map((p) => [p.qid, p]));
        const ids = need.map((r) => r.qid);
        await db.query(
          `UPDATE lumiere_index.idx_people p SET image_url = x.u, image_credit = x.c, image_page = x.g, image_checked_at = now()
           FROM unnest($1::text[], $2::text[], $3::text[], $4::text[]) AS x(q, u, c, g) WHERE p.qid = x.q`,
          [ids, ids.map((q) => byQid.get(q)?.url ?? null), ids.map((q) => byQid.get(q)?.credit ?? null), ids.map((q) => byQid.get(q)?.page ?? null)]);
        console.log(`Photos: ${photos.length} of ${need.length} people have a freely licensed photo.`);
      } catch (e) {
        console.warn("Photos skipped this run:", (e as Error).message.slice(0, 100));
      }
    }
  }

  // 2. Page views up to yesterday (UTC days, as Wikimedia counts them)
  const { rows: tracked } = await db.query<{ qid: string; title: string; last: string | null }>(
    `SELECT DISTINCT ON (p.qid) p.qid, p.title, (SELECT to_char(max(day), 'YYYY-MM-DD') FROM lumiere_index.idx_views v WHERE v.qid = p.qid) AS last
     FROM lumiere_index.idx_people p WHERE p.active ORDER BY p.qid`);
  const start = addDays(yesterday, -95);
  let fetched = 0, failed = 0;
  const todo = tracked.filter((t) => !t.last || t.last < yesterday);
  await pool(todo, fixture ? 1 : 3, async (t) => {
    const from = t.last && t.last >= start ? addDays(t.last, 1) : start;
    try {
      const items = fixture ? fakeViews(t.qid, from, yesterday) : await dailyViews(t.title, from, yesterday);
      if (items.length) {
        await db.query(
          `INSERT INTO lumiere_index.idx_views (qid, day, views) SELECT $1, d::date, v FROM unnest($2::text[], $3::int[]) AS x(d, v)
           ON CONFLICT (qid, day) DO UPDATE SET views = EXCLUDED.views`,
          [t.qid, items.map((i) => i.day), items.map((i) => i.views)]);
      }
      fetched++;
    } catch (e) {
      failed++; if (failed <= 5) console.warn((e as Error).message);
    }
  });
  console.log(`Page views: ${fetched} people updated, ${failed} failed, ${tracked.length - todo.length} already current.`);
  if (failed > todo.length / 3 && todo.length > 20) { console.error("Too many page-view failures; stopping before the chart is rebuilt."); process.exit(1); }

  // 3. Monthly charts: this month and last month (so last month settles once complete)
  const thisMonth = monthOf(yesterday);
  for (const month of [addMonths(thisMonth, -1), thisMonth]) {
    const prev = addMonths(month, -1);
    for (const { key } of KINDS) {
      const { rows } = await db.query<{ qid: string; views: string; days: number; prev_views: string; prev_days: number }>(
        `SELECT p.qid,
           COALESCE(SUM(v.views) FILTER (WHERE to_char(v.day, 'YYYY-MM') = $2), 0) AS views,
           COUNT(v.day) FILTER (WHERE to_char(v.day, 'YYYY-MM') = $2)::int AS days,
           COALESCE(SUM(v.views) FILTER (WHERE to_char(v.day, 'YYYY-MM') = $3), 0) AS prev_views,
           COUNT(v.day) FILTER (WHERE to_char(v.day, 'YYYY-MM') = $3)::int AS prev_days
         FROM lumiere_index.idx_people p JOIN lumiere_index.idx_views v ON v.qid = p.qid
         WHERE p.kind = $1 AND p.active AND v.day >= ($3 || '-01')::date
         GROUP BY p.qid`, [key, month, prev]);
      const data: MonthRow[] = rows.map((r) => ({ qid: r.qid, views: Number(r.views), days: r.days, prevViews: Number(r.prev_views), prevDays: r.prev_days }));
      // A month needs at least a few days of data before it is shown.
      const enough = data.some((d) => d.days >= Math.min(3, daysInMonth(month)));
      if (!enough) continue;
      const ranked = rankMonth(data, 200);
      await db.query("BEGIN");
      await db.query(`DELETE FROM lumiere_index.idx_month WHERE month = $1 AND kind = $2`, [month, key]);
      if (ranked.length) await db.query(
        `INSERT INTO lumiere_index.idx_month (month, kind, qid, rank, views, days, prev_views, prev_days)
         SELECT $1, $2, q, r, v, d, pv, pd FROM unnest($3::text[], $4::int[], $5::int[], $6::int[], $7::int[], $8::int[]) AS x(q, r, v, d, pv, pd)`,
        [month, key, ranked.map((r) => r.qid), ranked.map((r) => r.rank), ranked.map((r) => r.views), ranked.map((r) => r.days), ranked.map((r) => r.prevViews), ranked.map((r) => r.prevDays)]);
      await db.query("COMMIT");
      console.log(`Chart ${month} ${key}: ${ranked.length} ranked; #1 ${ranked[0]?.qid ?? "none"}`);
    }
  }
  // Keep about 400 days of daily views.
  await db.query(`DELETE FROM lumiere_index.idx_views WHERE day < $1::date`, [addDays(yesterday, -400)]);
} finally {
  await db.end();
}

// Local testing only: steady made-up numbers per person.
function fakeViews(qid: string, from: string, to: string) {
  let h = 0; for (const ch of qid) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const base = 2000 + (h % 60000), out: { day: string; views: number }[] = [];
  for (let d = from, i = 0; d <= to; d = addDays(d, 1), i++) out.push({ day: d, views: Math.round(base * (1 + 0.4 * Math.sin((i + (h % 30)) / 6)) * (1 + i / 180)) });
  return out;
}
