/**
 * The Index daily refresh: weekly charts for films, TV, books, games, actors and music.
 *
 * 1. Make sure the chart tables exist (safe to run every day).
 * 2. Weekly (Mondays, manual runs, or when empty): who is tracked in Actors, Music and Games (Wikidata).
 * 3. Daily: films and TV from TMDB (popularity, posters, credits), or from Wikidata when there is no TMDB key;
 *    books from Open Library trending.
 * 4. Daily: English Wikipedia readers for everything with a Wikipedia page, up to yesterday.
 * 5. Daily: this week's chart for every kind (and last month's/this month's people charts for the fan vote).
 *
 * Needs GRID_DATABASE_URL (or CALL_IT_DATABASE_URL); TMDB_API_KEY or TMDB_READ_TOKEN adds popularity and posters to films and TV.
 * INDEX_FIXTURE=1 uses made-up local data.
 */
import pg from "pg";
import { fetchTitles, hasTmdbKey, type TmdbTitle } from "../src/charts/tmdb";
import { checkedTitle, trendingBooks, type Book } from "../src/charts/openlibrary";
import { addDays, addMonths, daysInMonth, KINDS, monthOf, PEOPLE_KINDS, rankMonth, scoreChart, slugify, utcDay, weekOf, type Kind, type MonthRow, type Signals } from "../src/people/core";
import { dailyViews, enwikiTitles, fetchGames, fetchPeople, fetchPhotos, fetchScreen, pool, type Game, type Person } from "../src/people/sources";

const url = (process.env.GRID_DATABASE_URL || process.env.CALL_IT_DATABASE_URL)?.trim();
if (!url) { console.error("Database URL is not set."); process.exit(1); }
const fixture = process.env.INDEX_FIXTURE === "1";
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const db = new pg.Client({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: false } });
await db.connect();

const yesterday = process.env.INDEX_TODAY ? addDays(process.env.INDEX_TODAY, -1) : utcDay(new Date(Date.now() - 86400000));
const refreshLists = fixture || new Date().getUTCDay() === 1 || process.env.INDEX_REFRESH_PEOPLE === "1";
const problems: string[] = [];

type Item = { kind: Kind; key: string; name: string; slug: string; title: string; links: number; subtitle?: string | null; year?: number | null; overview?: string | null; ext?: string | null; image?: string | null; credit?: string | null; page?: string | null; media?: Record<string, unknown> | null };

async function ensureSchema() {
  await db.query(`
    ALTER TABLE lumiere_index.idx_people DROP CONSTRAINT IF EXISTS idx_people_kind_check;
    ALTER TABLE lumiere_index.idx_people ADD CONSTRAINT idx_people_kind_check CHECK (kind IN ('films','tv','books','games','actors','music'));
    ALTER TABLE lumiere_index.idx_people
      ADD COLUMN IF NOT EXISTS image_url text, ADD COLUMN IF NOT EXISTS image_credit text, ADD COLUMN IF NOT EXISTS image_page text,
      ADD COLUMN IF NOT EXISTS image_checked_at timestamptz, ADD COLUMN IF NOT EXISTS subtitle text, ADD COLUMN IF NOT EXISTS year integer,
      ADD COLUMN IF NOT EXISTS overview text, ADD COLUMN IF NOT EXISTS ext_id text, ADD COLUMN IF NOT EXISTS last_seen date,
      ADD COLUMN IF NOT EXISTS media jsonb;
    CREATE TABLE IF NOT EXISTS lumiere_index.idx_signals (
      key text NOT NULL, day date NOT NULL, source text NOT NULL, value real NOT NULL, PRIMARY KEY (key, day, source));
    CREATE TABLE IF NOT EXISTS lumiere_index.idx_week (
      week date NOT NULL, kind text NOT NULL, key text NOT NULL, rank integer NOT NULL, score real NOT NULL, PRIMARY KEY (week, kind, key));
    CREATE INDEX IF NOT EXISTS idx_week_rank ON lumiere_index.idx_week (week, kind, rank);
    CREATE INDEX IF NOT EXISTS idx_week_key ON lumiere_index.idx_week (kind, key);
    DO $$ DECLARE t text; BEGIN
      FOREACH t IN ARRAY ARRAY['idx_signals','idx_week'] LOOP
        EXECUTE format('ALTER TABLE lumiere_index.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM PUBLIC', t);
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM anon', t); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE format('REVOKE ALL ON lumiere_index.%I FROM authenticated', t); END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lumiere_runtime') THEN
          EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON lumiere_index.%I TO lumiere_runtime', t);
          EXECUTE format('DROP POLICY IF EXISTS runtime_all ON lumiere_index.%I', t);
          EXECUTE format('CREATE POLICY runtime_all ON lumiere_index.%I FOR ALL TO lumiere_runtime USING (true) WITH CHECK (true)', t);
        END IF;
      END LOOP;
    END $$;`);
}

