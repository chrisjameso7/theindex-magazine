import Link from "next/link";
import { kindInfo, movement, type Kind } from "@/people/core";
import type { WeekRow } from "@/people/data";

/** A scrolling strip of this week's moves. The list is repeated once so the loop is seamless. */
export default function Ticker({ items }: { items: { kind: Kind; row: WeekRow }[] }) {
  if (items.length < 4) return null;
  const strip = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined}>
      {items.map(({ kind, row }) => {
        const mv = movement(row.rank, row.lastWeek, row.weeks);
        return (
          <li key={kind + row.key} data-kind={kind}>
            <Link href={`/charts/${kind}/${row.slug}`} tabIndex={hidden ? -1 : undefined}>
              <span className="tk-kind">{kindInfo(kind).label}</span>
              <span className={`tk-mv is-${mv.tone}`}>{mv.tone === "new" ? "NEW" : mv.label}</span>
              <b>{row.name}</b>
              <span className="tk-rank">No. {row.rank}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="tk" role="region" aria-label="This week’s moves">
      <div className="tk-track">{strip(false)}{strip(true)}</div>
    </div>
  );
}
