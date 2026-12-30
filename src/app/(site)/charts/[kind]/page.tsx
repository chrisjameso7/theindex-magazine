import Link from "next/link";
import { notFound } from "next/navigation";
import ShareCard from "@/components/ShareCard";
import ChartBoard from "@/components/ChartBoard";
import Feature, { featureOf } from "@/components/Feature";
import { isKind, isWeek, kindInfo, KINDS, PEOPLE_KINDS, weekLabel } from "@/people/core";
import { cardVersion, chartWeeks, currentVoter, latestWeek, myVotes, weekChart } from "@/people/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ week?: string }> }) {
  const [{ kind }, { week }] = await Promise.all([params, searchParams]);
  if (!isKind(kind)) return { title: "Not found" };
  const k = kindInfo(kind);
  const title = `The ${k.label} chart: this week’s top ${k.size}`;
  const description = `The ${k.size} biggest ${k.noun}s this week, ranked from ${k.source}. Last week, peak and weeks on chart, updated daily.`;
  const shown = week && isWeek(week) ? week : await latestWeek(kind);
  const v = await cardVersion(kind, shown);
  const card = v ? `/share/${kind}/wide?week=${shown}&v=${v}` : "/brand/og.png";
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: card, width: 1200, height: 630, alt: `This week’s top 5 in ${k.label}` }] },
    twitter: { card: "summary_large_image" as const, images: [card] },
    alternates: { canonical: `/charts/${kind}` },
  };
}

export default async function ChartPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ week?: string }> }) {
  const { kind } = await params;
  if (!isKind(kind)) notFound();
  const { week: asked } = await searchParams;
  const k = kindInfo(kind);
  const [latest, weeks, voter] = await Promise.all([latestWeek(kind), chartWeeks(kind), currentVoter()]);
  const week = asked && isWeek(asked) && weeks.includes(asked) ? asked : latest;
  const { rows, voters } = week ? await weekChart(kind, week, k.size) : { rows: [], voters: 0 };
  const mine = voter ? (await myVotes(voter.id))[kind] : [];
  const current = week != null && week === latest;
  const i = week ? weeks.indexOf(week) : -1;
  const older = i >= 0 ? weeks[i + 1] : undefined;
  const newer = i > 0 ? weeks[i - 1] : undefined;
  const top = rows[0];
  const cardV = await cardVersion(kind, week);
  const people = PEOPLE_KINDS.includes(kind);

  return (
    <main id="main-content" className="ch-page" data-kind={kind}>
      <div className="ch-band">
        <div className="wrap">
      <nav className="ch-tabs" aria-label="Charts">
        {KINDS.map((x) => (
          <Link key={x.key} href={`/charts/${x.key}`} className={x.key === kind ? "is-on" : ""} aria-current={x.key === kind ? "page" : undefined}>{x.label}</Link>
        ))}
      </nav>
      <header className="ch-head">
        <h1>{k.label} <span className="ch-size">Top {k.size}</span></h1>
        <p>{week ? <>{weekLabel(week)}. </> : null}Ranked from {k.source}. {current ? "Updates every morning until Sunday." : "Final chart for this week."}</p>
        {week && (
          <p className="ch-weeknav">
            {older ? <Link href={`/charts/${kind}?week=${older}`}>← Week before</Link> : <span />}
            {newer ? <Link href={newer === latest ? `/charts/${kind}` : `/charts/${kind}?week=${newer}`}>Week after →</Link> : null}
          </p>
        )}
        {week && cardV && top && (
          <ShareCard key={week} card={kind} name={`the ${k.label} chart`} path={current ? `/charts/${kind}` : `/charts/${kind}?week=${week}`}
            query={`?week=${week}&v=${cardV}`} label="Share this chart"
            text={current ? `${top.name} is No. 1 on this week’s ${k.label} chart.` : `${top.name} was No. 1 on the ${k.label} chart, ${weekLabel(week)}.`} />
        )}
      </header>
        </div>
      </div>
      <div className="wrap">
      {top && current && <Feature kind={kind} item={featureOf(kind, top, `No. 1 this week${top.weeks > 1 ? `, ${top.weeks} weeks on the chart` : ""}`)} />}
      {rows.length > 0 ? (
        <ChartBoard kind={kind} rows={rows.map((r) => ({ ...r, trailer: r.media.trailer ?? null }))} voters={voters} mine={mine} signedIn={!!voter} current={current} people={people} />
      ) : (
        <p className="ch-empty">The first {k.label.toLowerCase()} chart is being compiled. Check back tomorrow morning.</p>
      )}
      <p className="grid-small ch-foot">How it works: <Link href="/about">read how the charts are made</Link>. Backs are fan votes and don’t change the rank.</p>
      </div>
    </main>
  );
}
