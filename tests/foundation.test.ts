import { cmsServerURL, isHostedRuntime } from "../src/cms/hosting";
import { test } from "node:test";
import assert from "node:assert/strict";
import { brand, siteURL } from "../src/lib/brand";
import { cmsEnvironment } from "../src/cms/environment";
import {
  isAdmin,
  isEditor,
  isStaff,
  releasedArticlesWhere,
} from "../src/cms/access";
import { safeURL } from "../src/lib/safe-url";
import { editorialFingerprint } from "../src/cms/workflow";
test("confirmed canonical domain and safe origin configuration", () => {
  assert.equal(brand.name, "The Index");
  assert.equal(brand.fullName, "The Index Magazine by Lumière");
  assert.equal(siteURL("").origin, "https://lumiereindex.com");
  for (const v of [
    "javascript:alert(1)",
    "https://u:p@example.com",
    "https://example.com/path",
    "https://example.com?q=x",
  ])
    assert.throws(() => siteURL(v));
});
test("CMS configuration fails closed and unapproved remote databases are rejected", () => {
  assert.throws(() => cmsEnvironment({}), /DATABASE_URI/);
  const env = {
    DATABASE_URI: "postgresql://local@127.0.0.1:55441/postgres",
    PAYLOAD_SECRET: "x".repeat(40),
    LUMIERE_OWNER_EMAIL: "Owner@Lumiere.test",
  };
  assert.equal(cmsEnvironment(env).owner, "owner@lumiere.test");
  assert.throws(
    () => cmsEnvironment({ ...env, PAYLOAD_SECRET: "short" }),
    /32/,
  );
  assert.throws(() =>
    cmsEnvironment({
      ...env,
      DATABASE_URI: "postgresql://u@db.example.com/app",
    }),
  );
});
test("staff hierarchy does not promote writers or anonymous readers", () => {
  assert.equal(isStaff(null), false);
  assert.equal(isAdmin({ role: "writer" }), false);
  assert.equal(isEditor({ role: "writer" }), false);
  assert.equal(isStaff({ role: "writer" }), true);
  assert.equal(isEditor({ role: "editor" }), true);
  assert.equal(isAdmin({ role: "editor" }), false);
  assert.equal(isAdmin({ role: "administrator" }), true);
});
test("public predicate excludes unapproved, future and test material", () => {
  assert.deepEqual(releasedArticlesWhere(new Date("2026-11-06T00:00:00Z")), {
    and: [
      { _status: { equals: "published" } },
      { reviewStatus: { equals: "approved" } },
      { publishedAt: { less_than_equal: "2026-11-06T00:00:00.000Z" } },
      { isTestData: { not_equals: true } },
    ],
  });
});
test("editorial approval fingerprints normalize populated relationships but detect changed reporting", () => {
  const base = {
    title: "Title",
    section: 1,
    contributors: [2],
    body: { root: { children: [{ type: "text", text: "Original" }] } },
  };
  assert.equal(
    editorialFingerprint(base),
    editorialFingerprint({
      ...base,
      section: { id: 1, name: "Section" },
      contributors: [{ id: 2, name: "Writer" }],
    }),
  );
  assert.notEqual(
    editorialFingerprint(base),
    editorialFingerprint({
      ...base,
      body: { root: { children: [{ type: "text", text: "Altered" }] } },
    }),
  );
});
test("reader links reject executable, data and protocol-relative URLs", () => {
  for (const v of [
    "javascript:alert(1)",
    "data:text/html,test",
    "//evil.example/x",
    "/\\evil.example/x",
  ])
    assert.equal(safeURL(v), undefined);
  assert.equal(safeURL("/news/story"), "/news/story");
  assert.equal(safeURL("https://example.com"), "https://example.com/");
  assert.equal(
    safeURL("mailto:contact@lumiereindex.com"),
    "mailto:contact@lumiereindex.com",
  );
});

