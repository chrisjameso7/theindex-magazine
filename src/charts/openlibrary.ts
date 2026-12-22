// Books from Open Library's trending lists (open data, free). Covers from covers.openlibrary.org.
import { slugify } from "../people/core";

type Fetch = typeof fetch;
const UA = "TheIndexCharts/1.0 (https://lumiereindex.com; contact@lumiereindex.com)";

export type Book = { key: string; olKey: string; name: string; slug: string; year: number | null; subtitle: string; cover: string | null; points: number };

type Work = { key: string; title: string; author_name?: string[]; first_publish_year?: number; cover_i?: number };

/** Today's trending books. A book's points are 101 minus its position, so No. 1 scores 100. */
export async function trendingBooks(f: Fetch = fetch, limit = 100): Promise<Book[]> {
  const res = await f(`https://openlibrary.org/trending/daily.json?limit=${limit}`, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!res.ok) throw new Error(`Open Library ${res.status}`);
  const j = (await res.json()) as { works?: Work[] };
  const out: Book[] = []; const seen = new Set<string>();
  (j.works ?? []).forEach((w, i) => {
    const m = /^\/works\/(OL\d+W)$/.exec(w.key);
    if (!m || seen.has(m[1]) || !w.title) return;
    seen.add(m[1]);
    const author = w.author_name?.[0];
    const year = w.first_publish_year ?? null;
    out.push({
      key: `ol-${m[1]}`, olKey: m[1], name: w.title.slice(0, 200), slug: slugify(author ? `${w.title} ${author}` : w.title) || m[1].toLowerCase(),
      year, subtitle: [author ? `By ${author}${(w.author_name?.length ?? 0) > 1 ? " and others" : ""}` : null, year ? `First published ${year}` : null].filter(Boolean).join(" · "),
      cover: w.cover_i ? `https://covers.openlibrary.org/b/id/${w.cover_i}-M.jpg` : null,
      points: Math.max(1, 101 - (i + 1)),
    });
  });
  return out;
}
