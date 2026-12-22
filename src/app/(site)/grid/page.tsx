import Link from "next/link";
import GridGame from "@/components/GridGame";
import { addDays, gridDay } from "@/grid/core";
import { getPuzzle } from "@/grid/data";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "The Grid: a daily movie puzzle",
  description: "Nine squares, nine guesses. Name a film that fits both clues: the star, the director or the decade. The rarer your answer, the better your score.",
  alternates: { canonical: "/grid" },
  openGraph: { title: "The Grid by The Index", description: "A new 3x3 movie puzzle every day. How rare are your picks?" },
};

export default async function GridPage() {
  const today = gridDay();
  const puzzle = await getPuzzle(today);
  return (
    <main id="main-content" className="wrap grid-page">
      <header className="page-head grid-head">
        <div>
          <span className="kicker kicker--ink">A new puzzle every day</span>
          <h1>The <i className="signal-text">Grid</i></h1>
          <p>Name a film that fits both clues for each square. Nine squares, nine guesses. The fewer players who pick the same film as you, the better your score.</p>
        </div>
      </header>

      {puzzle ? (
        <GridGame day={puzzle.day} number={puzzle.number} rows={puzzle.rows} cols={puzzle.cols} />
      ) : (
        <section className="grid-soon">
          <h2>The first grid opens <i>soon.</i></h2>
          <p>We’re loading tens of thousands of film credits. Check back shortly.</p>
        </section>
      )}

      <section className="grid-how" aria-labelledby="how-title">
        <h2 id="how-title">How to play</h2>
        <ol>
          <li><b>Pick a square.</b> Each one sits where a row clue meets a column clue: an actor who starred in it, the director who made it, or the decade it came out.</li>
          <li><b>Name a film that fits both.</b> Start typing and choose from the list. A wrong answer costs a guess, and each film can only be used once per grid.</li>
          <li><b>Go rare.</b> After each right answer you see what share of players picked the same film. Your rarity score adds those up, so obscure deep cuts beat the obvious hit.</li>
          <li><b>Share it.</b> Post your grid without spoilers, then come back tomorrow. The grid changes at midnight New York time.</li>
        </ol>
        <p className="grid-small">
          <Link href={`/grid/${addDays(today, -1)}`}>Yesterday’s answers</Link> · <Link href="/grid/archive">All past grids</Link>
        </p>
        <p className="grid-small">Film credits come from <a href="https://www.wikidata.org/" rel="noopener">Wikidata</a>, the free knowledge base anyone can edit. Spotted a wrong credit? <Link href="/contact">Tell us</Link>.</p>
      </section>
    </main>
  );
}
