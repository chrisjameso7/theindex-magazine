import { readFile } from "node:fs/promises";
import path from "node:path";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { ImageResponse } from "next/og";
import { isKind, isWeek, KINDS } from "@/people/core";
import { chartWeeks, hub, latestWeek, weekChart } from "@/people/data";
import { chartCard, isSize, onesCard, SIZES } from "@/share/card";

// Share cards: /share/<films|tv|books|games|actors|music|number-ones>/<post|story|wide>
export const dynamic = "force-dynamic";

/** Raise this when the cards are redesigned, so old drawings kept at the edge are not served. */
const DESIGN = "2";

const FONTS = [
  { file: "instrument-serif-latin-400-normal.ttf", name: "Serif", weight: 400, style: "normal" },
  { file: "instrument-serif-latin-400-italic.ttf", name: "Serif", weight: 400, style: "italic" },
  { file: "inter-tight-latin-600-normal.ttf", name: "Sans", weight: 600, style: "normal" },
  { file: "inter-tight-latin-700-normal.ttf", name: "Sans", weight: 700, style: "normal" },
] as const;

async function readFont(file: string, base: string): Promise<ArrayBuffer> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const assets = (env as { ASSETS?: { fetch: typeof fetch } }).ASSETS;
    const res = await assets?.fetch(new URL(`/fonts/${file}`, base));
    if (res?.ok) return await res.arrayBuffer();
  } catch { /* not on Cloudflare: read it from disk */ }
  const b = await readFile(path.join(process.cwd(), "public/fonts", file));
  return new Uint8Array(b).buffer;
}
let fonts: Promise<{ name: string; weight: 400 | 600 | 700; style: "normal" | "italic"; data: ArrayBuffer }[]> | null = null;
const loadFonts = (base: string) =>
  (fonts ??= Promise.all(FONTS.map(async ({ file, ...f }) => ({ ...f, data: await readFont(file, base) }))).catch((e) => { fonts = null; throw e; }));

const PICTURE_HOSTS = ["upload.wikimedia.org", "covers.openlibrary.org", "image.tmdb.org"];
/** A picture as a data URI, or null: a card without a picture is still a good card. */
async function picture(src: string | null, large = false): Promise<string | null> {
  if (!src) return null;
  try {
    const url = new URL(src);
    if (url.protocol !== "https:" || !PICTURE_HOSTS.includes(url.hostname)) return null;
    if (large && url.hostname === "covers.openlibrary.org") url.pathname = url.pathname.replace(/-M\.jpg$/, "-L.jpg");
    const res = await fetch(url, { headers: { "User-Agent": "TheIndexCharts/1.0 (https://lumiereindex.com; contact@lumiereindex.com)" }, signal: AbortSignal.timeout(6000) });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !["image/jpeg", "image/png"].includes(type)) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    return bytes.length > 0 && bytes.length < 4_000_000 ? `data:${type};base64,${bytes.toString("base64")}` : null;
  } catch { return null; }
}

const missing = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

async function draw(card: string, size: string, url: URL): Promise<Response> {
  if (!isSize(size)) return missing();
  const { width, height, top } = SIZES[size];
  let jsx: React.ReactElement;
  if (card === "number-ones") {
    const [charts, week] = await Promise.all([hub(1), latestWeek()]);
    const ones = await Promise.all(charts.filter((c) => c.rows[0] && c.week === week).map(async (c) => ({
      kind: c.kind, name: c.rows[0].name, picture: await picture(c.rows[0].image, true), credit: c.rows[0].credit,
    })));
    if (!week || !ones.length) return missing();
    jsx = onesCard({ week, ones }, size);
  } else {
    if (!isKind(card)) return missing();
    const asked = url.searchParams.get("week");
    const week = asked ? (isWeek(asked) && (await chartWeeks(card)).includes(asked) ? asked : null) : await latestWeek(card);
    if (!week) return missing();
    const { rows } = await weekChart(card, week, top);
    if (!rows.length) return missing();
    const pictured = await Promise.all(rows.map(async (r, i) => ({ name: r.name, rank: r.rank, lastWeek: r.lastWeek, weeks: r.weeks, credit: r.credit, picture: await picture(r.image, i === 0) })));
    jsx = chartCard({ kind: card, week, rows: pictured }, size);
  }
  const image = new ImageResponse(jsx, { width, height, fonts: await loadFonts(url.origin) });
  const body = await image.arrayBuffer(); // finish drawing first, so a failure is an error and not a broken picture
  return new Response(body, {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Disposition": `inline; filename="the-index-${card}-${size}.png"` },
  });
}

export async function GET(request: Request, { params }: { params: Promise<{ card: string; size: string }> }) {
  const { card, size } = await params;
  if (card !== "number-ones" && !KINDS.some((k) => k.key === card)) return missing();
  const url = new URL(request.url);
  // Drawing a card takes real work, so keep each one at the edge for an hour. Only `week` and `v` are part of its address.
  const key = new URL(`/share/${card}/${size}?d=${DESIGN}`, url.origin);
  for (const p of ["week", "v"]) { const v = url.searchParams.get(p); if (v && /^[\d-]{1,10}$/.test(v)) key.searchParams.set(p, v); }
  const edge = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  try { const hit = await edge?.match(key.href); if (hit) return new Response(hit.body, hit); } catch { /* cache is optional */ }
  const res = await draw(card, size, url);
  if (res.ok) try { await edge?.put(key.href, res.clone()); } catch { /* cache is optional */ }
  return res;
}
