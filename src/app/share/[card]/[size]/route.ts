import { isKind, isWeek } from "@/people/core";
import { shareCard } from "@/people/data";

// Share cards: /share/<films|tv|books|games|actors|music|number-ones>/<post|story|wide>?week=YYYY-MM-DD
// The daily job draws them (scripts/draw-cards.mts). Never draw one here: it takes more than a
// Worker is allowed, and going over the limit takes the whole site down.
export const dynamic = "force-dynamic";
const SIZES = ["post", "story", "wide"];

export async function GET(request: Request, { params }: { params: Promise<{ card: string; size: string }> }) {
  const { card, size } = await params;
  if ((card !== "number-ones" && !isKind(card)) || !SIZES.includes(size)) return new Response("Not found", { status: 404 });
  const url = new URL(request.url);
  const asked = url.searchParams.get("week"), v = url.searchParams.get("v");
  const week = asked && isWeek(asked) ? asked : null;

  // One copy per address stays at the edge; only a tidy `week` and `v` count as part of the address.
  const key = new URL(`/share/${card}/${size}`, url.origin);
  if (week) key.searchParams.set("week", week);
  if (v && /^\d{1,13}$/.test(v)) key.searchParams.set("v", v);
  const edge = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  try { const hit = await edge?.match(key.href); if (hit) return new Response(hit.body, hit); } catch { /* cache is optional */ }

  const image = await shareCard(card, size, week);
  // Link previews still need a picture when there's no card for that week.
  if (!image) return new Response(null, { status: 302, headers: { Location: "/brand/og.png", "Cache-Control": "public, max-age=300" } });
  const res = new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
  try { await edge?.put(key.href, res.clone()); } catch { /* cache is optional */ }
  return res;
}
