/**
 * Call It daily data job.
 *
 * Reads every active artist, fetches today's YouTube, Wikipedia and Last.fm
 * numbers, and saves one snapshot per artist per day (re-running the same day
 * overwrites that day's row). Runs from GitHub Actions on a schedule.
 *
 * Needs: CALL_IT_DATABASE_URL (a login that can write artist_snapshots),
 * YOUTUBE_API_KEY and LASTFM_API_KEY. A missing key just skips that source.
 */
import pg from "pg";
import { findWikipediaTitle, readAll, type TrackedArtist } from "../src/call-it/sources";

const url = process.env.CALL_IT_DATABASE_URL?.trim();
if (!url) {
  console.error("CALL_IT_DATABASE_URL is not set.");
  process.exit(1);
}
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const client = new pg.Client({
  connectionString: url,
  // Supabase's pooler presents its own CA; encrypt without pinning it.
  ssl: local ? undefined : { rejectUnauthorized: false },
});

const today = new Date();
const takenOn = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

await client.connect();
try {
  const { rows } = await client.query<TrackedArtist & { name: string }>(
    `SELECT id, name, youtube_channel_id AS "youtubeChannelId", wikipedia_title AS "wikipediaTitle",
            lastfm_name AS "lastfmName"
       FROM lumiere_index.artists WHERE status = 'active' ORDER BY id`,
  );
  // Fill in missing Wikipedia articles where one clearly exists.
  let found = 0;
  for (const a of rows.filter((r) => !r.wikipediaTitle)) {
    const title = await findWikipediaTitle(a.name);
    if (!title) continue;
    await client.query(
      `UPDATE lumiere_index.artists SET wikipedia_title = $1, updated_at = now() WHERE id = $2 AND wikipedia_title IS NULL`,
      [title, a.id],
    );
    a.wikipediaTitle = title;
    found++;
  }
  if (found) console.log(`Found Wikipedia articles for ${found} artists.`);
  console.log(`Tracking ${rows.length} active artists.`);
  const readings = await readAll(rows, {
    youtube: process.env.YOUTUBE_API_KEY?.trim(),
    lastfm: process.env.LASTFM_API_KEY?.trim(),
  }, today);

  let saved = 0;
  let empty = 0;
  for (const [artistId, r] of readings) {
    if (r.ytViews === null && r.ytSubs === null && r.wikiViews7d === null && r.lastfmListeners === null) {
      empty++;
      continue;
    }
    await client.query(
      `INSERT INTO lumiere_index.artist_snapshots
         (artist_id, taken_on, yt_views, yt_subs, wiki_views7d, lastfm_listeners)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (artist_id, taken_on) DO UPDATE SET
         yt_views = EXCLUDED.yt_views, yt_subs = EXCLUDED.yt_subs,
         wiki_views7d = EXCLUDED.wiki_views7d, lastfm_listeners = EXCLUDED.lastfm_listeners,
         updated_at = now()`,
      [artistId, takenOn.toISOString(), r.ytViews, r.ytSubs, r.wikiViews7d, r.lastfmListeners],
    );
    saved++;
  }
  console.log(`Saved ${saved} snapshots for ${takenOn.toISOString().slice(0, 10)}. ${empty} artists returned no data.`);
  if (rows.length && saved === 0) process.exitCode = 1; // every source failed: make the run go red
} finally {
  await client.end();
}
