import Link from "next/link";
import { notFound } from "next/navigation";
import TmdbCredit from "@/components/TmdbCredit";
import { compact, isKind, kindInfo, PEOPLE_KINDS, weekLabel } from "@/people/core";
import { item } from "@/people/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ kind: string; slug: string }> }) {
  const { kind, slug } = await params;
  const p = isKind(kind) ? await item(kind, slug) : null;
  if (!p) return { title: "Not found" };
  const k = kindInfo(p.kind);
  const now = p.weeks[0];
  return {
    title: `${p.name}${p.year && !PEOPLE_KINDS.includes(p.kind) ? ` (${p.year})` : ""}: chart history`,
    description: `${p.name} on The Index ${k.label} chart${now ? `: number ${now.rank} for the week of ${weekLabel(now.week)}` : ""}. Weekly chart run, peak and trend.`,
    alternates: { canonical: `/charts/${kind}/${slug}` },
    openGraph: p.image_url ? { images: [p.image_url] } : undefined,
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
    <figure className="ix-spark">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Daily Wikipedia readers over ${days.length} days, peaking at ${compact(peak.views)}`}>
        <path d={area} fill="var(--highlight)" />
        <path d={line} fill="none" stroke="var(--ink)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <circle cx={x(days.indexOf(peak))} cy={y(peak.views)} r="5" fill="var(--signal)" stroke="var(--ink)" strokeWidth="1.5" />
      </svg>
      <figcaption>Daily English Wikipedia readers, last {days.length} days. Peak: {compact(peak.views)} on {new Date(peak.day + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}.</figcaption>
    </figure>
  );
}

/** Rank by week, Billboard style: lower is better, so the line is drawn upside down. */
function Run({ weeks, size }: { weeks: { week: string; rank: number }[]; size: number }) {
  const pts = [...weeks].reverse();
  if (pts.length < 2) return null;
  const w = 640, h = 140, pad = 10;
  const floor = Math.min(size, Math.max(10, Math.ceil(Math.max(...pts.map((p) => p.rank)) * 1.25)));
  const x = (i: number) => pad + (i / (pts.length - 1)) * (w - pad * 2);
  const y = (r: number) => pad + ((r - 1) / Math.max(1, floor - 1)) * (h - pad * 2);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.rank).toFixed(1)}`).join(" ");
  return (
    <figure className="ix-spark ch-run">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Weekly chart positions: ${pts.map((p) => p.rank).join(", ")}`}>
        <line x1={pad} x2={w - pad} y1={y(1)} y2={y(1)} stroke="var(--stone)" strokeDasharray="4 4" />
        <path d={line} fill="none" stroke="var(--ink)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        {pts.map((p, i) => <circle key={p.week} cx={x(i)} cy={y(p.rank)} r="4.5" fill={p.rank === 1 ? "var(--signal)" : "var(--white)"} stroke="var(--ink)" strokeWidth="1.5" />)}
      </svg>
      <figcaption>Chart run over the last {pts.length} weeks. Top of the box is number 1, bottom is number {floor}.</figcaption>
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
  const tmdb = kind === "films" || kind === "tv";
  const now = p.weeks[0];
  const onNow = now && now.week === p.latest;
  const peak = p.weeks.length ? Math.min(...p.weeks.map((w) => w.rank)) : null;
  const weeksAtPeak = peak ? p.weeks.filter((w) => w.rank === peak).length : 0;
  const share = p.voters > 0 ? Math.round((p.votes / p.voters) * 100) : 0;
  const source = tmdb ? "TMDB" : kind === "books" ? "Open Library" : "Wikimedia Commons";

  return (
    <main id="main-content" className="wrap ch-page">
      <header className={`ch-item${people ? " is-person" : ""}`}>
        {p.image_url && (
          <figure className={people ? "ix-photo" : "ch-cover"}>
            <img src={p.image_url} alt={people ? p.name : `${p.name} ${kind === "books" ? "cover" : "poster"}`} referrerPolicy="no-referrer" />
            <figcaption>
              {people || kind === "games"
                ? <>{p.image_credit ? <>Photo: <a href={p.image_page ?? "#"} rel="noopener">{p.image_credit}</a>, via </> : "Via "}{source}</>
                : <>{kind === "books" ? "Cover" : "Poster"} via {p.image_page ? <a href={p.image_page} rel="noopener">{source}</a> : source}</>}
            </figcaption>
          </figure>
        )}
        <div>
          <span className="kicker kicker--ink">The Index · {k.label}</span>
          <h1>{p.name}</h1>
          {p.subtitle && <p className="ch-sub">{p.subtitle}</p>}
          <dl className="ch-stats">
            <div><dt>This week</dt><dd>{onNow ? `#${now.rank}` : "–"}</dd></div>
            <div><dt>Peak</dt><dd>{peak ? `#${peak}` : "–"}{weeksAtPeak > 1 ? <small> ×{weeksAtPeak}</small> : null}</dd></div>
            <div><dt>Weeks on chart</dt><dd>{p.weeks.length}</dd></div>
            <div><dt>Fan backs</dt><dd>{p.voters > 0 ? `${share}%` : "–"}</dd></div>
          </dl>
          {p.overview && <p className="ch-overview">{p.overview}</p>}
        </div>
      </header>

      <Run weeks={p.weeks} size={k.size} />
      <Spark days={p.days} />

      {p.weeks.length > 0 && (
        <section className="ix-history" aria-labelledby="hist">
          <h2 id="hist">Week by week</h2>
          <table>
            <thead><tr><th>Week</th><th>Rank</th></tr></thead>
            <tbody>
              {p.weeks.map((w) => (
                <tr key={w.week}><td><Link href={`/charts/${kind}?week=${w.week}`}>{weekLabel(w.week)}</Link></td><td>#{w.rank}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <p className="grid-small ch-foot">
        <Link href={`/charts/${kind}`}>← This week’s {k.label.toLowerCase()} chart</Link>
        {p.title ? <> · <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`} rel="noopener">Wikipedia</a></> : null}
        {kind === "books" && p.ext_id ? <> · <a href={`https://openlibrary.org/works/${p.ext_id}`} rel="noopener">Open Library</a></> : null}
      </p>
      {tmdb && <TmdbCredit />}
    </main>
  );
}
