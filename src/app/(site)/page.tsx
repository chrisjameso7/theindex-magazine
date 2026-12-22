import Link from "next/link";
import Feature, { featureOf } from "@/components/Feature";
import NewsletterSignup from "@/components/NewsletterSignup";
import PosterCard from "@/components/PosterCard";
import Rail from "@/components/Rail";
import { kindInfo, PEOPLE_KINDS, weekLabel } from "@/people/core";
import { hub, latestWeek } from "@/people/data";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/" } };

export default async function Home({ searchParams }: { searchParams: Promise<{ signedin?: string }> }) {
  const { signedin } = await searchParams;
  const [charts, week] = await Promise.all([hub(10), latestWeek()]);
  const lead = charts.find((c) => c.rows[0]);
  const ones = charts.filter((c) => c.rows[0] && c !== lead);

  return (
    <main id="main-content" className="wrap home">
      {signedin && <p className="ix-flash">You’re signed in. Open any chart and tap Back on up to three favourites a month.</p>}
      <header className="home-head">
        <h1>This week’s charts <span className="beta-badge">Beta</span></h1>
        <p>{week ? `${weekLabel(week)}. ` : ""}Films, TV, books, games, actors and music, updated every morning.</p>
      </header>

      {lead && <Feature item={featureOf(lead.kind, lead.rows[0], `No. 1 in ${kindInfo(lead.kind).label}`)} />}

      {ones.length > 0 && (
        <section className="ones" aria-labelledby="ones">
          <h2 id="ones" className="sec-title">Number ones</h2>
          <ul>
            {ones.map((c) => {
              const r = c.rows[0];
              return (
                <li key={c.kind}>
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
          <section key={c.kind} className="row" aria-labelledby={`r-${c.kind}`}>
            <div className="row-head">
              <h2 id={`r-${c.kind}`} className="sec-title">{k.label}</h2>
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
    </main>
  );
}
