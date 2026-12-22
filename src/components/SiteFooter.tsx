import Link from "next/link";
import BrandLogo from "./BrandLogo";
import { brand } from "@/lib/brand";
import { TMDB_NOTICE, TmdbLogo } from "./TmdbCredit";
export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <div className="footer-brand">
          <Link href="/" aria-label={`${brand.fullName} home`}>
            <BrandLogo />
          </Link>
          <p>{brand.tagline}</p>
        </div>
        <nav className="footer-links" aria-label="Site information">
          <Link href="/about">About the charts</Link>
          <Link href="/grid">The Grid</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
        <div className="footer-credits">
          <a href="https://www.themoviedb.org/" rel="noopener" aria-label="The Movie Database (TMDB)" className="tmdb-logo">
            <TmdbLogo size={40} />
          </a>
          <p>
            {TMDB_NOTICE} Film and TV data and posters from TMDB.
            Book data and covers from <a href="https://openlibrary.org/" rel="noopener">Open Library</a>. People and games data from
            {" "}<a href="https://www.wikidata.org/" rel="noopener">Wikidata</a>; readership from Wikipedia; photos from Wikimedia Commons, credited on each page.
          </p>
        </div>
        <p className="footer-legal">
          © 2026 Lumiere Media. The Index is in beta.
        </p>
      </div>
    </footer>
  );
}