test("hosted database access requires an explicit approved provider host", () => {
  const base = {
    DATABASE_URI:
      "postgresql://app:secret@aws-0-eu-west-1.pooler.supabase.com:5432/postgres",
    PAYLOAD_SECRET: "x".repeat(40),
    LUMIERE_OWNER_EMAIL: "owner@example.com",
    LUMIERE_DATABASE_MODE: "hosted",
    LUMIERE_DATABASE_HOST: "aws-0-eu-west-1.pooler.supabase.com",
  };
  assert.equal(cmsEnvironment(base).owner, "owner@example.com");
  assert.throws(() =>
    cmsEnvironment({
      ...base,
      LUMIERE_DATABASE_HOST: "wrong.pooler.supabase.com",
    }),
  );
  assert.throws(() =>
    cmsEnvironment({
      ...base,
      DATABASE_URI: "postgresql://app:secret@evil.example/postgres",
      LUMIERE_DATABASE_HOST: "evil.example",
    }),
  );
  assert.throws(() =>
    cmsEnvironment({
      ...base,
      DATABASE_URI: "postgresql://local@127.0.0.1:55441/postgres",
      VERCEL: "1",
    }),
  );
});

test("deepmerge cannot poison returned objects through either operand", async () => {
  const { default: merge } = await import("deepmerge");
  const malicious = JSON.parse(
    '{"__proto__":{"poisoned":true},"constructor":{"prototype":{"poisoned":true}}}',
  );
  for (const result of [
    merge(malicious, { safe: true }),
    merge({ safe: true }, malicious),
  ]) {
    assert.equal(Object.getPrototypeOf(result), Object.prototype);
    assert.equal((result as Record<string, unknown>).poisoned, undefined);
    assert.equal(
      Object.prototype.hasOwnProperty.call(result, "__proto__"),
      false,
    );
    assert.equal(result.safe, true);
  }
  assert.deepEqual(merge({ items: [1] }, { items: [2] }), { items: [1, 2] });
});

test("Netlify detects hosted functions and selects the actual preview origin", () => {
  assert.equal(
    isHostedRuntime({ NETLIFY: "true", CONTEXT: "deploy-preview" }),
    true,
  );
  assert.equal(
    isHostedRuntime({ AWS_LAMBDA_FUNCTION_NAME: "next-server" }),
    true,
  );
  assert.equal(isHostedRuntime({ NETLIFY: "true", CONTEXT: "dev" }), false);
  assert.equal(
    cmsServerURL({
      NETLIFY: "true",
      DEPLOY_PRIME_URL: "https://deploy-preview-5--lumiere.netlify.app",
      URL: "https://lumiere.netlify.app",
    }),
    "https://deploy-preview-5--lumiere.netlify.app",
  );
  assert.throws(() =>
    cmsServerURL({ NETLIFY: "true", CMS_SERVER_URL: "http://localhost:3200" }),
  );
  assert.throws(() =>
    cmsServerURL({
      NETLIFY: "true",
      CMS_SERVER_URL: "https://user:pass@example.com",
    }),
  );
  assert.throws(() => cmsServerURL({ NETLIFY: "true" }));
  const local = {
    DATABASE_URI: "postgresql://local@127.0.0.1:55441/postgres",
    PAYLOAD_SECRET: "x".repeat(40),
    LUMIERE_OWNER_EMAIL: "owner@example.com",
    NETLIFY: "true",
  };
  assert.throws(() => cmsEnvironment(local));
});

