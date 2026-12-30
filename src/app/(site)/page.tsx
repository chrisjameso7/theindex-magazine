import Link from "next/link";
import Feature, { featureOf } from "@/components/Feature";
import NewsletterSignup from "@/components/NewsletterSignup";
import PosterCard from "@/components/PosterCard";
import Movers from "@/components/Movers";
import ShareCard from "@/components/ShareCard";
import Rail from "@/components/Rail";
import Ticker from "@/components/Ticker";
import { kindInfo, pickMovers, PEOPLE_KINDS, weekLabel } from "@/people/core";
import { cardVersion, hub, latestWeek } from "@/people/data";
import { brand } from "@/lib/brand";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const week = await latestWeek();
  const v = await cardVersion("number-ones", week);
  const card = v ? `/share/number-ones/wide?week=${week}&v=${v}` : "/brand/og.png";
  return {
    alternates: { canonical: "/" },
    openGraph: { title: brand.fullName, description: brand.description, images: [{ url: card, width: 1200, height: 630, alt: "This week’s number ones" }] },
    twitter: { card: "summary_large_image" as const, images: [card] },
  };
}

export default async function Home({ searchParams }: { searchParams: Promise<{ signedin?: string }> }) {
  const { signedin } = await searchParams;
  const [full, week] = await Promise.all([hub(100), latestWeek()]);
  const cardV = await cardVersion("number-ones", week);
  const all = full.flatMap((c) => c.rows.map((r) => ({ ...r, kind: c.kind, size: kindInfo(c.kind).size })));
  const movers = pickMovers(all);
  const ticker = all
    .filter((r) => r.rank <= 20 && (r.lastWeek == null || r.lastWeek !== r.rank))
    .sort((a, b) => Math.abs((b.lastWeek ?? b.rank + 15) - b.rank) - Math.abs((a.lastWeek ?? a.rank + 15) - a.rank))
    .slice(0, 18)
    .map((r) => ({ kind: r.kind, row: r }));
  const charts = full.map((c) => ({ ...c, rows: c.rows.slice(0, 10) }));
  const lead = charts.find((c) => c.rows[0]);
  const ones = charts.filter((c) => c.rows[0] && c !== lead);

  return (
    <main id="main-content" className="home">
      <Ticker items={ticker} />
      <div className="wrap">
      {signedin && <p className="ix-flash">You’re signed in. Open any chart and tap Back on up to three favourites a month.</p>}
      <header className="home-head">
        <h1>This week’s charts <span className="beta-badge">Beta</span></h1>
        <p>{week ? `${weekLabel(week)}. ` : ""}Films, TV, books, games, actors and music, updated every morning.</p>
        {cardV && <ShareCard card="number-ones" name="the number ones" path="/" query={`?week=${week}&v=${cardV}`} label="Share the number ones" text="This week’s number ones on The Index." />}
      </header>

      {lead && <Feature kind={lead.kind} item={featureOf(lead.kind, lead.rows[0], `No. 1 in ${kindInfo(lead.kind).label}`)} />}

      <Movers items={movers} />

      {ones.length > 0 && (
        <section className="ones" aria-labelledby="ones">
          <h2 id="ones" className="sec-title">Number ones</h2>
          <ul>
            {ones.map((c) => {
              const r = c.rows[0];
              return (
                <li key={c.kind} data-kind={c.kind}>
                  <Link href={`/charts/${c.kind}/${r.slug}`}>
                    <span className={`ones-pic${PEOPLE_KINDS.includes(c.kind) ? " is-person" : ""}`}>{r.image && <img src={r.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}</span>
                    <span><small>{kindInfo(c.kind).label}</small><b>{r.name}</b></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {charts.map((c) => {
        const k = kindInfo(c.kind);
        const people = PEOPLE_KINDS.includes(c.kind);
        return (
          <section key={c.kind} className="row" data-kind={c.kind} aria-labelledby={`r-${c.kind}`}>
            <div className="row-head">
              <h2 id={`r-${c.kind}`} className="sec-title"><span className="kind-dot" aria-hidden />{k.label}</h2>
              <Link href={`/charts/${c.kind}`}>Top {k.size}</Link>
            </div>
            {c.rows.length ? (
              <Rail label={`Top 10 ${k.label}`}>{c.rows.map((r) => <PosterCard key={r.key} kind={c.kind} row={r} people={people} />)}</Rail>
            ) : <p className="ch-empty">The first {k.label.toLowerCase()} chart is on its way.</p>}
          </section>
        );
      })}

      <section className="grid-promo" aria-labelledby="grid-title">
        <div>
          <h2 id="grid-title">The Grid</h2>
          <p>A daily film puzzle. Nine squares, one film for each.</p>
        </div>
        <Link className="btn btn--primary" href="/grid">Play today’s Grid</Link>
      </section>
      <NewsletterSignup />
      </div>
    </main>
  );
}
