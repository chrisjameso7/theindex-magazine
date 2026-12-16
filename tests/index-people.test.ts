import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, changeLabel, compact, daysInMonth, monthOf, nyDay, rankMonth, readVoter, signVoter, slugify, toggleVote } from "../src/people/core";

test("months and days", () => {
  assert.equal(nyDay(new Date("2027-01-01T04:30:00Z")), "2026-12-31");
  assert.equal(monthOf("2026-12-16"), "2026-12");
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(daysInMonth("2027-02"), 28);
});

test("ranking uses the daily average, so a part month is fair", () => {
  const ranked = rankMonth([
    { qid: "A", views: 300, days: 10, prevViews: 600, prevDays: 30 }, // 30/day, was 20/day
    { qid: "B", views: 500, days: 30, prevViews: 0, prevDays: 0 },    // 16.7/day, new
    { qid: "C", views: 0, days: 0, prevViews: 900, prevDays: 30 },    // no data this month
  ]);
  assert.deepEqual(ranked.map((r) => [r.qid, r.rank, r.change]), [["A", 1, 50], ["B", 2, null]]);
  assert.equal(changeLabel(50), "▲ 50%");
  assert.equal(changeLabel(-12), "▼ 12%");
  assert.equal(changeLabel(null), "New");
  assert.equal(compact(1234), "1.2K");
  assert.equal(compact(25_400), "25K");
  assert.equal(compact(3_200_000), "3.2M");
});

test("votes: toggle on and off, three at most", () => {
  assert.deepEqual(toggleVote([], "Q1").votes, ["Q1"]);
  assert.deepEqual(toggleVote(["Q1"], "Q1").votes, []);
  const full = toggleVote(["Q1", "Q2", "Q3"], "Q4");
  assert.deepEqual(full.votes, ["Q1", "Q2", "Q3"]);
  assert.match(full.error!, /3 people a month/);
});

test("voter cookie is signed and can't be forged", async () => {
  const secret = "x".repeat(40), id = "0b7a6f2e-1c3d-4e5f-8a9b-0c1d2e3f4a5b";
  const cookie = await signVoter(id, secret);
  assert.equal(await readVoter(cookie, secret), id);
  assert.equal(await readVoter(cookie, "y".repeat(40)), null, "wrong secret");
  assert.equal(await readVoter(cookie.replace(id, "1b7a6f2e-1c3d-4e5f-8a9b-0c1d2e3f4a5b"), secret), null, "swapped id");
  assert.equal(await readVoter(undefined, secret), null);
  assert.equal(await readVoter("garbage", secret), null);
});

test("slugs", () => {
  assert.equal(slugify("Timothée Chalamet"), "timothee-chalamet");
  assert.equal(slugify("Rosé"), "rose");
  assert.equal(slugify("Florence + the Machine"), "florence-the-machine");
});

test("each person gets one chart, from their short description", async () => {
  const { primaryKind } = await import("../src/people/sources");
  assert.equal(primaryKind("American actor (born 1980)"), "actors");
  assert.equal(primaryKind("American singer-songwriter"), "music");
  assert.equal(primaryKind("English drummer, singer, songwriter and record producer"), "music");
  assert.equal(primaryKind("American actor and filmmaker"), "actors");
  assert.equal(primaryKind("American singer and actress"), "music");
  assert.equal(primaryKind("Austrian and American actor, businessman, and politician"), "actors");
  assert.equal(primaryKind("45th and 47th president of the United States"), null);
  assert.equal(primaryKind("American politician and former rapper"), null);
  assert.equal(primaryKind("American model and actress"), null);
  assert.equal(primaryKind(undefined), null);
  assert.equal(primaryKind("anything", true), "music");
});

test("most-read lists add current stars, classified like everyone else", async () => {
  const { trendingPeople } = await import("../src/people/sources");
  let sparqlBody = "";
  const f = (async (u: string, init?: RequestInit) => {
    if (u.includes("/pageviews/top/")) {
      return new Response(JSON.stringify({ items: [{ articles: [{ article: "Main_Page" }, { article: "Special:Search" }, { article: "Bad_Bunny" }, { article: "Donald_Trump" }] }] }), { status: 200 });
    }
    sparqlBody = decodeURIComponent(String(init?.body).replace(/\+/g, " "));
    return new Response(JSON.stringify({ results: { bindings: [
      { p: { value: "http://www.wikidata.org/entity/Q20979" }, name: { value: "Bad Bunny" }, links: { value: "90" }, title: { value: "Bad Bunny" }, desc: { value: "Puerto Rican rapper and singer" }, group: { value: "person" } },
    ] } }), { status: 200 });
  }) as unknown as typeof fetch;
  const people = await trendingPeople(f);
  assert.match(sparqlBody, /"Bad Bunny"@en/);
  assert.doesNotMatch(sparqlBody, /Main Page|Special/);
  assert.deepEqual(people.map((p) => [p.qid, p.kind, p.slug]), [["Q20979", "music", "bad-bunny"]]);
});

test("photos: free licences only, with a credit line", async () => {
  const { fetchPhotos } = await import("../src/people/sources");
  const f = (async (u: string) => {
    if (u.includes("query.wikidata.org")) return new Response(JSON.stringify({ results: { bindings: [
      { p: { value: "http://www.wikidata.org/entity/Q1" }, img: { value: "http://commons.wikimedia.org/wiki/Special:FilePath/Free%20one.jpg" } },
      { p: { value: "http://www.wikidata.org/entity/Q2" }, img: { value: "http://commons.wikimedia.org/wiki/Special:FilePath/Not_free.jpg" } },
    ] } }), { status: 200 });
    return new Response(JSON.stringify({ query: { pages: {
      "1": { title: "File:Free one.jpg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/a/360px-Free_one.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:Free_one.jpg", extmetadata: { Artist: { value: "<a href='x'>Jane Doe</a>" }, LicenseShortName: { value: "CC BY-SA 4.0" } } }] },
      "2": { title: "File:Not free.jpg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/b.jpg", extmetadata: { LicenseShortName: { value: "Fair use" } } }] },
    } } }), { status: 200 });
  }) as unknown as typeof fetch;
  const photos = await fetchPhotos(["Q1", "Q2"], f);
  assert.deepEqual(photos, [{ qid: "Q1", url: "https://upload.wikimedia.org/a/360px-Free_one.jpg", credit: "Jane Doe / CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Free_one.jpg" }]);
});
