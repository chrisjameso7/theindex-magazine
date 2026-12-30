import Link from "next/link";
import BrandLogo from "./BrandLogo";
import { brand } from "@/lib/brand";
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
          <Link href="/about#credits">Data credits</Link>
          <Link href="/grid">The Grid</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
        <p className="footer-legal">
          © 2026 Lumiere Media. The Index is in beta.
        </p>
      </div>
    </footer>
  );
}
