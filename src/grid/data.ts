import "server-only";
import { sql } from "@payloadcms/db-postgres";
import { getCMS } from "@/lib/cms";
import { daysBetween, gridDay, isDay, type Clue } from "./core";

async function q<T>(query: ReturnType<typeof sql>): Promise<T[]> {
  const cms = await getCMS();
  const res = (await cms.db.drizzle.execute(query)) as unknown as { rows: T[] };
  return res.rows;
}

export type PublicPuzzle = { day: string; number: number; rows: Clue[]; cols: Clue[] };

/** First live day; puzzle numbers count from it. */
async function firstDay(): Promise<string | null> {
  const r = await q<{ d: string | null }>(sql`SELECT to_char(min(day), 'YYYY-MM-DD') AS d FROM lumiere_index.grid_puzzles WHERE status = 'live'`);
  return r[0]?.d ?? null;
}

/** A puzzle without its answers. Only today or earlier. */
export async function getPuzzle(day = gridDay()): Promise<PublicPuzzle | null> {
  if (!isDay(day) || day > gridDay()) return null;
  try {
    const r = await q<{ rows: Clue[]; cols: Clue[] }>(sql`SELECT rows, cols FROM lumiere_index.grid_puzzles WHERE day = ${day}::date AND status = 'live'`);
    if (!r[0]) return null;
    const first = (await firstDay()) ?? day;
    return { day, number: daysBetween(first, day) + 1, rows: r[0].rows, cols: r[0].cols };
  } catch {
    return null;
  }
}

export async function filmList(): Promise<string> {
  const r = await q<{ value: string }>(sql`SELECT value FROM lumiere_index.grid_meta WHERE key = 'films'`);
  return r[0]?.value ?? "[]";
}

/** Check one answer. Correct answers are counted, and the reply says what share of players picked the same film. */
export async function checkGuess(day: string, cell: number, film: string): Promise<{ ok: boolean; pct?: number }> {
  if (!isDay(day) || day > gridDay() || !Number.isInteger(cell) || cell < 0 || cell > 8 || !/^[A-Za-z0-9-]{1,80}$/.test(film)) return { ok: false };
  const hit = await q<{ ok: boolean }>(sql`SELECT (cells -> ${cell}::int) ? ${film} AS ok FROM lumiere_index.grid_puzzles WHERE day = ${day}::date AND status = 'live'`);
  if (!hit[0]?.ok) return { ok: false };
  const r = await q<{ n: number; total: number }>(sql`
    WITH up AS (
      INSERT INTO lumiere_index.grid_picks (day, cell, film_id, n) VALUES (${day}::date, ${cell}, ${film}, 1)
      ON CONFLICT (day, cell, film_id) DO UPDATE SET n = lumiere_index.grid_picks.n + 1
      RETURNING n
    ), tot AS (
      SELECT COALESCE(SUM(n), 0)::int AS s FROM lumiere_index.grid_picks WHERE day = ${day}::date AND cell = ${cell}
    ), d AS (
      INSERT INTO lumiere_index.grid_days (day, correct_total) VALUES (${day}::date, 1)
      ON CONFLICT (day) DO UPDATE SET correct_total = lumiere_index.grid_days.correct_total + 1
    )
    SELECT (SELECT n FROM up) AS n, (SELECT s FROM tot) + 1 AS total`);
  const { n, total } = r[0];
  return { ok: true, pct: Math.max(1, Math.round((n / Math.max(1, total)) * 100)) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Play counts for the 30-day decision: starts (with returning players), finishes, shares. */
export async function recordEvent(day: string, type: string, pid: string) {
  if (!isDay(day) || day > gridDay() || !UUID.test(pid)) return;
  if (type === "start") {
    await q(sql`
      WITH play AS (
        INSERT INTO lumiere_index.grid_plays (pid, day) VALUES (${pid}::uuid, ${day}::date) ON CONFLICT DO NOTHING RETURNING 1
      ), p AS (
        INSERT INTO lumiere_index.grid_players (pid, first_day, last_day, days)
        SELECT ${pid}::uuid, ${day}::date, ${day}::date, 1 WHERE EXISTS (SELECT 1 FROM play)
        ON CONFLICT (pid) DO UPDATE SET last_day = GREATEST(lumiere_index.grid_players.last_day, EXCLUDED.last_day),
          days = lumiere_index.grid_players.days + 1
      )
      INSERT INTO lumiere_index.grid_days (day, starts) SELECT ${day}::date, 1 WHERE EXISTS (SELECT 1 FROM play)
      ON CONFLICT (day) DO UPDATE SET starts = lumiere_index.grid_days.starts + 1`);
  } else if (type === "finish" || type === "share") {
    const col = type === "finish" ? sql.raw("finishes") : sql.raw("shares");
    await q(sql`INSERT INTO lumiere_index.grid_days (day, ${col}) VALUES (${day}::date, 1)
      ON CONFLICT (day) DO UPDATE SET ${col} = lumiere_index.grid_days.${col} + 1`);
  }
}

export type CellStats = { answers: { id: string; title: string; year: number; n: number }[]; total: number };

/** Everything the answers page shows for a finished day. */
export async function dayAnswers(day: string) {
  if (!isDay(day) || day >= gridDay()) return null;
  const p = await q<{ rows: Clue[]; cols: Clue[]; cells: string[][] }>(sql`SELECT rows, cols, cells FROM lumiere_index.grid_puzzles WHERE day = ${day}::date AND status = 'live'`);
  if (!p[0]) return null;
  const films = await q<{ id: string; title: string; year: number }>(sql`SELECT f.id, f.title, f.year FROM lumiere_index.grid_films f
    WHERE f.id IN (SELECT jsonb_array_elements_text(c) FROM lumiere_index.grid_puzzles p, jsonb_array_elements(p.cells) c WHERE p.day = ${day}::date)`);
  const picks = await q<{ cell: number; film_id: string; n: number }>(sql`SELECT cell, film_id, n FROM lumiere_index.grid_picks WHERE day = ${day}::date`);
  const stats = await q<{ starts: number; finishes: number }>(sql`SELECT starts, finishes FROM lumiere_index.grid_days WHERE day = ${day}::date`);
  const byId = new Map(films.map((f) => [f.id, f]));
  const cells: CellStats[] = p[0].cells.map((cell, i) => {
    const counts = new Map(picks.filter((x) => x.cell === i).map((x) => [x.film_id, x.n]));
    const answers = cell.map((id) => ({ id, title: byId.get(id)?.title ?? id, year: byId.get(id)?.year ?? 0, n: counts.get(id) ?? 0 }))
      .sort((a, b) => b.n - a.n);
    return { answers, total: answers.reduce((s, a) => s + a.n, 0) };
  });
  const first = (await firstDay()) ?? day;
  return { day, number: daysBetween(first, day) + 1, rows: p[0].rows, cols: p[0].cols, cells, players: stats[0]?.starts ?? 0, finished: stats[0]?.finishes ?? 0 };
}

export async function pastDays(limit = 60) {
  try {
    const r = await q<{ day: string; rows: Clue[]; cols: Clue[] }>(sql`SELECT to_char(day, 'YYYY-MM-DD') AS day, rows, cols FROM lumiere_index.grid_puzzles
      WHERE status = 'live' AND day < ${gridDay()}::date ORDER BY day DESC LIMIT ${limit}`);
    const first = (await firstDay()) ?? gridDay();
    return r.map((x) => ({ ...x, number: daysBetween(first, x.day) + 1 }));
  } catch {
    return [];
  }
}