test("Cloudflare hosting fails closed for local database configuration", () => {
  assert.equal(
    isHostedRuntime({ LUMIERE_HOSTING_PLATFORM: "cloudflare" }),
    true,
  );
  assert.throws(
    () =>
      cmsEnvironment({
        LUMIERE_HOSTING_PLATFORM: "cloudflare",
        DATABASE_URI: "postgresql://test@127.0.0.1:55441/postgres",
        PAYLOAD_SECRET: "x".repeat(40),
        LUMIERE_OWNER_EMAIL: "owner@example.com",
      }),
    /local database/,
  );
});
test("Put Us On tips are validated, trimmed and protected from bots", async () => {
  const { parseTip } = await import("../src/lib/tips");
  const ok = parseTip({ name: "  Ada  ", link: "https://www.tiktok.com/@ada", why: "x".repeat(400), isSelf: true });
  assert.ok("tip" in ok);
  if ("tip" in ok) {
    assert.equal(ok.tip.name, "Ada");
    assert.equal(ok.tip.why?.length, 280);
    assert.equal(ok.tip.isSelf, true);
  }
  assert.ok("error" in parseTip({ name: "Ada", link: "javascript:alert(1)" }));
  assert.ok("error" in parseTip({ name: "Ada", link: "https://u:p@example.com" }));
  assert.ok("error" in parseTip({ name: "A", link: "https://example.com" }));
  assert.ok("error" in parseTip({ name: "Ada", link: "https://example.com", website: "spam" }));
  assert.ok("error" in parseTip({ name: "Ada", link: "https://example.com", email: "nope" }));
  assert.ok("error" in parseTip(null));
});
test("Cloudflare Workers can run on Hyperdrive alone, other hosts still need DATABASE_URI", () => {
  const base = { PAYLOAD_SECRET: "x".repeat(40), LUMIERE_OWNER_EMAIL: "owner@lumiere.test" };
  const cf = cmsEnvironment({ ...base, LUMIERE_HOSTING_PLATFORM: "cloudflare" });
  assert.equal(cf.uri, "");
  assert.equal(cf.hyperdriveOnly, true);
  assert.throws(() => cmsEnvironment({ ...base, LUMIERE_HOSTING_PLATFORM: "cloudflare", PAYLOAD_SECRET: "short" }), /PAYLOAD_SECRET/);
  assert.throws(() => cmsEnvironment(base), /DATABASE_URI/);
});
test("Writer applications are validated and cleaned", async () => {
  const { parseApplication } = await import("../src/lib/applications");
  const ok = parseApplication({ name: " Ada ", email: "ADA@Example.com", beats: ["music", "nope", "music"], formats: ["critique"], pitch: "A first look at a director shooting sci-fi on a borrowed phone in Lagos." });
  assert.ok("application" in ok);
  if ("application" in ok) {
    assert.equal(ok.application.email, "ada@example.com");
    assert.deepEqual(ok.application.beats, ["music"]);
  }
  assert.ok("error" in parseApplication({ name: "Ada", email: "ada@example.com", beats: [], pitch: "x".repeat(50) }));
  assert.ok("error" in parseApplication({ name: "Ada", email: "bad", beats: ["music"], pitch: "x".repeat(50) }));
  assert.ok("error" in parseApplication({ name: "Ada", email: "ada@example.com", beats: ["music"], pitch: "too short" }));
  assert.ok("error" in parseApplication({ name: "Ada", email: "ada@example.com", beats: ["music"], pitch: "x".repeat(50), website: "spam" }));
});
test("Newsletter sign-up opts readers in to The Index topic only", async () => {
  const { parseSubscriber, subscribe } = await import("../src/lib/newsletter");
  assert.deepEqual(parseSubscriber({ email: " Ada@Example.com " }), { email: "ada@example.com" });
  assert.ok("error" in parseSubscriber({ email: "nope" }));
  assert.ok("error" in parseSubscriber({ email: "a@b.co", website: "spam" }));
  const config = { apiKey: "k", segmentId: "seg", topicId: "top" };
  const calls: { url: string; method?: string; body?: string }[] = [];
  const ok = async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method, body: init?.body as string });
    return new Response("{}", { status: 200 });
  };
  await subscribe("ada@example.com", config, ok as typeof fetch);
  assert.equal(calls.length, 1);
  const created = JSON.parse(calls[0].body!);
  assert.deepEqual(created.segments, [{ id: "seg" }]);
  assert.deepEqual(created.topics, [{ id: "top", subscription: "opt_in" }]);
  calls.length = 0;
  const existing = async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method, body: init?.body as string });
    return new Response("{}", { status: init?.method === "POST" && url.endsWith("/contacts") ? 409 : 200 });
  };
  await subscribe("ada@example.com", config, existing as typeof fetch);
  assert.deepEqual(calls.map((c) => c.method), ["POST", "POST", "PATCH"]);
  assert.match(calls[1].url, /\/contacts\/ada%40example\.com\/segments\/seg$/);
  assert.equal(created.unsubscribed, false);
  await assert.rejects(subscribe("ada@example.com", config, (async () => new Response("{}", { status: 500 })) as typeof fetch));
});
test("Newsletter welcome email is plain, branded and never throws", async () => {
  const { sendWelcome, welcomeEmailHTML } = await import("../src/lib/newsletter");
  const html = welcomeEmailHTML();
  assert.match(html, /You’re on the <i>list\.<\/i>/);
  assert.equal(html.includes("—"), false);
  let sent: Record<string, unknown> = {};
  await sendWelcome("ada@example.com", "k", (async (_u: string, init?: RequestInit) => {
    sent = JSON.parse(init!.body as string);
    return new Response("{}", { status: 200 });
  }) as typeof fetch);
  assert.equal(sent.from, "The Index <newsletter@lumiereindex.com>");
  assert.equal(sent.reply_to, "contact@lumiereindex.com");
  await sendWelcome("ada@example.com", "k", (async () => { throw new Error("down"); }) as typeof fetch);
});
test("Index weeks snap to one calendar day and movement is computed from last week", async () => {
  const { normalizeWeek, movementFrom } = await import("../src/cms/index-entries");
  assert.equal(normalizeWeek("2026-11-25T23:00:00.000Z"), "2026-11-26T12:00:00.000Z");
  assert.equal(normalizeWeek("2026-11-26T13:45:00.000Z"), "2026-11-26T12:00:00.000Z");
  assert.equal(normalizeWeek("nonsense"), undefined);
  assert.deepEqual(movementFrom(4), { movement: "new", places: null });
  assert.deepEqual(movementFrom(4, 9), { movement: "up", places: 5 });
  assert.deepEqual(movementFrom(9, 4), { movement: "down", places: 5 });
  assert.deepEqual(movementFrom(4, 4), { movement: "same", places: null });
});

