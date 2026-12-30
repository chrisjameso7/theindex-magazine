/**
 * Draws this week's share cards and stores them as finished pictures in lumiere_index.idx_cards.
 * Runs after index-refresh. Drawing happens here, never on the website: it needs far more
 * processor time than a Cloudflare Worker is allowed, and going over takes the whole site down.
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import React, { type ReactElement } from "react";
import pg from "pg";
import sharp from "sharp";
import { KINDS } from "../src/people/core";
import { chartCard, onesCard, SIZES, type CardRow, type Size } from "../src/share/card";

(globalThis as { React?: typeof React }).React = React; // tsx compiles JSX to React.createElement
const { ImageResponse } = createRequire(import.meta.url)("next/og") as typeof import("next/og");

const url = (process.env.GRID_DATABASE_URL || process.env.CALL_IT_DATABASE_URL)?.trim();
if (!url) { console.error("Database URL is not set."); process.exit(1); }
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const db = new pg.Client({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: false } });
await db.connect();

const font = async (file: string, name: string, weight: 400 | 600 | 700, style: "normal" | "italic") =>
  ({ name, weight, style, data: await readFile(new URL(`../src/share/fonts/${file}.ttf`, import.meta.url)) });
const fonts = await Promise.all([
  font("instrument-serif-latin-400-normal", "Serif", 400, "normal"),
  font("instrument-serif-latin-400-italic", "Serif", 400, "italic"),
  font("inter-tight-latin-600-normal", "Sans", 600, "normal"),
  font("inter-tight-latin-700-normal", "Sans", 700, "normal"),
]);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const HOSTS = ["upload.wikimedia.org", "thumb.wikimedia.org", "covers.openlibrary.org", "image.tmdb.org"];
const pictures = new Map<string, string | null>();
let missed = 0;
/** A picture as a small JPEG data URI, or null: a card without a picture is still a good card. */
async function picture(src: string | null): Promise<string | null> {
  if (!src) return null;
  if (pictures.has(src)) return pictures.get(src)!;
  let out: string | null = null, why = "";
  try {
    const u = new URL(src);
    if (u.protocol !== "https:" || !HOSTS.includes(u.hostname)) throw new Error("not an allowed host");
    if (u.hostname === "covers.openlibrary.org") u.pathname = u.pathname.replace(/-M\.jpg$/, "-L.jpg");
    for (let attempt = 0; attempt < 4 && !out; attempt++) {
      if (attempt) await wait(3000 * attempt);
      const res = await fetch(u, { headers: { "User-Agent": "TheIndexCharts/1.0 (https://lumiereindex.com; contact@lumiereindex.com)" }, signal: AbortSignal.timeout(20000) });
      why = String(res.status);
      if (res.status === 404) break;
      if (!res.ok) continue;
      const jpeg = await sharp(Buffer.from(await res.arrayBuffer())).resize({ width: 660, height: 990, fit: "inside", withoutEnlargement: true }).flatten({ background: "#fff" }).jpeg({ quality: 88 }).toBuffer();
      out = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
    }
    await wait(200);
  } catch (e) { why = (e as Error).message.slice(0, 80); }
  if (!out) { missed++; if (missed <= 8) console.warn(`No picture (${why}): ${src}`); }
  pictures.set(src, out);
  return out;
}

try {
  await db.query(`
    CREATE TABLE IF NOT EXISTS lumiere_index.idx_cards (
      week date NOT NULL, card text NOT NULL, size text NOT NULL, image bytea NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (week, card, size));
    ALTER TABLE lumiere_index.idx_cards ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON lumiere_index.idx_cards FROM PUBLIC;
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON lumiere_index.idx_cards FROM anon; END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON lumiere_index.idx_cards FROM authenticated; END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lumiere_runtime') THEN
        GRANT SELECT ON lumiere_index.idx_cards TO lumiere_runtime;
        DROP POLICY IF EXISTS runtime_read ON lumiere_index.idx_cards;
        CREATE POLICY runtime_read ON lumiere_index.idx_cards FOR SELECT TO lumiere_runtime USING (true);
      END IF;
    END $$;`);

  const { rows: [{ week }] } = await db.query<{ week: string | null }>(`SELECT to_char(max(week), 'YYYY-MM-DD') AS week FROM lumiere_index.idx_week`);
  if (!week) throw new Error("No charts to draw yet.");

  let bytes = 0, drawn = 0;
  const save = async (card: string, size: Size, jsx: ReactElement) => {
    const { width, height } = SIZES[size];
    const png = Buffer.from(await new ImageResponse(jsx, { width, height, fonts }).arrayBuffer());
    const image = await sharp(png).jpeg({ quality: 90, chromaSubsampling: "4:4:4" }).toBuffer();
    await db.query(`INSERT INTO lumiere_index.idx_cards (week, card, size, image) VALUES ($1::date, $2, $3, $4)
      ON CONFLICT (week, card, size) DO UPDATE SET image = EXCLUDED.image, updated_at = now()`, [week, card, size, image]);
    bytes += image.length; drawn++;
  };
  const sizes = Object.keys(SIZES) as Size[];

  const ones: Parameters<typeof onesCard>[0]["ones"] = [];
  for (const { key: kind } of KINDS) {
    const { rows } = await db.query<{ name: string; rank: number; last_week: number | null; weeks: number; image_url: string | null; image_credit: string | null }>(
      `SELECT p.name, w.rank, p.image_url, p.image_credit,
         (SELECT l.rank FROM lumiere_index.idx_week l WHERE l.kind = w.kind AND l.key = w.key AND l.week = w.week - 7) AS last_week,
         (SELECT count(*)::int FROM lumiere_index.idx_week h WHERE h.kind = w.kind AND h.key = w.key AND h.week <= w.week) AS weeks
       FROM lumiere_index.idx_week w JOIN lumiere_index.idx_people p ON p.kind = w.kind AND p.qid = w.key
       WHERE w.kind = $1 AND w.week = $2::date AND w.rank <= 10 ORDER BY w.rank`, [kind, week]);
    if (!rows.length) { console.warn(`No ${kind} chart this week.`); continue; }
    const all: CardRow[] = [];
    for (const r of rows) all.push({ name: r.name, rank: r.rank, lastWeek: r.last_week, weeks: r.weeks, credit: r.image_credit, picture: await picture(r.image_url) });
    ones.push({ kind, name: all[0].name, picture: all[0].picture, credit: all[0].credit });
    for (const size of sizes) await save(kind, size, chartCard({ kind, week, rows: all.slice(0, SIZES[size].top) }, size));
    console.log(`Cards ${kind}: ${all.filter((r) => r.picture).length} of ${all.length} pictures`);
  }
  if (ones.length) for (const size of sizes) await save("number-ones", size, onesCard({ week, ones }, size));

  await db.query(`DELETE FROM lumiere_index.idx_cards WHERE week < $1::date - 84`, [week]); // twelve weeks is plenty
  console.log(`Drew ${drawn} cards for the week of ${week}, ${Math.round(bytes / 1024)} KB.`);
} finally {
  await db.end();
}
