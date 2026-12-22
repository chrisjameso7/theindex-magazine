import Link from "next/link";
import { movement } from "@/people/core";
import type { WeekRow } from "@/people/data";
import { TrailerButton } from "./Trailer";

/** One entry in a rail: big rank number, poster, movement, and a trailer button when there is one. */
export default function PosterCard({ kind, row, people }: { kind: string; row: WeekRow; people: boolean }) {
  const mv = movement(row.rank, row.lastWeek, row.weeks);
  return (
    <li className={`pc${people ? " is-person" : ""}`}>
      <span className="pc-rank" aria-hidden>{row.rank}</span>
      <div className="pc-card">
        <Link className="pc-art" href={`/charts/${kind}/${row.slug}`} aria-label={`${row.name}, number ${row.rank}`}>
          {row.image ? <img src={row.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span className="pc-blank">{row.name}</span>}
          <span className={`pc-move ch-move is-${mv.tone}`}>{mv.label}</span>
        </Link>
        {row.media.trailer && <span className="pc-play"><TrailerButton videoKey={row.media.trailer} title={row.name} variant="icon" /></span>}
        <Link className="pc-name" href={`/charts/${kind}/${row.slug}`}>{row.name}</Link>
      </div>
    </li>
  );
}