test("Call It scoring: growth is scale-free, robust to outliers, and rewards early picks", async () => {
  const s = await import("../src/call-it/score");
  // Same relative growth scores the same whatever the size (smoothing aside).
  const small = s.logGrowth(1_000_000, 2_000_000, "ytViews");
  const big = s.logGrowth(100_000_000, 200_000_000, "ytViews");
  assert.ok(Math.abs(small - big) < 0.01);

  // One viral outlier does not flatten everyone else.
  const z = s.robustZ([0.01, 0.02, 0.03, 0.04, 5]);
  assert.equal(z[4], 3);
  assert.ok(z[3] > z[0]);

  const pct = s.percentileRanks([1, 2, 3]);
  assert.deepEqual(pct, [0, 50, 100]);

  const board = s.scoreWeek([
    { id: "fast-small", start: { ytViews: 10_000, wiki: 100, lastfm: 1_000 }, end: { ytViews: 40_000, wiki: 600, lastfm: 3_000 } },
    { id: "slow-big", start: { ytViews: 50_000_000, wiki: 20_000, lastfm: 900_000 }, end: { ytViews: 50_500_000, wiki: 20_500, lastfm: 905_000 } },
    { id: "flat", start: { ytViews: 500_000, wiki: 800 }, end: { ytViews: 500_000, wiki: 800 } },
    { id: "no-data", start: {}, end: {} },
  ]);
  const by = Object.fromEntries(board.map((b) => [b.id, b]));
  assert.ok((by["fast-small"].growthPercentile ?? 0) > (by["slow-big"].growthPercentile ?? 0));
  assert.equal(by["fast-small"].growthPercentile, 100);
  assert.equal(by["no-data"].composite, null);
  assert.ok((by["slow-big"].sizePercentile ?? 0) > (by["fast-small"].sizePercentile ?? 0));

  assert.equal(s.earlyBonus(0), 2);
  assert.equal(s.earlyBonus(100), 1);
  assert.equal(s.pickPoints(80, s.earlyBonus(25)), 140);
  assert.equal(s.pickPoints(null, 2), 0);
});

