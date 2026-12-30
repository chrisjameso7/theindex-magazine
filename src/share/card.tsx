// Share cards: the week's top entries as a picture, drawn with next/og (flexbox only, no CSS files).
import { KIND_COLOR, kindInfo, movement, PEOPLE_KINDS, weekLabel, type Kind } from "@/people/core";

export const SIZES = {
  post: { width: 1080, height: 1350, top: 5 },
  story: { width: 1080, height: 1920, top: 10 },
  wide: { width: 1200, height: 630, top: 5 },
} as const;
export type Size = keyof typeof SIZES;
export const isSize = (s: string): s is Size => Object.hasOwn(SIZES, s);

/** `picture` is a data URI; `credit` is who made it, shown whenever the picture is. */
type Pictured = { picture: string | null; credit: string | null };
export type CardRow = { name: string; rank: number; lastWeek: number | null; weeks: number } & Pictured;
export type ChartCard = { kind: Kind; week: string; rows: CardRow[] };
export type OnesCard = { week: string; ones: ({ kind: Kind; name: string } & Pictured)[] };

const INK = "#0e0e0e";
const PAPER = "#ececec";
const row = { display: "flex", alignItems: "center" } as const;
const serif = { fontFamily: "Serif", fontWeight: 400 } as const;
const oneLine = { display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;

function Logo({ size, on }: { size: number; on: "colour" | "dark" }) {
  const hand = on === "dark" ? PAPER : INK;
  return (
    <div style={{ ...row, gap: size * 0.3, color: hand }}>
      <svg width={size * 1.15} height={size * 1.15} viewBox="0 0 48 48">
        <rect x="2" y="12" width="22" height="26" rx="7" fill={hand} />
        <rect x="18" y="15" width="28" height="9" rx="4.5" fill={on === "dark" ? "#ff5a1f" : PAPER} />
      </svg>
      <div style={{ ...serif, display: "flex", fontSize: size, lineHeight: 1 }}>
        <span>the</span><span style={{ fontStyle: "italic", marginLeft: size * 0.2 }}>index</span>
      </div>
    </div>
  );
}

function Move({ r, size }: { r: CardRow; size: number }) {
  const mv = movement(r.rank, r.lastWeek, r.weeks);
  const steps = r.lastWeek == null ? 0 : Math.abs(r.lastWeek - r.rank);
  const label = mv.tone === "same" ? "=" : mv.tone === "up" || mv.tone === "down" ? String(steps) : mv.label;
  return (
    <div style={{ ...row, gap: size * 0.25, fontSize: size, flexShrink: 0 }}>
      {mv.tone === "up" || mv.tone === "down" ? (
        <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 10 10"><path d={mv.tone === "up" ? "M5 1 10 9H0Z" : "M5 9 0 1h10Z"} fill={INK} /></svg>
      ) : null}
      <span>{label}</span>
    </div>
  );
}

/** Long names step down in size so a title never runs off the card. */
export function fit(name: string, big: number) {
  const n = name.length, longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  const scale = n <= 16 ? 1 : n <= 26 ? 0.82 : n <= 42 ? 0.64 : 0.5;
  return Math.round(big * Math.min(scale, longest > 11 ? 11 / longest : 1));
}

const square = (kind: Kind) => PEOPLE_KINDS.includes(kind) || kind === "games";

function Picture({ kind, src, w }: { kind: Kind; src: string | null; w: number }) {
  if (!src) return null;
  const h = square(kind) ? w : Math.round(w * 1.5);
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img src={src} width={w} height={h} style={{ width: w, height: h, objectFit: "cover", objectPosition: "50% 20%", borderRadius: PEOPLE_KINDS.includes(kind) ? w : 0, flexShrink: 0 }} />;
}

/** A small picture beside a name. With no picture, a tint and an initial keep the names in line. */
function Thumb({ kind, r, h }: { kind: Kind; r: CardRow; h: number }) {
  const w = square(kind) ? h : Math.round(h / 1.5);
  if (r.picture) return <Picture kind={kind} src={r.picture} w={w} />;
  return (
    <div style={{ ...serif, display: "flex", alignItems: "center", justifyContent: "center", width: w, height: h, flexShrink: 0, background: "rgba(0,0,0,.14)", borderRadius: PEOPLE_KINDS.includes(kind) ? h : 0, fontSize: h * 0.5, lineHeight: 1 }}>{r.name.slice(0, 1)}</div>
  );
}

function Rows({ kind, rows, h, name, rank }: { kind: Kind; rows: CardRow[]; h: number; name: number; rank: number }) {
  const pictures = rows.some((r) => r.picture);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
      {rows.map((r) => (
        <div key={r.rank} style={{ ...row, height: h, borderTop: "2px solid rgba(0,0,0,.28)", gap: 22 }}>
          <span style={{ ...serif, fontSize: rank, width: rank * 1.05, lineHeight: 1, flexShrink: 0 }}>{r.rank}</span>
          {pictures ? <Thumb kind={kind} r={r} h={h - 16} /> : null}
          <span style={{ ...oneLine, fontSize: name, flexGrow: 1, flexBasis: 0 }}>{r.name}</span>
          <Move r={r} size={Math.round(name * 0.78)} />
        </div>
      ))}
    </div>
  );
}

