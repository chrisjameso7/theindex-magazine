import Link from "next/link";
import NewsletterSignup from "@/components/NewsletterSignup";
import { brand } from "@/lib/brand";
import { kindInfo, movement, PEOPLE_KINDS, weekLabel } from "@/people/core";
import { hub, latestWeek } from "@/people/data";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/" } };

export default async function Home({ searchParams }: { searchParams: Promise<{ signedin?: string }> }) {
  const { signedin } = await searchParams;
  const [charts, week] = await Promise.all([hub(5), latestWeek()]);
  const [lead, ...rest] = charts;
  const top = lead?.rows[0];

  return (
    <main id="main-content" className="ch-home">
      <div className="strip">
        <div className="wrap strip-inner">
          <span>{week ? `WEEK OF ${weekLabel(week).toUpperCase()}` : "WEEKLY CHARTS"}</span>
          <span>UPDATED EVERY MORNING</span>
          <span>LUMIEREINDEX.COM</span>
        </div>
      </div>
      <div className="wrap">
        {signedin && <p className="ix-flash">You’re signed in. Open any chart and tap <i>Back</i> on up to three favourites a month.</p>}
        <section className="ch-hero" aria-labelledby="hero-title">
          <div>
            <span className="kicker kicker--ink">The Index <span className="beta-badge">Beta</span></span>
            <h1 id="hero-title">What everyone’s <i>actually</i> watching, reading and playing.</h1>
            <p>{brand.description} Billboard-style: this week, last week, peak and weeks on chart.</p>
            <p className="ch-hero-links">
              <Link className="pill pill--ink" href="/charts/films">See the Films chart</Link>
              <Link className="pill" href="/grid">Play today’s Grid</Link>
            </p>
          </div>
          {top && lead && (
            <Link className="ch-number1" href={`/charts/${lead.kind}/${top.slug}`}>
              {top.image ? <img src={top.image} alt="" referrerPolicy="no-referrer" /> : <i className="ch-number1-mark" aria-hidden>1</i>}
              <span><small>No. 1 film this week</small><b>{top.name}</b>{top.weeks > 1 ? <em>{top.weeks} weeks on chart</em> : <em>New this week</em>}</span>
            </Link>
          )}
        </section>

        <div className="ch-hub">
          {[lead, ...rest].filter(Boolean).map((c) => {
            const k = kindInfo(c.kind);
            const people = PEOPLE_KINDS.includes(c.kind);
            return (
              <section key={c.kind} className="ch-card" aria-labelledby={`h-${c.kind}`}>
                <div className="ch-card-head">
                  <h2 id={`h-${c.kind}`}>{k.label} <small>Top {k.size}</small></h2>
                  <Link href={`/charts/${c.kind}`}>Full chart →</Link>
                </div>
                {c.rows.length ? (
                  <ol>
                    {c.rows.map((r) => {
                      const mv = movement(r.rank, r.lastWeek, r.weeks);
                      return (
                        <li key={r.key}>
                          <span className="ch-mini-rank">{r.rank}</span>
                          <span className={people ? "ch-face ch-face--sm" : "ch-poster ch-poster--sm"} aria-hidden>
                            {r.image ? <img src={r.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span>{r.name.slice(0, 1)}</span>}
                          </span>
                          <Link href={`/charts/${c.kind}/${r.slug}`}>{r.name}</Link>
                          <span className={`ch-move is-${mv.tone}`}>{mv.label}</span>
                        </li>
                      );
                    })}
                  </ol>
                ) : <p className="ch-empty">First chart lands tomorrow morning.</p>}
              </section>
            );
          })}
        </div>

        <section className="tip-banner" aria-labelledby="grid-title">
          <h2 id="grid-title">Know your movies? <i>Play the daily Grid.</i></h2>
          <Link className="pill pill--signal" href="/grid">Play now</Link>
        </section>
        <NewsletterSignup />
      </div>
    </main>
  );
}
