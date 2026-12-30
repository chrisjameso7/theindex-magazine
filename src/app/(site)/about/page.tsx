import Link from "next/link";
import InfoPage from "@/components/InfoPage";
import TmdbCredit from "@/components/TmdbCredit";
import { brand } from "@/lib/brand";
import { KINDS, VOTES_PER_CHART } from "@/people/core";
export const metadata = {
  title: "How the charts work",
  description: `How ${brand.fullName} ranks films, TV, books, games, actors and musicians every week.`,
  alternates: { canonical: "/about" },
};
export default function About() {
  return (
    <InfoPage title="How the charts work." eyebrow={`About ${brand.name}`}>
      <p className="standfirst">
        {brand.fullName} publishes weekly charts for films, TV, books and games, plus the actors and musicians
        people care about most. Think Billboard, but for everything you watch, read and play. It’s in beta, so
        the method will keep improving.
      </p>
      <h2>The charts</h2>
      <ul>
        {KINDS.map((k) => (
          <li key={k.key}><Link href={`/charts/${k.key}`}><b>{k.label}</b></Link>: top {k.size}, ranked from {k.source}.</li>
        ))}
      </ul>
      <h2>Chart weeks</h2>
      <p>
        A chart week runs Monday to Sunday (UTC). The current week’s chart is rebuilt every morning from the
        previous seven days of data, then frozen once the week ends. Each entry shows its position this week, last
        week, its best ever position (peak) and how many weeks it has spent on the chart.
      </p>
      <h2>How the score works</h2>
      <p>
        Films, TV, games, actors and musicians are ranked by how many people read their English Wikipedia page.
        When TMDB popularity is available for films and TV, it counts for 60% and readers for 40%.
        Books follow Open Library’s trending reads.
        Nobody can pay to move up a chart.
      </p>
      <h2>Fan backs</h2>
      <p>
        Signed-in readers can back up to {VOTES_PER_CHART} entries per chart each month. Backs are shown as a share
        of voters next to each entry. They are a fan signal only and do not change the rank.
      </p>
      <h2 id="credits">Data and credits</h2>
      <p>
        Film and TV popularity and posters, when shown: <a href="https://www.themoviedb.org/" rel="noopener">TMDB</a>. Book data and
        covers: <a href="https://openlibrary.org/" rel="noopener">Open Library</a>. Films, TV, people and games:{" "}
        <a href="https://www.wikidata.org/" rel="noopener">Wikidata</a>, readership from Wikimedia’s public
        pageview data, and photos from Wikimedia Commons under free licences, credited on each page.
      </p>
      <TmdbCredit />
      <p>
        Spotted something wrong? Email <a href={`mailto:${brand.contactEmail}`}>{brand.contactEmail}</a>.
      </p>
    </InfoPage>
  );
}