/** "Name / licence", with a very long name cut so ten credits still fit. */
const short = (credit: string) => {
  const [, who, licence] = /^(.*) \/ ([^/]+)$/.exec(credit) ?? [];
  return who && who.length > 36 ? `${who.slice(0, 34).trimEnd()}… / ${licence}` : credit;
};

/** One line naming everyone whose picture is on the card, each once. */
export function creditLine(items: ({ kind: Kind } & Pictured)[]): string | null {
  const shown = items.filter((i) => i.picture && i.credit);
  const from = (c: string) => shown.some((i) => i.credit === c);
  const photos = [...new Set(shown.map((i) => i.credit!).filter((c) => c !== "TMDB" && c !== "Open Library").map(short))];
  const parts = [
    photos.length ? `${photos.length > 1 ? "Photos" : "Photo"}: ${photos.join(", ")}` : null,
    from("Open Library") ? "Covers: Open Library" : null,
    from("TMDB") ? "Posters: TMDB" : null,
  ].filter(Boolean);
  return parts.length ? parts.join(". ") : null;
}

function Credit({ text, size = 16 }: { text: string | null; size?: number }) {
  return text ? <span style={{ fontSize: size, fontWeight: 600, opacity: 0.75, lineHeight: 1.25 }}>{text}</span> : null;
}

export function chartCard(c: ChartCard, size: Size) {
  const k = kindInfo(c.kind);
  const [first, ...rest] = c.rows;
  const base = { display: "flex", width: "100%", height: "100%", background: KIND_COLOR[c.kind], color: INK, fontFamily: "Sans", fontWeight: 700 } as const;
  const where = `lumiereindex.com/charts/${c.kind}`;
  const credit = creditLine(c.rows.map((r) => ({ kind: c.kind, picture: r.picture, credit: r.credit })));

  if (size === "wide")
    return (
      <div style={{ ...base, padding: "48px 56px", gap: 56 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 440, flexShrink: 0 }}>
          <Logo size={40} on="colour" />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ ...serif, fontSize: 178, lineHeight: 0.85, letterSpacing: -4 }}>{k.label}</span>
            <span style={{ fontSize: 28, marginTop: 30 }}>The week’s top {c.rows.length}</span>
            <span style={{ fontSize: 22, fontWeight: 600, marginTop: 4, opacity: 0.75 }}>{weekLabel(c.week)}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 22, fontWeight: 600 }}>lumiereindex.com</span>
            <Credit text={credit} size={13} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flexGrow: 1, flexBasis: 0 }}>
          <div style={{ ...row, gap: 28, height: 212 }}>
            <Picture kind={c.kind} src={first.picture} w={square(c.kind) ? 196 : 138} />
            <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexBasis: 0 }}>
              <span style={{ fontSize: 24 }}>No. 1</span>
              <span style={{ ...serif, fontSize: fit(first.name, first.picture ? 76 : 100), lineHeight: 0.98, marginTop: 6 }}>{first.name}</span>
            </div>
          </div>
          <Rows kind={c.kind} rows={rest} h={74} name={31} rank={46} />
        </div>
      </div>
    );

  const story = size === "story";
  const art = square(c.kind) ? (story ? 280 : 330) : story ? 200 : 220;
  return (
    // Phones cover the top and bottom of a story with their own buttons, so those edges stay empty.
    <div style={{ ...base, flexDirection: "column", justifyContent: "space-between", padding: story ? "220px 72px 200px" : "60px 72px 52px" }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ ...row, justifyContent: "space-between" }}>
          <Logo size={48} on="colour" />
          <span style={{ fontSize: 26, fontWeight: 600 }}>{weekLabel(c.week)}</span>
        </div>
        <span style={{ ...serif, fontSize: story ? 230 : 270, lineHeight: 0.85, letterSpacing: -7, marginTop: story ? 34 : 40 }}>{k.label}</span>
        <span style={{ fontSize: 34, marginTop: story ? 34 : 40 }}>The week’s top {c.rows.length}</span>
      </div>
      <div style={{ ...row, gap: 44, width: "100%" }}>
        <Picture kind={c.kind} src={first.picture} w={art} />
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexBasis: 0 }}>
          <span style={{ fontSize: 34 }}>No. 1</span>
          <span style={{ ...serif, fontSize: fit(first.name, first.picture ? 118 : 168), lineHeight: 0.95, marginTop: 10 }}>{first.name}</span>
        </div>
      </div>
      <Rows kind={c.kind} rows={rest} h={story ? 70 : 86} name={story ? 34 : 40} rank={story ? 48 : 60} />
      <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
        <span style={{ fontSize: 26 }}>{where}</span>
        <Credit text={credit} />
      </div>
    </div>
  );
}

