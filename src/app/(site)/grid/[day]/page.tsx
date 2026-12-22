import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { addDays, clueText, gridDay, isDay } from "@/grid/core";
import { dayAnswers } from "@/grid/data";

export const dynamic = "force-dynamic";
const pretty = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export async function generateMetadata({ params }: { params: Promise<{ day: string }> }) {
  const { day } = await params;
  return {
    title: `The Grid answers for ${isDay(day) ? pretty(day) : "this day"}`,
    description: "Every correct answer for this day’s Grid, the most popular picks and the rarest ones.",
    alternates: { canonical: `/grid/${day}` },
  };
}

export default async function GridAnswers({ params }: { params: Promise<{ day: string }> }) {
  const { day } = await params;
  if (!isDay(day)) notFound();
  if (day >= gridDay()) redirect("/grid");
  const a = await dayAnswers(day).catch(() => null);
  if (!a) notFound();
  const label = (i: number) => {
    const r = a.rows[Math.floor(i / 3)], c = a.cols[i % 3];
    return `${clueText(r).pre} ${r.label} · ${clueText(c).pre} ${c.label}`;
  };
  return (
    <main id="main-content" className="wrap grid-page">
      <header className="page-head grid-head">
        <div>
          <span className="kicker kicker--ink">The Grid #{a.number} · {pretty(day)}</span>
          <h1>Answers <i className="signal-text">and rare picks</i></h1>
          <p>
            {a.players > 0 ? <>{a.players.toLocaleString("en-US")} people played this grid. </> : null}
            Here is every film that fitted each square, with the share of players who chose it. The rarest right answers score best.
          </p>
        </div>
      </header>

      <div className="grid-answers">
        {a.cells.map((cell, i) => {
          const picked = cell.answers.filter((x) => x.n > 0);
          const rarest = picked.length > 1 ? picked[picked.length - 1] : null;
          return (
            <section key={i} className="grid-answer">
              <h2>{label(i)}</h2>
              <p className="grid-small">{cell.answers.length} films fit this square{cell.total ? `, and players found ${picked.length} of them` : ""}.</p>
              {picked.length > 0 && (
                <p>
                  Most picked: <b>{picked[0].title}</b> ({Math.round((picked[0].n / cell.total) * 100)}%)
                  {rarest && <> · Rarest right answer: <b>{rarest.title}</b> ({Math.max(1, Math.round((rarest.n / cell.total) * 100))}%)</>}
                </p>
              )}
              <details>
                <summary>All {cell.answers.length} answers</summary>
                <ul>
                  {cell.answers.map((f) => (
                    <li key={f.id}>{f.title} <span className="grid-year">({f.year}){cell.total ? ` · ${Math.round((f.n / cell.total) * 100)}%` : ""}</span></li>
                  ))}
                </ul>
              </details>
            </section>
          );
        })}
      </div>

      <p className="grid-small grid-nav">
        <Link href={`/grid/${addDays(day, -1)}`}>← Previous day</Link>
        {addDays(day, 1) < gridDay() ? <Link href={`/grid/${addDays(day, 1)}`}>Next day →</Link> : <Link href="/grid">Play today’s grid →</Link>}
      </p>
    </main>
  );
}