/** Upsert items. With `replace`, items of those kinds not in the list are switched off first. */
async function saveItems(items: Item[], kinds: Kind[], replace: boolean) {
  await db.query("BEGIN");
  try {
    if (replace) await db.query(`UPDATE lumiere_index.idx_people SET active = false WHERE kind = ANY($1)`, [kinds]);
    const { rows: taken } = await db.query<{ kind: string; slug: string; qid: string }>(`SELECT kind, slug, qid FROM lumiere_index.idx_people WHERE kind = ANY($1)`, [kinds]);
    const owner = new Map(taken.map((t) => [`${t.kind}/${t.slug}`, t.qid]));
    const mine = new Map(taken.map((t) => [`${t.kind}/${t.qid}`, t.slug]));
    for (const it of items) {
      const existing = mine.get(`${it.kind}/${it.key}`);
      if (existing) { it.slug = existing; continue; } // a title keeps its address once it has one
      if (owner.has(`${it.kind}/${it.slug}`)) it.slug = `${it.slug}-${it.key.toLowerCase()}`.slice(0, 118);
      owner.set(`${it.kind}/${it.slug}`, it.key);
    }
    for (let i = 0; i < items.length; i += 400) {
      const c = items.slice(i, i + 400);
      await db.query(
        `INSERT INTO lumiere_index.idx_people (kind, qid, name, slug, title, links, subtitle, year, overview, ext_id, active, last_seen, image_url, image_credit, image_page, media)
         SELECT k, q, n, s, t, l, sub, y, o, e, true, $14::date, NULLIF(im, ''), NULLIF(cr, ''), NULLIF(pg, ''), md
         FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::int[], $7::text[], $8::int[], $9::text[], $10::text[], $11::text[], $12::text[], $13::text[], $15::jsonb[])
           AS x(k, q, n, s, t, l, sub, y, o, e, im, cr, pg, md)
         ON CONFLICT (kind, qid) DO UPDATE SET name = EXCLUDED.name,
           title = CASE WHEN EXCLUDED.title = '' THEN lumiere_index.idx_people.title ELSE EXCLUDED.title END,
           links = EXCLUDED.links, subtitle = COALESCE(EXCLUDED.subtitle, lumiere_index.idx_people.subtitle),
           year = COALESCE(EXCLUDED.year, lumiere_index.idx_people.year), overview = COALESCE(EXCLUDED.overview, lumiere_index.idx_people.overview),
           ext_id = COALESCE(EXCLUDED.ext_id, lumiere_index.idx_people.ext_id), active = true, last_seen = EXCLUDED.last_seen, updated_at = now(),
           image_url = COALESCE(EXCLUDED.image_url, lumiere_index.idx_people.image_url),
           image_credit = COALESCE(EXCLUDED.image_credit, lumiere_index.idx_people.image_credit),
           image_page = COALESCE(EXCLUDED.image_page, lumiere_index.idx_people.image_page),
           media = CASE WHEN EXCLUDED.media IS NULL THEN lumiere_index.idx_people.media ELSE COALESCE(lumiere_index.idx_people.media, '{}'::jsonb) || EXCLUDED.media END`,
        [c.map((x) => x.kind), c.map((x) => x.key), c.map((x) => x.name), c.map((x) => x.slug), c.map((x) => x.title ?? ""), c.map((x) => x.links ?? 0),
         c.map((x) => x.subtitle ?? null), c.map((x) => x.year ?? null), c.map((x) => x.overview ?? null), c.map((x) => x.ext ?? null),
         c.map((x) => x.image ?? ""), c.map((x) => x.credit ?? ""), c.map((x) => x.page ?? ""), yesterday,
         c.map((x) => (x.media ? JSON.stringify(x.media) : null))],
      );
    }
    await db.query("COMMIT");
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
}

async function saveSignals(source: string, values: { key: string; value: number }[]) {
  if (!values.length) return;
  await db.query(
    `INSERT INTO lumiere_index.idx_signals (key, day, source, value) SELECT k, $1::date, $2, v FROM unnest($3::text[], $4::real[]) AS x(k, v)
     ON CONFLICT (key, day, source) DO UPDATE SET value = EXCLUDED.value`,
    [yesterday, source, values.map((v) => v.key), values.map((v) => v.value)]);
}

try {
  await ensureSchema();

  // ---- 2. Actors, Music and Games lists (weekly) ----
  const { rows: [{ n }] } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM lumiere_index.idx_people WHERE active AND kind = 'games'`);
  if (refreshLists || n === 0) {
    try {
      const people: Person[] = fixture ? (await import("../tests/fixtures/index-people")).fixturePeople : await fetchPeople();
      console.log(`People: ${people.length} (${people.filter((p) => p.kind === "actors").length} actors, ${people.filter((p) => p.kind === "music").length} music)`);
      if (fixture || people.length >= 200) await saveItems(people.map((p) => ({ kind: p.kind, key: p.qid, name: p.name, slug: p.slug, title: p.title, links: p.links })), PEOPLE_KINDS, true);
      else problems.push("too few people");
    } catch (e) { problems.push("people list: " + (e as Error).message.slice(0, 80)); }
    try {
      const games: Game[] = fixture ? (await import("../tests/fixtures/index-people")).fixtureGames : await fetchGames();
      console.log(`Games: ${games.length}`);
      if (fixture || games.length >= 50) await saveItems(games.map((g) => ({ kind: "games" as const, key: g.qid, name: g.name, slug: g.slug, title: g.title, links: g.links, subtitle: g.subtitle, year: g.year, media: g.trailer ? { trailer: g.trailer } : null })), ["games"], true);
      else problems.push("too few games");
    } catch (e) { problems.push("games list: " + (e as Error).message.slice(0, 80)); }
  }

  // ---- 3a. Films and TV (daily): TMDB, or Wikidata and Wikipedia readers when there is no key ----
  for (const kind of ["films", "tv"] as const) {
    if (!fixture && !hasTmdbKey()) {
      try {
        const titles = await fetchScreen(kind);
        console.log(`${kind}: ${titles.length} titles from Wikidata (no TMDB key, so no posters)`);
        if (titles.length < 40) { problems.push(`${kind}: too few titles`); continue; }
        await saveItems(titles.map((t) => ({ kind, key: t.qid, name: t.name, slug: t.slug, title: t.title, links: t.links, subtitle: t.subtitle, year: t.year })), [kind], false);
        await db.query(`UPDATE lumiere_index.idx_people SET active = false WHERE kind = $1 AND (last_seen IS NULL OR last_seen < $2::date)`, [kind, addDays(yesterday, -21)]);
      } catch (e) { problems.push(`${kind}: ` + (e as Error).message.slice(0, 80)); }
      continue;
    }
    try {
      const titles: TmdbTitle[] = fixture ? (await import("../tests/fixtures/index-people")).fixtureTitles(kind) : await fetchTitles(kind);
      console.log(`${kind}: ${titles.length} titles from TMDB`);
      if (!fixture && titles.length < 40) { problems.push(`${kind}: too few titles`); continue; }
      const wd = titles.filter((t) => t.wikidata).map((t) => t.wikidata!);
      const wiki = fixture ? new Map(titles.filter((t) => t.wikidata).map((t) => [t.wikidata!, t.name])) : await enwikiTitles(wd).catch(() => new Map<string, string>());
      await saveItems(titles.map((t) => ({
        kind, key: t.key, name: t.name, slug: t.slug, title: (t.wikidata && wiki.get(t.wikidata)) || "", links: 0, subtitle: t.subtitle, year: t.year,
        overview: t.overview, ext: String(t.tmdbId), image: t.poster, credit: t.poster ? "TMDB" : null,
        page: `https://www.themoviedb.org/${kind === "films" ? "movie" : "tv"}/${t.tmdbId}`, media: t.media,
      })), [kind], false);
      await saveSignals("tmdb", titles.map((t) => ({ key: t.key, value: t.popularity })));
      await db.query(`UPDATE lumiere_index.idx_people SET active = false WHERE kind = $1 AND (last_seen IS NULL OR last_seen < $2::date)`, [kind, addDays(yesterday, -21)]);
    } catch (e) { problems.push(`${kind}: ` + (e as Error).message.slice(0, 80)); }
  }

  // ---- 3b. Books from Open Library (daily) ----
  try {
    const books: Book[] = fixture ? (await import("../tests/fixtures/index-people")).fixtureBooks : await trendingBooks();
    console.log(`Books: ${books.length} trending`);
    if (fixture || books.length >= 20) {
      if (!fixture) {
        // Check a title against the book's editions when it's new to us or no longer matches the address we gave it.
        const { rows: known } = await db.query<{ qid: string; slug: string }>(`SELECT qid, slug FROM lumiere_index.idx_people WHERE kind = 'books' AND qid = ANY($1)`, [books.map((b) => b.key)]);
        const slugs = new Map(known.map((k) => [k.qid, k.slug]));
        for (const b of books.filter((x) => !slugs.get(x.key)?.startsWith(slugify(x.name)))) {
          try {
            const name = await checkedTitle(b.olKey, b.name);
            if (name !== b.name) { console.log(`Book title corrected: "${b.name}" is "${name}"`); b.slug = b.slug.replace(slugify(b.name), slugify(name)); b.name = name; }
          } catch (e) { console.warn("Title check skipped:", (e as Error).message.slice(0, 80)); }
        }
      }
      await saveItems(books.map((b) => ({ kind: "books" as const, key: b.key, name: b.name, slug: b.slug, title: "", links: 0, subtitle: b.subtitle, year: b.year, ext: b.olKey, image: b.cover, credit: b.cover ? "Open Library" : null, page: `https://openlibrary.org/works/${b.olKey}` })), ["books"], false);
      await saveSignals("ol", books.map((b) => ({ key: b.key, value: b.points })));
      await db.query(`UPDATE lumiere_index.idx_people SET active = false WHERE kind = 'books' AND (last_seen IS NULL OR last_seen < $1::date)`, [addDays(yesterday, -21)]);
    } else problems.push("too few books");
  } catch (e) { problems.push("books: " + (e as Error).message.slice(0, 80)); }

  // ---- Photos for people and games (Wikimedia Commons, free licences) ----
  if (!fixture) {
    const { rows: need } = await db.query<{ qid: string }>(`SELECT DISTINCT qid FROM lumiere_index.idx_people
      WHERE active AND kind IN ('actors','music','games') AND (image_checked_at IS NULL OR image_checked_at < now() - interval '7 days')`);
    if (need.length) {
      try {
        const photos = await fetchPhotos(need.map((r) => r.qid));
        const by = new Map(photos.map((p) => [p.qid, p]));
        const ids = need.map((r) => r.qid);
        await db.query(`UPDATE lumiere_index.idx_people p SET image_url = x.u, image_credit = x.c, image_page = x.g, image_checked_at = now()
          FROM unnest($1::text[], $2::text[], $3::text[], $4::text[]) AS x(q, u, c, g) WHERE p.qid = x.q AND p.kind IN ('actors','music','games')`,
          [ids, ids.map((q) => by.get(q)?.url ?? null), ids.map((q) => by.get(q)?.credit ?? null), ids.map((q) => by.get(q)?.page ?? null)]);
        console.log(`Photos: ${photos.length} of ${need.length} have a freely licensed photo.`);
      } catch (e) { console.warn("Photos skipped:", (e as Error).message.slice(0, 80)); }
    }
  }

  // ---- 4. Wikipedia readers for everything with a Wikipedia page ----
  const { rows: tracked } = await db.query<{ qid: string; title: string; last: string | null }>(
    `SELECT DISTINCT ON (p.qid) p.qid, p.title, (SELECT to_char(max(day), 'YYYY-MM-DD') FROM lumiere_index.idx_views v WHERE v.qid = p.qid) AS last
     FROM lumiere_index.idx_people p WHERE p.active AND p.title <> '' ORDER BY p.qid`);
  const start = addDays(yesterday, -95);
  let fetched = 0, failed = 0;
  const todo = tracked.filter((t) => !t.last || t.last < yesterday);
  await pool(todo, fixture ? 1 : 3, async (t) => {
    const from = t.last && t.last >= start ? addDays(t.last, 1) : start;
    try {
      const items = fixture ? fakeViews(t.qid, from, yesterday) : await dailyViews(t.title, from, yesterday);
      if (items.length) await db.query(
        `INSERT INTO lumiere_index.idx_views (qid, day, views) SELECT $1, d::date, v FROM unnest($2::text[], $3::int[]) AS x(d, v)
         ON CONFLICT (qid, day) DO UPDATE SET views = EXCLUDED.views`, [t.qid, items.map((i) => i.day), items.map((i) => i.views)]);
      fetched++;
    } catch (e) { failed++; if (failed <= 5) console.warn((e as Error).message); }
  });
  console.log(`Wikipedia readers: ${fetched} updated, ${failed} failed, ${tracked.length - todo.length} already current.`);
  if (failed > todo.length / 3 && todo.length > 20) problems.push("many page-view failures");

  // ---- 5a. Weekly charts ----
  const thisWeek = weekOf(yesterday);
  for (const { key: kind, size } of KINDS) {
    // Wikipedia-only charts can be rebuilt for past weeks, so "last week" and "weeks on chart" work from day one.
    const backfill = kind === "actors" || kind === "music" || kind === "games" || (!fixture && !hasTmdbKey() && kind !== "books");
    const weeks = backfill ? Array.from({ length: 9 }, (_, i) => addDays(thisWeek, -7 * (8 - i))) : [thisWeek];
    for (const week of weeks) {
      if (week !== thisWeek) {
        const { rows: [{ c }] } = await db.query<{ c: number }>(`SELECT count(*)::int AS c FROM lumiere_index.idx_week WHERE week = $1 AND kind = $2`, [week, kind]);
        if (c > 0) continue; // past weeks are final once written
      }
      const end = week === thisWeek ? yesterday : addDays(week, 6);
      const from = addDays(end, -6);
      // The film "xXx" is left out: most of its Wikipedia traffic is not about the film.
      const { rows } = await db.query<{ key: string; wiki: string | null; tmdb: string | null; points: string | null }>(
        `SELECT p.qid AS key,
           (SELECT avg(v.views) FROM lumiere_index.idx_views v WHERE v.qid = p.qid AND v.day BETWEEN $2::date AND $3::date) AS wiki,
           (SELECT avg(s.value) FROM lumiere_index.idx_signals s WHERE s.key = p.qid AND s.source = 'tmdb' AND s.day BETWEEN $2::date AND $3::date) AS tmdb,
           (SELECT sum(s.value) FROM lumiere_index.idx_signals s WHERE s.key = p.qid AND s.source = 'ol' AND s.day BETWEEN $2::date AND $3::date) AS points
         FROM lumiere_index.idx_people p WHERE p.kind = $1 AND (p.active OR $4) AND lower(p.name) <> 'xxx'`, [kind, from, end, week !== thisWeek]);
      // A week is charted one way throughout: with TMDB popularity if we have it, else on readers alone.
      const byTmdb = (kind === "films" || kind === "tv") && rows.some((r) => r.tmdb != null);
      const sig: Signals[] = rows.map((r) => ({
        key: r.key,
        wiki: r.wiki != null ? Number(r.wiki) : undefined,
        tmdb: byTmdb && r.tmdb != null ? Number(r.tmdb) : undefined,
        points: kind === "books" ? (r.points != null ? Number(r.points) : undefined) : undefined,
      })).filter((s) => byTmdb ? s.tmdb != null : kind === "books" ? s.points != null : (s.wiki ?? 0) > 0);
      if (sig.length < 5) continue;
      const ranked = scoreChart(sig).slice(0, size);
      await db.query("BEGIN");
      await db.query(`DELETE FROM lumiere_index.idx_week WHERE week = $1 AND kind = $2`, [week, kind]);
      await db.query(`INSERT INTO lumiere_index.idx_week (week, kind, key, rank, score) SELECT $1::date, $2, k, r, s FROM unnest($3::text[], $4::int[], $5::real[]) AS x(k, r, s)`,
        [week, kind, ranked.map((r) => r.key), ranked.map((_, i) => i + 1), ranked.map((r) => r.score)]);
      await db.query("COMMIT");
      if (week === thisWeek) console.log(`Chart ${kind}, week of ${week}: ${ranked.length} ranked; #1 ${ranked[0]?.key}`);
    }
  }

  // ---- 5b. Monthly people charts (person pages and the fan-vote month) ----
  const thisMonth = monthOf(yesterday);
  for (const month of [addMonths(thisMonth, -1), thisMonth]) {
    const prev = addMonths(month, -1);
    for (const kind of PEOPLE_KINDS) {
      const { rows } = await db.query<{ qid: string; views: string; days: number; prev_views: string; prev_days: number }>(
        `SELECT p.qid,
           COALESCE(SUM(v.views) FILTER (WHERE to_char(v.day, 'YYYY-MM') = $2), 0) AS views,
           COUNT(v.day) FILTER (WHERE to_char(v.day, 'YYYY-MM') = $2)::int AS days,
           COALESCE(SUM(v.views) FILTER (WHERE to_char(v.day, 'YYYY-MM') = $3), 0) AS prev_views,
           COUNT(v.day) FILTER (WHERE to_char(v.day, 'YYYY-MM') = $3)::int AS prev_days
         FROM lumiere_index.idx_people p JOIN lumiere_index.idx_views v ON v.qid = p.qid
         WHERE p.kind = $1 AND p.active AND v.day >= ($3 || '-01')::date GROUP BY p.qid`, [kind, month, prev]);
      const data: MonthRow[] = rows.map((r) => ({ qid: r.qid, views: Number(r.views), days: r.days, prevViews: Number(r.prev_views), prevDays: r.prev_days }));
      if (!data.some((d) => d.days >= Math.min(3, daysInMonth(month)))) continue;
      const ranked = rankMonth(data, 200);
      await db.query("BEGIN");
      await db.query(`DELETE FROM lumiere_index.idx_month WHERE month = $1 AND kind = $2`, [month, kind]);
      if (ranked.length) await db.query(
        `INSERT INTO lumiere_index.idx_month (month, kind, qid, rank, views, days, prev_views, prev_days)
         SELECT $1, $2, q, r, v, d, pv, pd FROM unnest($3::text[], $4::int[], $5::int[], $6::int[], $7::int[], $8::int[]) AS x(q, r, v, d, pv, pd)`,
        [month, kind, ranked.map((r) => r.qid), ranked.map((r) => r.rank), ranked.map((r) => r.views), ranked.map((r) => r.days), ranked.map((r) => r.prevViews), ranked.map((r) => r.prevDays)]);
      await db.query("COMMIT");
    }
  }

  await db.query(`DELETE FROM lumiere_index.idx_views WHERE day < $1::date`, [addDays(yesterday, -400)]);
  await db.query(`DELETE FROM lumiere_index.idx_signals WHERE day < $1::date`, [addDays(yesterday, -400)]);
  if (problems.length) console.warn("Finished with problems: " + problems.join("; "));
  else console.log("Finished.");
  // Fail the run only if nothing could be charted at all.
  const { rows: [{ w }] } = await db.query<{ w: number }>(`SELECT count(*)::int AS w FROM lumiere_index.idx_week WHERE week = $1`, [thisWeek]);
  if (w === 0) { console.error("No charts were built this run."); process.exitCode = 1; }
} finally {
  await db.end();
}

// Local testing only: steady made-up numbers per item.
function fakeViews(key: string, from: string, to: string) {
  let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const base = 2000 + (h % 60000), out: { day: string; views: number }[] = [];
  for (let d = from, i = 0; d <= to; d = addDays(d, 1), i++) out.push({ day: d, views: Math.round(base * (1 + 0.4 * Math.sin((i + (h % 30)) / 6)) * (1 + i / 180)) });
  return out;
}
