/**
 * The Grid weekly build.
 *
 * 1. Pulls popular films with their cast and directors from Wikidata.
 * 2. Saves the films and the search list the game uses.
 * 3. Generates puzzles for every missing day from today up to 45 days ahead.
 *    Days that already have a puzzle are never changed.
 *
 * Needs: GRID_DATABASE_URL (or CALL_IT_DATABASE_URL). Runs from GitHub Actions.
 * Set GRID_FIXTURE=1 to use the small built-in film list instead of Wikidata (local testing).
 */
import pg from "pg";
import { addDays, buildIndex, clueKey, generatePuzzle, gridDay, type Credit, type Film } from "../src/grid/core";
import { fetchCredits, fetchFilms, fetchNames } from "../src/grid/wikidata";

const url = (process.env.GRID_DATABASE_URL || process.env.CALL_IT_DATABASE_URL)?.trim();
if (!url) { console.error("GRID_DATABASE_URL is not set."); process.exit(1); }
const AHEAD = Number(process.env.GRID_DAYS_AHEAD || 45);
const fixture = process.env.GRID_FIXTURE === "1";
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const client = new pg.Client({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: false } });

let films: Film[]; let credits: Credit[];
if (fixture) {
  ({ fixtureFilms: films, fixtureCredits: credits } = await import("../tests/fixtures/grid-films"));
} else {
  films = await fetchFilms(Number(process.env.GRID_MIN_LINKS || 30));
  console.log(`Wikidata: ${films.length} films`);
  if (films.length < 500) { console.error("Too few films came back; stopping so nothing is overwritten."); process.exit(1); }
  const got = await fetchCredits(films.map((f) => f.id));
  console.log(`Wikidata: ${got.length} credits (${got.skipped?.length ?? 0} films skipped)`);
  if ((got.skipped?.length ?? 0) > films.length / 4) { console.error("Too many films without credits; stopping."); process.exit(1); }
  // Only people with enough films can become clues, so only they need names.
  const count = new Map<string, number>();
  for (const c of got) count.set(c.role + c.person, (count.get(c.role + c.person) ?? 0) + 1);
  const keep = got.filter((c) => (count.get(c.role + c.person) ?? 0) >= 5);
  const names = await fetchNames([...new Set(keep.map((c) => c.person))]);
  credits = keep.filter((c) => names.has(c.person)).map((c) => ({ ...c, name: names.get(c.person)! }));
  console.log(`Wikidata: ${names.size} named people, ${credits.length} credits kept`);
  if (names.size < 100) { console.error("Too few names came back; stopping."); process.exit(1); }
}
const pools = fixture ? { minFilms: 4, actors: 60, directors: 20, minAnswers: 2 } : {};

await client.connect();
try {
  // Films (upsert in chunks)
  for (let i = 0; i < films.length; i += 1000) {
    const c = films.slice(i, i + 1000);
    await client.query(
      `INSERT INTO lumiere_index.grid_films (id, title, year, pop)
       SELECT * FROM unnest($1::text[], $2::text[], $3::int[], $4::int[])
       ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, year = EXCLUDED.year, pop = EXCLUDED.pop, updated_at = now()`,
      [c.map((f) => f.id), c.map((f) => f.title), c.map((f) => f.year), c.map((f) => f.pop)],
    );
  }
  // The search list every player downloads once: [id, title, year, popularity]
  const list = [...films].sort((a, b) => b.pop - a.pop).map((f) => [f.id, f.title, f.year, f.pop]);
  await client.query(
    `INSERT INTO lumiere_index.grid_meta (key, value) VALUES ('films', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify(list)],
  );

  const index = buildIndex(films, credits);
  const start = gridDay();
  const { rows: existing } = await client.query<{ day: string; rows: unknown[]; cols: unknown[] }>(
    `SELECT to_char(day, 'YYYY-MM-DD') AS day, rows, cols FROM lumiere_index.grid_puzzles WHERE day >= $1::date - 7 ORDER BY day`, [start]);
  const have = new Map(existing.map((r) => [r.day, r]));
  let made = 0, failed = 0;
  for (let d = 0; d <= AHEAD; d++) {
    const day = addDays(start, d);
    if (have.has(day)) continue;
    // No clue from the previous 7 days repeats.
    const recent = new Set<string>();
    for (let k = 1; k <= 7; k++) {
      const p = have.get(addDays(day, -k));
      if (p) for (const c of [...(p.rows as never[]), ...(p.cols as never[])]) recent.add(clueKey(c));
    }
    // Strict first; if nothing fits, allow recent clues back, then 2-answer cells.
    const puzzle = generatePuzzle(day, index, recent, pools)
      ?? generatePuzzle(day, index, new Set(), pools)
      ?? generatePuzzle(day, index, new Set(), { ...pools, minAnswers: 2 });
    if (!puzzle) { failed++; console.warn(`No grid fits ${day}`); continue; }
    await client.query(
      `INSERT INTO lumiere_index.grid_puzzles (day, rows, cols, cells) VALUES ($1, $2, $3, $4) ON CONFLICT (day) DO NOTHING`,
      [day, JSON.stringify(puzzle.rows), JSON.stringify(puzzle.cols), JSON.stringify(puzzle.cells)],
    );
    have.set(day, { day, rows: puzzle.rows, cols: puzzle.cols });
    made++;
  }
  console.log(`Puzzles: ${made} new, ${failed} days with no fit, ${have.size} on file from ${addDays(start, -7)}.`);
  if (failed > AHEAD / 2) process.exit(1);
} finally {
  await client.end();
}
