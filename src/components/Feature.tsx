import Link from "next/link";
import { PEOPLE_KINDS, type Kind } from "@/people/core";
import type { WeekRow } from "@/people/data";
import { TrailerButton } from "./Trailer";

const clip = (t: string | null, n = 220) => (t && t.length > n ? t.slice(0, n - 3).replace(/\s+\S*$/, "") + "…" : t);
export function featureOf(kind: Kind, r: WeekRow, label: string): FeatureItem {
  return {
    href: `/charts/${kind}/${r.slug}`, label, name: r.name, subtitle: r.subtitle, overview: clip(r.overview),
    backdrop: r.media.backdrop ?? null, image: r.image, trailer: r.media.trailer ?? null, person: PEOPLE_KINDS.includes(kind),
  };
}

export type FeatureItem = {
  href: string; label: string; name: string; subtitle: string | null; overview: string | null;
  backdrop: string | null; image: string | null; trailer: string | null; person: boolean;
};

/** A number one, shown as a still beside its details. Text never sits on the picture. */
export default function Feature({ item, kind, heading = "h2" }: { item: FeatureItem; kind: Kind; heading?: "h1" | "h2" }) {
  const H = heading;
  const wide = !!item.backdrop;
  return (
    <section data-kind={kind} className={`ft${wide ? "" : " is-narrow"}`} aria-label={`${item.label}: ${item.name}`}>
      <div className={`ft-pic${item.person ? " is-person" : ""}`}>
        <Link href={item.href} tabIndex={-1} aria-hidden>
          {wide ? <img src={item.backdrop!} alt="" referrerPolicy="no-referrer" /> : item.image ? <img src={item.image} alt="" referrerPolicy="no-referrer" /> : <span className="ft-title">{item.name}</span>}
        </Link>
        {item.trailer && wide && <span className="ft-play"><TrailerButton videoKey={item.trailer} title={item.name} variant="icon" /></span>}
      </div>
      <div className="ft-copy">
        <p className="ft-label"><span className="tag">{item.label}</span></p>
        <H><Link href={item.href}>{item.name}</Link></H>
        {item.subtitle && <p className="ft-sub">{item.subtitle}</p>}
        {item.overview && <p className="ft-over">{item.overview}</p>}
        <div className="btns">
          {item.trailer && <TrailerButton videoKey={item.trailer} title={item.name} />}
          <Link className="btn" href={item.href}>Details</Link>
        </div>
      </div>
    </section>
  );
}
