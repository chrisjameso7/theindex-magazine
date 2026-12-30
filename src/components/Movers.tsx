import Link from "next/link";
import { kindInfo, PEOPLE_KINDS, type Kind } from "@/people/core";
import type { WeekRow } from "@/people/data";

/** Billboard-style talking points: a big number, a picture and a name. */
export default function Movers({ items }: { items: { tag: string; stat: string; row: WeekRow & { kind: Kind } }[] }) {
  if (!items.length) return null;
  return (
    <section className="mv-grid" aria-labelledby="movers">
      <h2 id="movers" className="sec-title">This week’s movers</h2>
      <ul>
        {items.map(({ tag, stat, row }) => (
          <li key={tag} data-kind={row.kind}>
            <Link href={`/charts/${row.kind}/${row.slug}`}>
              <span className={`mvc-pic${PEOPLE_KINDS.includes(row.kind) ? " is-person" : ""}`}>
                {row.image ? <img src={row.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span>{row.name}</span>}
              </span>
              <span className="mvc-copy">
                <small>{tag}</small>
                <strong>{stat}</strong>
                <b>{row.name}</b>
                <em>No. {row.rank} in {kindInfo(row.kind).label}</em>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
