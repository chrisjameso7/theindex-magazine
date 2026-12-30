import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, answersFor, buildIndex, clueKey, daysBetween, generatePuzzle, gridDay, rarityScore, searchFilms, shareText } from "../src/grid/core";
import { fixtureCredits, fixtureFilms } from "./fixtures/grid-films";

const index = buildIndex(fixtureFilms, fixtureCredits);
const small = { minFilms: 4, actors: 60, directors: 20, minAnswers: 2 };

test("grid day turns over at midnight New York time", () => {
  assert.equal(gridDay(new Date("2026-12-10T04:59:00Z")), "2026-12-09");
  assert.equal(gridDay(new Date("2026-12-10T05:01:00Z")), "2026-12-10");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(daysBetween("2026-12-22", "2027-01-08"), 17);
});

test("generator builds a valid, repeatable grid", () => {
  const a = generatePuzzle("2026-12-22", index, new Set(), small);
  assert.ok(a, "a grid fits the fixture");
  const b = generatePuzzle("2026-12-22", index, new Set(), small);
  assert.deepEqual(a, b, "same day, same grid");
  const keys = [...a.rows, ...a.cols].map(clueKey);
  assert.equal(new Set(keys).size, 6, "no repeated clue");
  assert.ok(a.rows.filter((c) => c.type === "decade").length <= 1);
  assert.ok(a.cols.filter((c) => c.type === "decade").length <= 1);
  a.cells.forEach((cell, i) => {
    assert.ok(cell.length >= small.minAnswers, `cell ${i} has enough answers`);
    const row = index.sets.get(clueKey(a.rows[Math.floor(i / 3)]))!.films;
    const col = index.sets.get(clueKey(a.cols[i % 3]))!.films;
    assert.deepEqual(new Set(cell), new Set(answersFor(row, col)), `cell ${i} answers are exact`);
  });
});

test("generator avoids recently used clues", () => {
  const a = generatePuzzle("2026-12-22", index, new Set(), small)!;
  const used = new Set([...a.rows, ...a.cols].map(clueKey));
  const b = generatePuzzle("2026-12-23", index, used, small);
  if (b) for (const c of [...b.rows, ...b.cols]) assert.ok(!used.has(clueKey(c)));
});

test("decade, actor and director clues index the right films", () => {
  const dec = index.sets.get("decade:1990")!.films;
  assert.ok(dec.has("Fpulp-fiction") && !dec.has("Fthe-departed"));
  const leo = index.sets.get("actor:Pleonardo-dicaprio")!.films;
  const marty = index.sets.get("director:Pmartin-scorsese")!.films;
  assert.equal(answersFor(leo, marty).length, 6);
});

test("film search matches word starts and ranks by popularity", () => {
  const list = fixtureFilms.map((f) => [f.id, f.title, f.year, f.pop] as [string, string, number, number]);
  assert.equal(searchFilms(list, "dark kni")[0][1], "The Dark Knight");
  assert.ok(searchFilms(list, "les mise").some((f) => f[1] === "Les Misérables"), "accents ignored");
  assert.deepEqual(searchFilms(list, "ight"), [], "middle of a word does not match");
  assert.deepEqual(searchFilms(list, "  "), []);
});

