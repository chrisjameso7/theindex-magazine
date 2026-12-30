import Link from "next/link";
import { movement } from "@/people/core";
import type { WeekRow } from "@/people/data";
import { TrailerButton } from "./Trailer";

/** One entry in a row of posters: picture, then rank, movement and name underneath. */
export default function PosterCard({ kind, row, people }: { kind: string; row: WeekRow; people: boolean }) {
  const mv = movement(row.rank, row.lastWeek, row.weeks);
  return (
    <li className={`pc${people ? " is-person" : ""}`}>
      <div className="pc-pic">
        <Link href={`/charts/${kind}/${row.slug}`} tabIndex={-1} aria-hidden>
          {row.image ? <img src={row.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span>{row.name}</span>}
        </Link>
        {row.media.trailer && <span className="pc-play"><TrailerButton videoKey={row.media.trailer} title={row.name} variant="icon" /></span>}
      </div>
      <p className="pc-meta"><b>{row.rank}</b><span className={`mv is-${mv.tone}`}>{mv.label}</span></p>
      <Link className="pc-name" href={`/charts/${kind}/${row.slug}`}>{row.name}</Link>
    </li>
  );
}
