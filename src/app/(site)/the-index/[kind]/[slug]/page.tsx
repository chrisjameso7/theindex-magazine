import Link from "next/link";
import { notFound } from "next/navigation";
import { changeLabel, compact, isKind, KINDS, monthLabel } from "@/people/core";
import { person } from "@/people/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ kind: string; slug: string }> }) {
  const { kind, slug } = await params;
  const p = isKind(kind) ? await person(kind, slug) : null;
  if (!p) return { title: "Not found" };
  return {
    title: `${p.name}: popularity and rank this month`,
    description: `How much attention ${p.name} is getting right now: daily trend, monthly rank on The Index and the fan vote.`,
    alternates: { canonical: `/the-index/${kind}/${slug}` },
  };
}

function Spark({ days }: { days: { day: string; views: number }[] }) {
  if (days.length < 2) return null;
  const w = 640, h = 180, pad = 6;
  const max = Math.max(...days.map((d) => d.views)), min = 0;
  const x = (i: number) => pad + (i / (days.length - 1)) * (w - pad * 2);
  const y = (v: number) => h - pad - ((v - min) / Math.max(1, max - min)) * (h - pad * 2);
  const line = days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.views).toFixed(1)}`).join(" ");
  const area = `${line} L${x(days.length - 1).toFixed(1)},${h - pad} L${x(0).toFixed(1)},${h - pad} Z`;
  const peak = days.reduce((a, b) => (b.views > a.views ? b : a));
  const pi = days.indexOf(peak);
  return (
    <figure className="ix-spark">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Daily page views over the last ${days.length} days, peaking at ${compact(peak.views)} on ${peak.day}`}>
        <path d={area} fill="var(--highlight)" />
        <path d={line} fill="none" stroke="var(--ink)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <circle cx={x(pi)} cy={y(peak.views)} r="5" fill="var(--signal)" stroke="var(--ink)" strokeWidth="1.5" />
      </svg>
      <figcaption>Daily English Wikipedia views, last {days.length} days. Peak: {compact(peak.views)} on {new Date(peak.day + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}.</figcaption>
    </figure>
  );
}

export default async function PersonPage({ params }: { params: Promise<{ kind: string; slug: string }> }) {
  const { kind, slug } = await params;
  if (!isKind(kind)) notFound();
  const p = await person(kind, slug);
  if (!p) notFound();
  const now = p.history.find((h) => h.month === p.month) ?? p.history[0];
  const perDay = now ? now.views / Math.max(1, now.days) : 0;
  const change = now && now.prev_days > 0 && now.prev_views > 0 ? Math.round(((now.views / now.days - now.prev_views / now.prev_days) / (now.prev_views / now.prev_days)) * 100) : null;
  const share = p.voters > 0 ? Math.round((p.votes / p.voters) * 100) : 0;
  const label = KINDS.find((k) => k.key === kind)!.label;

  return (
    <main id="main-content" className="wrap ix-page">
      <header className="page-head ix-head ix-person-head">
        {p.image_url && (
          <figure className="ix-photo">
            <img src={p.image_url} alt={p.name} referrerPolicy="no-referrer" />
            {p.image_credit && <figcaption>Photo: <a href={p.image_page ?? "#"} rel="noopener">{p.image_credit}</a>, via Wikimedia Commons</figcaption>}
          </figure>
        )}
        <div>
          <span className="kicker kicker--ink">The Index · {label}</span>
          <h1>{p.name}</h1>
          <p>
            {now ? <>Number <b>{now.rank}</b> in {label.toLowerCase()} for {monthLabel(now.month)}, with about <b>{compact(perDay)}</b> people looking them up a day ({changeLabel(change).toLowerCase()} on last month).</> : <>Not on a monthly chart yet.</>}
            {" "}{p.voters > 0 ? <>{share}% of this month’s voters backed them.</> : null}
          </p>
        </div>
      </header>

      <Spark days={p.days} />

      {p.history.length > 0 && (
        <section className="ix-history" aria-labelledby="hist">
          <h2 id="hist">Month by month</h2>
          <table>
            <thead><tr><th>Month</th><th>Rank</th><th>Attention a day</th></tr></thead>
            <tbody>
              {p.history.map((h) => (
                <tr key={h.month}><td>{monthLabel(h.month)}</td><td>#{h.rank}</td><td>{compact(h.views / Math.max(1, h.days))}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <p className="grid-small ix-foot">
        <Link href={`/the-index?kind=${kind}`}>← Back to this month’s {label.toLowerCase()} chart</Link> · <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`} rel="noopener">Wikipedia page</a>
      </p>
    </main>
  );
}