test("rarity and share text", () => {
  const cells = [12, null, 3, 50, 7, null, 1, 30, 100];
  assert.equal(rarityScore(cells), 12 + 100 + 3 + 50 + 7 + 100 + 1 + 30 + 100);
  const s = shareText(5, cells, "lumiereindex.com/grid");
  assert.match(s, /^The Index Grid #5 · 7\/9\n🟧⬛🟧\n🟧🟧⬛\n🟧🟧🟧\nRarity 403\nlumiereindex\.com\/grid$/);
});

test("Wikidata rows become films and credits", async () => {
  const { fetchFilms, fetchCredits } = await import("../src/grid/wikidata");
  const b = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));
  const reply = (bindings: unknown[]) => new Response(JSON.stringify({ results: { bindings } }), { status: 200 });
  const filmsFetch = (async () => reply([
    b({ film: "http://www.wikidata.org/entity/Q25188", title: "Inception", date: "2010-07-08T00:00:00Z", links: "80" }),
    b({ film: "http://www.wikidata.org/entity/Q25188", title: "Inception", date: "2010-07-16T00:00:00Z", links: "80" }),
    b({ film: "http://www.wikidata.org/entity/Q44578", title: "Titanic", date: "1997-12-19T00:00:00Z", links: "95" }),
  ])) as unknown as typeof fetch;
  const films = await fetchFilms(30, filmsFetch);
  assert.deepEqual(films.map((f) => [f.id, f.year, f.pop]), [["Q25188", 2010, 80], ["Q44578", 1997, 95]]);
  const creditsFetch = (async (_u: string, init: RequestInit) => {
    assert.match(String(init.body), /Q25188/);
    return reply([
      b({ film: "http://www.wikidata.org/entity/Q25188", role: "director", person: "http://www.wikidata.org/entity/Q25191" }),
      b({ film: "http://www.wikidata.org/entity/Q25188", role: "cast", person: "http://www.wikidata.org/entity/Q38111" }),
      b({ film: "http://www.wikidata.org/entity/Q25188", role: "cast", person: "http://www.wikidata.org/.well-known/genid/abc" }),
    ]);
  }) as unknown as typeof fetch;
  const credits = await fetchCredits(["Q25188"], creditsFetch, 150, 0, 0);
  assert.deepEqual(credits.skipped, []);
  assert.deepEqual([...credits], [
    { film: "Q25188", person: "Q25191", name: "", role: "director" },
    { film: "Q25188", person: "Q38111", name: "", role: "cast" },
  ]);
  const { fetchNames } = await import("../src/grid/wikidata");
  const namesFetch = (async (_u: string, init: RequestInit) => {
    assert.match(decodeURIComponent(String(init.body).replace(/\+/g, " ")), /wd:Q25191 wd:Q38111/);
    return reply([
      b({ p: "http://www.wikidata.org/entity/Q25191", name: "Christopher Nolan" }),
      b({ p: "http://www.wikidata.org/entity/Q38111", name: "Leonardo DiCaprio" }),
    ]);
  }) as unknown as typeof fetch;
  const names = await fetchNames(["Q25191", "Q38111"], namesFetch, 0, 0);
  assert.equal(names.get("Q25191"), "Christopher Nolan");
  assert.equal(names.size, 2);
});

test("a failing credits batch is split, and a bad film is skipped", async () => {
  const { fetchCredits } = await import("../src/grid/wikidata");
  const ok = (id: string) => ({ results: { bindings: [{ film: { value: "x/" + id }, role: { value: "cast" }, person: { value: "http://www.wikidata.org/entity/Q99" } }] } });
  const f = (async (_u: string, init: RequestInit) => {
    const body = decodeURIComponent(String(init.body));
    const ids = [...body.matchAll(/wd:(Q\d+)/g)].map((m) => m[1]);
    if (ids.includes("Q3")) return new Response("502", { status: 502 });   // any batch with Q3 fails
    return new Response(JSON.stringify(ok(ids[0])), { status: 200 });
  }) as unknown as typeof fetch;
  const ids = Array.from({ length: 12 }, (_, i) => "Q" + (i + 1));
  const credits = await fetchCredits(ids, f, 12, 0, 0);
  // the 12-film batch fails, splits into 6+6; the half with Q3 (6 films) splits to 3+3; the 3 with Q3 are skipped together
  assert.deepEqual(credits.skipped, ["Q1", "Q2", "Q3"]);
  assert.ok(credits.some((c) => c.film === "Q4") && credits.some((c) => c.film === "Q7"));
});
