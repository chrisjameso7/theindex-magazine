import Link from "next/link";
import { notFound } from "next/navigation";
import ChartBoard from "@/components/ChartBoard";
import { isKind, isWeek, kindInfo, KINDS, PEOPLE_KINDS, weekLabel } from "@/people/core";
import { chartWeeks, currentVoter, latestWeek, myVotes, weekChart } from "@/people/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!isKind(kind)) return { title: "Not found" };
  const k = kindInfo(kind);
  return {
    title: `The ${k.label} chart: this week’s top ${k.size}`,
    description: `The ${k.size} biggest ${k.noun}s this week, ranked from ${k.source}. Last week, peak and weeks on chart, updated daily.`,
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

  return (
    <main id="main-content" className="wrap ch-page">
      <nav className="ch-tabs" aria-label="Charts">
        {KINDS.map((x) => (
          <Link key={x.key} href={`/charts/${x.key}`} className={x.key === kind ? "is-on" : ""} aria-current={x.key === kind ? "page" : undefined}>{x.label}</Link>
        ))}
      </nav>
      <header className="ch-head">
        <span className="kicker kicker--ink">The Index · {k.label} {k.size}</span>
        <h1>The {k.label} chart</h1>
        <p>{week ? <>Week of {weekLabel(week)}. </> : null}The {k.size} biggest {k.noun}s of the week, ranked from {k.source}. {current ? "This week’s chart updates every morning until Sunday." : "This is a past week; it no longer changes."}</p>
        {week && (
          <p className="ch-weeknav">
            {older ? <Link href={`/charts/${kind}?week=${older}`}>← Week before</Link> : <span />}
            {newer ? <Link href={newer === latest ? `/charts/${kind}` : `/charts/${kind}?week=${newer}`}>Week after →</Link> : null}
          </p>
        )}
      </header>
      {rows.length > 0 ? (
        <ChartBoard kind={kind} rows={rows} voters={voters} mine={mine} signedIn={!!voter} current={current} people={PEOPLE_KINDS.includes(kind)} />
      ) : (
        <p className="ch-empty">The first {k.label.toLowerCase()} chart is being compiled. Check back tomorrow morning.</p>
      )}
      <p className="grid-small ch-foot">How it works: <Link href="/about">read how the charts are made</Link>. Backs are fan votes and don’t change the rank.</p>
    </main>
  );
}
