import Link from "next/link";
import InfoPage from "@/components/InfoPage";
import { brand } from "@/lib/brand";
export const metadata = { title: "Terms", alternates: { canonical: "/terms" } };
export default function Terms() {
  return (
    <InfoPage title="Terms of use." eyebrow="The Index">
      <p>Updated 22 December 2026</p>
      <p>This website is run by {brand.operator} under the name {brand.fullName}. It is in beta: charts, methods and features may change.</p>
      <h2>The charts</h2>
      <p>Charts are calculated automatically from third-party data and are provided as they are. They describe attention and popularity, not quality, and may contain mistakes.</p>
      <h2>Third-party data and images</h2>
      <p>Film and TV data comes from Wikidata and Wikimedia, and posters and popularity, when shown, from TMDB; this product uses the TMDB API but is not endorsed or certified by TMDB. Book data and covers come from Open Library. Photos come from Wikimedia Commons under the licences credited on each page. Showing an image here does not give you a licence to reuse it.</p>
      <h2>Fan backs and accounts</h2>
      <p>One account per person. Don’t use scripts, multiple email addresses or other tricks to cast backs; we may remove backs or accounts that do.</p>
      <h2>Acceptable use</h2>
      <p>Don’t interfere with the website, scrape it at a rate that affects other readers, or attempt unauthorised access.</p>
      <h2>Contact</h2>
      <p>Email <a href={`mailto:${brand.contactEmail}`}>{brand.contactEmail}</a>. See also our <Link href="/privacy">privacy information</Link>.</p>
    </InfoPage>
  );
}
