import Link from "next/link";
import { pastDays } from "@/grid/data";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "The Grid archive: every past movie puzzle",
  description: "Every past Grid, with the answers and the rarest picks for each day.",
  alternates: { canonical: "/grid/archive" },
};

export default async function GridArchive() {
  const days = await pastDays(120);
  return (
    <main id="main-content" className="wrap grid-page">
      <header className="page-head grid-head">
        <div>
          <span className="kicker kicker--ink">The Grid</span>
          <h1>Past <i className="signal-text">grids</i></h1>
          <p>Every finished puzzle, with all its answers and what players picked. <Link href="/grid">Play today’s grid</Link>.</p>
        </div>
      </header>
      {days.length === 0 ? <p>The archive fills up from the first grid onward.</p> : (
        <ul className="grid-archive">
          {days.map((d) => (
            <li key={d.day}>
              <Link href={`/grid/${d.day}`}>
                <b>#{d.number}</b>
                <span>{new Date(d.day + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</span>
                <span className="grid-small">{[...d.rows, ...d.cols].map((c) => c.label).join(" · ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