test("Call It sources parse YouTube, Wikipedia and Last.fm and survive failures", async () => {
  const src = await import("../src/call-it/sources");
  const calls: string[] = [];
  const fake = (async (input: string | URL) => {
    const url = String(input);
    calls.push(url);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.includes("googleapis.com/youtube")) {
      return json({ items: [
        { id: "UCaaaaaaaaaaaaaaaaaaaaaa", statistics: { viewCount: "120000", subscriberCount: "3400" } },
        { id: "UCbbbbbbbbbbbbbbbbbbbbbb", statistics: { viewCount: "999", hiddenSubscriberCount: true } },
      ] });
    }
    if (url.includes("wikimedia.org") && url.includes("Missing")) return json({}, 404);
    if (url.includes("wikimedia.org")) return json({ items: [{ views: 10 }, { views: 15 }, { views: 5 }] });
    if (url.includes("audioscrobbler") && url.includes("Nobody")) return json({ error: 6 });
    if (url.includes("audioscrobbler")) return json({ artist: { stats: { listeners: "45210" } } });
    throw new Error("network down");
  }) as typeof fetch;

  const readings = await src.readAll(
    [
      { id: 1, youtubeChannelId: "UCaaaaaaaaaaaaaaaaaaaaaa", wikipediaTitle: "Alyssa Grace", lastfmName: "Alyssa Grace" },
      { id: 2, youtubeChannelId: "UCbbbbbbbbbbbbbbbbbbbbbb", wikipediaTitle: "Missing", lastfmName: "Nobody" },
      { id: 3, youtubeChannelId: "not an id" },
    ],
    { youtube: "k", lastfm: "k" },
    new Date("2026-12-01T10:00:00Z"),
    fake,
  );
  assert.deepEqual(readings.get(1), { ytViews: 120000, ytSubs: 3400, wikiViews7d: 30, lastfmListeners: 45210 });
  assert.deepEqual(readings.get(2), { ytViews: 999, ytSubs: null, wikiViews7d: 0, lastfmListeners: null });
  assert.deepEqual(readings.get(3), { ytViews: null, ytSubs: null, wikiViews7d: null, lastfmListeners: null });
  const wiki = calls.find((c) => c.includes("Alyssa_Grace"))!;
  assert.match(wiki, /daily\/20261124\/20261130$/);
  assert.equal(calls.filter((c) => c.includes("youtube")).length, 1);
});

test("Call It YouTube accepts @handles as well as channel IDs", async () => {
  const src = await import("../src/call-it/sources");
  const fake = (async (input: string | URL) => {
    const url = new URL(String(input));
    const handle = url.searchParams.get("forHandle");
    if (handle === "@adela") return new Response(JSON.stringify({ items: [{ id: "UCxxxxxxxxxxxxxxxxxxxxxx", statistics: { viewCount: "5000", subscriberCount: "70" } }] }));
    return new Response(JSON.stringify({ items: [] }));
  }) as typeof fetch;
  const stats = await src.youtubeStats(["@adela", "@nobodyhere", "not a ref"], "k", fake);
  assert.deepEqual(stats.get("@adela"), { views: 5000, subs: 70 });
  assert.equal(stats.has("@nobodyhere"), false);
  assert.equal(src.isHandle("@adela"), true);
  assert.equal(src.isChannelId("@adela"), false);
});

test("Call It finds a musician's Wikipedia article and skips the wrong ones", async () => {
  const src = await import("../src/call-it/sources");
  const pages: Record<string, unknown> = {
    "Juno": { type: "disambiguation", title: "Juno", description: "Topics referred to by the same term" },
    "Juno_(singer)": { type: "standard", title: "Juno (singer)", description: "Nigerian singer" },
    "Mavo": { type: "standard", title: "Mavo", description: "Town in Italy" },
  };
  const fake = (async (input: string | URL) => {
    const title = decodeURIComponent(String(input).split("/summary/")[1].split("?")[0]);
    return pages[title] ? new Response(JSON.stringify(pages[title])) : new Response("{}", { status: 404 });
  }) as typeof fetch;
  assert.equal(await src.findWikipediaTitle("Juno", fake), "Juno_(singer)");
  assert.equal(await src.findWikipediaTitle("Mavo", fake), null);
  assert.equal(await src.findWikipediaTitle("Nobody Here", fake), null);
});
