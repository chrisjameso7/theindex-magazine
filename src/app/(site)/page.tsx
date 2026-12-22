import Link from "next/link";
import HeroCarousel, { type Slide } from "@/components/HeroCarousel";
import NewsletterSignup from "@/components/NewsletterSignup";
import PosterCard from "@/components/PosterCard";
import Rail from "@/components/Rail";
import { kindInfo, PEOPLE_KINDS, weekLabel, type Kind } from "@/people/core";
import { hub, latestWeek, type WeekRow } from "@/people/data";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/" } };

const ORDINAL = ["", "No. 1", "No. 2", "No. 3"];
function slide(kind: Kind, r: WeekRow): Slide {
  const k = kindInfo(kind);
  return {
    href: `/charts/${kind}/${r.slug}`, label: `${ORDINAL[r.rank] ?? `No. ${r.rank}`} ${k.noun} this week`, name: r.name, subtitle: r.subtitle,
    overview: r.overview ? (r.overview.length > 180 ? r.overview.slice(0, 177).replace(/\s+\S*$/, "") + "…" : r.overview) : null, backdrop: r.media.backdrop ?? null, image: r.image, trailer: r.media.trailer ?? null, tall: !PEOPLE_KINDS.includes(kind),
  };
}

export default async function Home({ searchParams }: { searchParams: Promise<{ signedin?: string }> }) {
  const { signedin } = await searchParams;
  const [charts, week] = await Promise.all([hub(10), latestWeek()]);
  const by = Object.fromEntries(charts.map((c) => [c.kind, c.rows])) as Record<Kind, WeekRow[]>;
  const picks: [Kind, number][] = [["films", 0], ["tv", 0], ["films", 1], ["games", 0], ["books", 0], ["music", 0], ["actors", 0]];
  const slides = picks.map(([k, i]) => by[k]?.[i] && slide(k, by[k][i])).filter((s): s is Slide => !!s && !!(s.backdrop || s.image)).slice(0, 6);

  return (
    <main id="main-content" className="home">
      {signedin && <p className="wrap ix-flash">You’re signed in. Open any chart and tap <i>Back</i> on up to three favourites a month.</p>}
      {slides.length > 0 ? <HeroCarousel slides={slides} /> : (
        <section className="wrap home-intro">
          <span className="kicker">The Index <span className="beta-badge">Beta</span></span>
          <h1>What everyone’s <i>actually</i> watching, reading and playing.</h1>
        </section>
      )}

      <div className="wrap home-week">
        <h1>The charts <span className="beta-badge">Beta</span></h1>
        <p>{week ? <>Week of {weekLabel(week)}. </> : null}Films, TV, books, games and the people behind them, ranked every morning.</p>
      </div>

      {charts.map((c) => {
        const k = kindInfo(c.kind);
        const people = PEOPLE_KINDS.includes(c.kind);
        return (
          <section key={c.kind} className="wrap home-rail" aria-labelledby={`r-${c.kind}`}>
            <div className="home-rail-head">
              <h2 id={`r-${c.kind}`}>Top 10 <i>{k.label.toLowerCase()}</i> this week</h2>
              <Link href={`/charts/${c.kind}`}>All {k.size} →</Link>
            </div>
            {c.rows.length ? (
              <Rail label={`Top 10 ${k.label}`}>
                {c.rows.map((r) => <PosterCard key={r.key} kind={c.kind} row={r} people={people} />)}
              </Rail>
            ) : <p className="ch-empty">The first {k.label.toLowerCase()} chart lands tomorrow morning.</p>}
          </section>
        );
      })}

      <div className="wrap">
        <section className="tip-banner home-grid" aria-labelledby="grid-title">
          <h2 id="grid-title">Know your movies? <i>Play the daily Grid.</i></h2>
          <Link className="pill pill--signal" href="/grid">Play now</Link>
        </section>
        <NewsletterSignup />
      </div>
    </main>
  );
}
