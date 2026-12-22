import Link from "next/link";
import { notFound } from "next/navigation";
import BackButton from "@/components/BackButton";
import PosterCard from "@/components/PosterCard";
import Rail from "@/components/Rail";
import { TrailerButton, TrailerInline } from "@/components/Trailer";
import { compact, isKind, kindInfo, movement, PEOPLE_KINDS, weekLabel } from "@/people/core";
import { currentVoter, item, myVotes, weekChart } from "@/people/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ kind: string; slug: string }> }) {
  const { kind, slug } = await params;
  const p = isKind(kind) ? await item(kind, slug) : null;
  if (!p) return { title: "Not found" };
  const k = kindInfo(p.kind);
  const now = p.weeks[0];
  return {
    title: `${p.name}${p.year && !PEOPLE_KINDS.includes(p.kind) ? ` (${p.year})` : ""}: chart history${p.media.trailer ? " and trailer" : ""}`,
    description: `${p.name} on The Index ${k.label} chart${now ? `: number ${now.rank} for the week of ${weekLabel(now.week)}` : ""}. Weekly chart run, peak, trend${p.media.trailer ? " and trailer" : ""}.`,
    alternates: { canonical: `/charts/${kind}/${slug}` },
    openGraph: p.media.backdrop || p.image_url ? { images: [p.media.backdrop || p.image_url!] } : undefined,
  };
}

function Spark({ days }: { days: { day: string; views: number }[] }) {
  if (days.length < 2) return null;
  const w = 640, h = 160, pad = 6;
  const max = Math.max(...days.map((d) => d.views));
  const x = (i: number) => pad + (i / (days.length - 1)) * (w - pad * 2);
  const y = (v: number) => h - pad - (v / Math.max(1, max)) * (h - pad * 2);
  const line = days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.views).toFixed(1)}`).join(" ");
  const area = `${line} L${x(days.length - 1).toFixed(1)},${h - pad} L${x(0).toFixed(1)},${h - pad} Z`;
  const peak = days.reduce((a, b) => (b.views > a.views ? b : a));
  return (
    <figure className="it-graph">
      <figcaption><b>Buzz</b> Daily Wikipedia readers, last {days.length} days. Peak {compact(peak.views)} on {new Date(peak.day + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}.</figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Daily Wikipedia readers over ${days.length} days, peaking at ${compact(peak.views)}`}>
        <defs><linearGradient id="buzz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--signal)" stopOpacity=".45" /><stop offset="1" stopColor="var(--signal)" stopOpacity="0" /></linearGradient></defs>
        <path d={area} fill="url(#buzz)" />
        <path d={line} fill="none" stroke="var(--signal)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <circle cx={x(days.indexOf(peak))} cy={y(peak.views)} r="5" fill="var(--paper)" stroke="var(--signal)" strokeWidth="2" />
      </svg>
    </figure>
  );
}

/** Rank by week, Billboard style: lower is better, so number 1 is at the top. */
function Run({ weeks, size }: { weeks: { week: string; rank: number }[]; size: number }) {
  const pts = [...weeks].reverse();
  if (pts.length < 2) return null;
  const w = 640, h = 160, pad = 12;
  const floor = Math.min(size, Math.max(10, Math.ceil(Math.max(...pts.map((p) => p.rank)) * 1.25)));
  const x = (i: number) => pad + (i / (pts.length - 1)) * (w - pad * 2);
  const y = (r: number) => pad + ((r - 1) / Math.max(1, floor - 1)) * (h - pad * 2);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.rank).toFixed(1)}`).join(" ");
  return (
    <figure className="it-graph">
      <figcaption><b>Chart run</b> Last {pts.length} weeks. Top is number 1, bottom is number {floor}.</figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Weekly chart positions: ${pts.map((p) => p.rank).join(", ")}`}>
        <line x1={pad} x2={w - pad} y1={y(1)} y2={y(1)} stroke="rgba(243,239,231,.2)" strokeDasharray="4 4" />
        <path d={line} fill="none" stroke="var(--gold)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        {pts.map((p, i) => <circle key={p.week} cx={x(i)} cy={y(p.rank)} r="4.5" fill={p.rank === 1 ? "var(--gold)" : "var(--paper)"} stroke="var(--gold)" strokeWidth="2" />)}
      </svg>
    </figure>
  );
}

