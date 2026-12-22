import { test } from "node:test";
import assert from "node:assert/strict";
import { isWeek, movement, percentiles, scoreChart, weekLabel, weekOf, ITEM_KEY } from "../src/people/core";
import { toTitle } from "../src/charts/tmdb";
import { trendingBooks } from "../src/charts/openlibrary";

test("chart weeks start on Monday (UTC)", () => {
  assert.equal(weekOf("2026-12-22"), "2026-12-21"); // Tuesday
  assert.equal(weekOf("2026-12-21"), "2026-12-21"); // Monday
  assert.equal(weekOf("2026-12-27"), "2026-12-21"); // Sunday
  assert.equal(weekOf("2027-01-01"), "2026-12-28"); // across the year
  assert.ok(isWeek("2026-12-21"));
  assert.ok(!isWeek("2026-12-22"));
  assert.equal(weekLabel("2026-12-28"), "Dec 28 to Jan 3, 2027");
});

test("movement reads like Billboard", () => {
  assert.deepEqual(movement(3, 7, 4), { label: "▲4", tone: "up" });
  assert.deepEqual(movement(9, 2, 4), { label: "▼7", tone: "down" });
  assert.deepEqual(movement(5, 5, 4), { label: "=", tone: "same" });
  assert.equal(movement(1, null, 1).label, "New");
  assert.equal(movement(12, null, 6).label, "Re-entry");
});

test("percentiles share ties and stay between 0 and 1", () => {
  assert.deepEqual(percentiles([10, 20, 30]), [0, 0.5, 1]);
  assert.deepEqual(percentiles([5, 5, 9]), [0.25, 0.25, 1]);
  assert.deepEqual(percentiles([7]), [1]);
});

test("films blend TMDB 60/40 with Wikipedia; no Wikipedia page means TMDB alone", () => {
  const ranked = scoreChart([
    { key: "a", tmdb: 100, wiki: 10 },
    { key: "b", tmdb: 50, wiki: 1000 },
    { key: "c", tmdb: 10 },
  ]);
  const s = Object.fromEntries(ranked.map((r) => [r.key, r.score]));
  assert.equal(s.a, 0.6 * 1 + 0.4 * 0.5);
  assert.equal(s.b, 0.6 * 0.5 + 0.4 * 1);
  assert.equal(s.c, 0);
  assert.equal(ranked[0].key, "a");
  const books = scoreChart([{ key: "x", points: 40 }, { key: "y", points: 100 }]);
  assert.equal(books[0].key, "y");
});

test("item keys accept Wikidata, TMDB and Open Library ids only", () => {
  for (const k of ["Q42", "tmdb-m550", "tmdb-t1399", "ol-OL27448W"]) assert.ok(ITEM_KEY.test(k), k);
  for (const k of ["", "Q42'; drop", "a/b", "x".repeat(41)]) assert.ok(!ITEM_KEY.test(k), k);
});

test("TMDB details become a chart title with credits and a poster", () => {
  const t = toTitle("films", {
    id: 550, title: "Fight Club", release_date: "1999-10-15", overview: "An insomniac…", popularity: 61.4,
    poster_path: "/abc.jpg", external_ids: { wikidata_id: "Q190050" },
    credits: { cast: [{ name: "Brad Pitt" }, { name: "Edward Norton" }, { name: "Helena Bonham Carter" }, { name: "Meat Loaf" }], crew: [{ job: "Director", name: "David Fincher" }] },
  } as never);
  assert.ok(t);
  assert.equal(t!.key, "Q190050");
  assert.equal(t!.year, 1999);
  assert.equal(t!.poster, "https://image.tmdb.org/t/p/w342/abc.jpg");
  assert.match(t!.subtitle, /Directed by David Fincher/);
  assert.match(t!.subtitle, /Brad Pitt, Edward Norton, Helena Bonham Carter$/);
  const show = toTitle("tv", { id: 1399, name: "Some Show", first_air_date: "2011-04-17", popularity: 9, external_ids: {}, credits: { cast: [], crew: [] } } as never);
  assert.equal(show!.key, "tmdb-t1399");
});

test("Open Library trending: positions become points, covers become URLs", async () => {
  const fake = (async () => new Response(JSON.stringify({ works: [
    { key: "/works/OL1W", title: "First Book", author_name: ["A. Writer", "B. Writer"], first_publish_year: 2024, cover_i: 99 },
    { key: "/authors/OL9A", title: "Not a work" },
    { key: "/works/OL1W", title: "Duplicate" },
    { key: "/works/OL2W", title: "Second Book" },
  ] }))) as unknown as typeof fetch;
  const books = await trendingBooks(fake);
  assert.equal(books.length, 2);
  assert.equal(books[0].key, "ol-OL1W");
  assert.equal(books[0].points, 100);
  assert.equal(books[0].cover, "https://covers.openlibrary.org/b/id/99-M.jpg");
  assert.equal(books[0].subtitle, "By A. Writer and others · First published 2024");
  assert.equal(books[1].cover, null);
});

test("trailer pick: official English trailers beat teasers and clips", async () => {
  const { pickTrailer } = await import("../src/charts/tmdb");
  assert.equal(pickTrailer([
    { key: "clip1234567", site: "YouTube", type: "Clip" },
    { key: "teaser12345", site: "YouTube", type: "Teaser", official: true },
    { key: "trailerFR12", site: "YouTube", type: "Trailer", official: true, iso_639_1: "fr" },
    { key: "trailerEN12", site: "YouTube", type: "Trailer", official: true, iso_639_1: "en" },
    { key: "vimeo123456", site: "Vimeo", type: "Trailer", official: true },
  ]), "trailerEN12");
  assert.equal(pickTrailer([]), null);
});

test("movers: biggest climber, best debut and longest run, never the same entry twice", async () => {
  const { pickMovers } = await import("../src/people/core");
  const r = (kind: "films" | "music", key: string, rank: number, lastWeek: number | null, weeks: number) => ({ kind, key, rank, lastWeek, weeks, size: kind === "films" ? 50 : 100 });
  const m = pickMovers([r("films", "a", 2, 20, 5), r("music", "b", 1, 3, 12), r("films", "c", 4, null, 1), r("music", "d", 30, null, 1), r("films", "e", 9, 10, 3)]);
  assert.deepEqual(m.map((x) => [x.tag, x.row.key, x.stat]), [["Biggest climber", "a", "▲18"], ["Hottest debut", "c", "New at 4"], ["Longest run", "b", "12 weeks"], ["Also climbing", "e", "▲1"]]);
});