export function onesCard(c: OnesCard, size: Size) {
  const wide = size === "wide", story = size === "story";
  const pad = wide ? 56 : 72;
  const stripe = Math.floor((wide ? 630 : story ? 1020 : 850) / c.ones.length);
  const credit = creditLine(c.ones);
  return (
    <div style={{ display: "flex", flexDirection: wide ? "row" : "column", width: "100%", height: "100%", background: INK, color: PAPER, fontFamily: "Sans", fontWeight: 700, padding: story ? "230px 0 250px" : 0 }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flexGrow: wide ? 0 : 1, padding: wide ? "48px 28px 48px 56px" : `${story ? 0 : 56}px ${pad}px 40px`, width: wide ? 420 : "100%", flexShrink: 0 }}>
        <div style={{ ...row, justifyContent: "space-between" }}>
          <Logo size={wide ? 40 : 48} on="dark" />
          {wide ? null : <span style={{ fontSize: 26, fontWeight: 600 }}>{weekLabel(c.week)}</span>}
        </div>
        <span style={{ ...serif, fontSize: wide ? 122 : 190, lineHeight: 0.86, letterSpacing: -4, marginTop: wide ? 0 : 40 }}>Number ones</span>
        {wide ? <div style={{ display: "flex", flexDirection: "column", fontSize: 22 }}><span>{weekLabel(c.week)}</span><span style={{ fontWeight: 600, opacity: 0.75, marginBottom: 6 }}>lumiereindex.com</span><Credit text={credit} size={13} /></div> : null}
      </div>
      <div style={{ display: "flex", flexDirection: "column", ...(wide ? { flexGrow: 1, flexBasis: 0 } : { width: "100%", flexShrink: 0 }) }}>
        {c.ones.map((o) => (
          <div key={o.kind} style={{ ...row, background: KIND_COLOR[o.kind], color: INK, height: stripe, paddingLeft: wide ? 40 : pad, gap: 24 }}>
            <span style={{ fontSize: wide ? 24 : 32, width: wide ? 100 : 150, flexShrink: 0 }}>{kindInfo(o.kind).label}</span>
            <span style={{ ...serif, ...oneLine, fontSize: wide ? 56 : 80, lineHeight: 1.15, flexGrow: 1, flexBasis: 0 }}>{o.name}</span>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            {o.picture ? <img src={o.picture} width={wide ? 150 : 220} height={stripe} style={{ width: wide ? 150 : 220, height: stripe, objectFit: "cover", objectPosition: "50% 20%", flexShrink: 0 }} /> : null}
          </div>
        ))}
      </div>
      {wide ? null : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: `28px ${pad}px ${story ? 0 : 36}px` }}>
          <span style={{ fontSize: 26 }}>lumiereindex.com</span>
          <Credit text={credit} />
        </div>
      )}
    </div>
  );
}