export default async function ItemPage({ params }: { params: Promise<{ kind: string; slug: string }> }) {
  const { kind, slug } = await params;
  if (!isKind(kind)) notFound();
  const p = await item(kind, slug);
  if (!p) notFound();
  const k = kindInfo(kind);
  const people = PEOPLE_KINDS.includes(kind);
  const [voter, more] = await Promise.all([currentVoter(), p.latest ? weekChart(kind, p.latest, 12) : Promise.resolve({ rows: [], voters: 0 })]);
  const mine = voter ? (await myVotes(voter.id))[kind] : [];
  const now = p.weeks[0];
  const onNow = !!(now && now.week === p.latest);
  const mv = onNow ? movement(now.rank, p.weeks.find((w) => w.week === prevWeek(now.week))?.rank ?? null, p.weeks.length) : null;
  const peak = p.weeks.length ? Math.min(...p.weeks.map((w) => w.rank)) : null;
  const weeksAtPeak = peak ? p.weeks.filter((w) => w.rank === peak).length : 0;
  const share = p.voters > 0 ? Math.round((p.votes / p.voters) * 100) : 0;
  const chips = [
    p.year && !people ? String(p.year) : null,
    p.media.runtime ? (kind === "tv" ? `${p.media.runtime} min episodes` : `${Math.floor(p.media.runtime / 60)}h ${p.media.runtime % 60}m`) : null,
    p.media.seasons ? `${p.media.seasons} season${p.media.seasons > 1 ? "s" : ""}` : null,
    ...(p.media.genres ?? []),
  ].filter(Boolean) as string[];
  const credit = people || kind === "games";
  const others = more.rows.filter((r) => r.key !== p.key).slice(0, 10);

  return (
    <main id="main-content" className="it">
      <header className={`it-hero${p.media.backdrop ? "" : " is-cover"}`}>
        <div className="it-hero-bg" aria-hidden>
          {p.media.backdrop ? <img src={p.media.backdrop} alt="" referrerPolicy="no-referrer" /> : p.image_url ? <img className="is-blur" src={p.image_url} alt="" referrerPolicy="no-referrer" /> : null}
        </div>
        <div className="wrap it-hero-inner">
          {p.image_url && (
            <figure className={`it-art${people ? " is-person" : ""}`}>
              <img src={p.image_url} alt={people ? p.name : `${p.name} ${kind === "books" ? "cover" : "poster"}`} referrerPolicy="no-referrer" />
              {credit && p.image_credit && <figcaption>Photo: <a href={p.image_page ?? "#"} rel="noopener">{p.image_credit}</a>, Wikimedia Commons</figcaption>}
            </figure>
          )}
          <div className="it-copy">
            <Link className="hero-label" href={`/charts/${kind}`}>The Index · {k.label}{onNow ? ` · No. ${now.rank} this week` : ""}</Link>
            <h1>{p.name}</h1>
            {p.subtitle && <p className="hero-sub">{p.subtitle}</p>}
            {chips.length > 0 && <ul className="it-chips">{chips.map((c) => <li key={c}>{c}</li>)}</ul>}
            {p.overview && <p className="it-over">{p.overview}</p>}
            <div className="hero-actions">
              {p.media.trailer && <TrailerButton videoKey={p.media.trailer} title={p.name} />}
              {onNow && <BackButton kind={kind} itemKey={p.key} name={p.name} backed={mine.includes(p.key)} signedIn={!!voter} />}
            </div>
          </div>
        </div>
      </header>

      <div className="wrap it-body">
        <dl className="it-stats">
          <div><dt>This week</dt><dd>{onNow ? `#${now.rank}` : "–"}{mv && <small className={`ch-move is-${mv.tone}`}>{mv.label}</small>}</dd></div>
          <div><dt>Peak</dt><dd>{peak ? `#${peak}` : "–"}{weeksAtPeak > 1 ? <small>×{weeksAtPeak}</small> : null}</dd></div>
          <div><dt>Weeks on chart</dt><dd>{p.weeks.length}</dd></div>
          <div><dt>Fan backs</dt><dd>{p.voters > 0 ? `${share}%` : "–"}</dd></div>
        </dl>

        {p.media.trailer && (
          <section className="it-section" aria-labelledby="trailer">
            <h2 id="trailer">Trailer</h2>
            <TrailerInline videoKey={p.media.trailer} title={p.name} />
          </section>
        )}

        <section className="it-section it-graphs" aria-label="Chart run and buzz">
          <Run weeks={p.weeks} size={k.size} />
          <Spark days={p.days} />
        </section>

        {p.weeks.length > 0 && (
          <section className="it-section" aria-labelledby="hist">
            <h2 id="hist">Week by week</h2>
            <ol className="it-weeks">
              {p.weeks.map((w) => (
                <li key={w.week}><Link href={`/charts/${kind}?week=${w.week}`}><span>{weekLabel(w.week)}</span><b>#{w.rank}</b></Link></li>
              ))}
            </ol>
          </section>
        )}

        {others.length > 0 && (
          <section className="it-section home-rail" aria-labelledby="more">
            <div className="home-rail-head">
              <h2 id="more">Also on the <i>{k.label.toLowerCase()}</i> chart</h2>
              <Link href={`/charts/${kind}`}>All {k.size} →</Link>
            </div>
            <Rail label={`More ${k.label}`}>{others.map((r) => <PosterCard key={r.key} kind={kind} row={r} people={people} />)}</Rail>
          </section>
        )}

        <p className="grid-small ch-foot">
          <Link href={`/charts/${kind}`}>← This week’s {k.label.toLowerCase()} chart</Link>
          {p.title ? <> · <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`} rel="noopener">Wikipedia</a></> : null}
          {kind === "books" && p.ext_id ? <> · <a href={`https://openlibrary.org/works/${p.ext_id}`} rel="noopener">Open Library</a></> : null}
        </p>
      </div>
    </main>
  );
}

function prevWeek(week: string) {
  return new Date(Date.parse(week + "T00:00:00Z") - 7 * 86400000).toISOString().slice(0, 10);
}
