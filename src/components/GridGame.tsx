"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clueText, GUESSES, rarityScore, searchFilms, shareText, type Clue } from "@/grid/core";

type FilmRow = [string, string, number, number];
type Cell = { id: string; title: string; year: number; pct: number } | null;
type Saved = { cells: Cell[]; left: number; done: boolean; started: boolean; finished: boolean };
const fresh = (): Saved => ({ cells: Array(9).fill(null), left: GUESSES, done: false, started: false, finished: false });

function pid() {
  try {
    let id = localStorage.getItem("grid:pid");
    if (!id) { id = crypto.randomUUID(); localStorage.setItem("grid:pid", id); }
    return id;
  } catch { return ""; }
}
const send = (day: string, type: string) => {
  const id = pid();
  if (!id) return;
  fetch("/api/grid/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ day, type, pid: id }), keepalive: true }).catch(() => {});
};

function untilMidnightNY() {
  const now = new Date();
  const ny = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const next = new Date(ny); next.setHours(24, 0, 0, 0);
  const s = Math.max(0, Math.floor((next.getTime() - ny.getTime()) / 1000));
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}

export default function GridGame({ day, number, rows, cols }: { day: string; number: number; rows: Clue[]; cols: Clue[] }) {
  const key = `grid:${day}`;
  const [s, setS] = useState<Saved>(fresh);
  const [films, setFilms] = useState<FilmRow[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [clock, setClock] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try { const raw = localStorage.getItem(key); if (raw) setS({ ...fresh(), ...JSON.parse(raw) }); } catch {}
    fetch("/api/grid/films").then((r) => r.json()).then(setFilms).catch(() => setFilms([]));
  }, [key]);
  const save = useCallback((next: Saved) => { setS(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch {} }, [key]);
  useEffect(() => { if (s.done) { setClock(untilMidnightNY()); const t = setInterval(() => setClock(untilMidnightNY()), 30000); return () => clearInterval(t); } }, [s.done]);
  useEffect(() => { if (open !== null) setTimeout(() => input.current?.focus(), 30); }, [open]);

  const used = useMemo(() => new Set(s.cells.filter(Boolean).map((c) => c!.id)), [s.cells]);
  const results = useMemo(() => (films && query.length >= 2 ? searchFilms(films, query, 8) : []), [films, query]);
  const pcts = s.cells.map((c) => (c ? c.pct : null));

  const finish = (next: Saved) => {
    if (!next.finished) { send(day, "finish"); next = { ...next, finished: true }; }
    return { ...next, done: true };
  };

  async function guess(f: FilmRow) {
    if (open === null || busy || s.done) return;
    setBusy(true); setNote("");
    let next = s;
    if (!s.started) { send(day, "start"); next = { ...next, started: true }; }
    try {
      const r = await fetch("/api/grid/guess", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ day, cell: open, film: f[0] }) });
      const j = (await r.json()) as { ok?: boolean; pct?: number; error?: string };
      if (j.error) { setNote(j.error); setBusy(false); return; }
      const cells = [...next.cells];
      if (j.ok) cells[open] = { id: f[0], title: f[1], year: f[2], pct: j.pct ?? 100 };
      next = { ...next, cells, left: next.left - 1 };
      if (j.ok) { setOpen(null); setQuery(""); } else setNote(`${f[1]} doesn’t fit both clues.`);
      if (next.left <= 0 || cells.every(Boolean)) { next = finish(next); setOpen(null); }
      save(next);
    } catch {
      setNote("Couldn’t reach the server. Try again.");
    }
    setBusy(false);
  }

  async function share() {
    const text = shareText(number, pcts, "lumiereindex.com/grid");
    send(day, "share");
    try {
      if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch {}
  }

  const header = (c: Clue, side: "row" | "col") => {
    const t = clueText(c);
    return (
      <div className={`grid-clue grid-clue--${side} grid-clue--${c.type}${t.main.split(" ").some((w) => w.length > 9) || t.main.length > 18 ? " is-long" : ""}`}>
        <span>{t.pre}</span>
        <b>{t.main}</b>
      </div>
    );
  };
  const got = s.cells.filter(Boolean).length;

  return (
    <div className="grid-game">
      <div className="grid-board" role="grid" aria-label={`The Grid #${number}`}>
        <div className="grid-corner" aria-hidden>
          <span>No.</span>
          <b>{number}</b>
        </div>
        {cols.map((c, i) => <div key={"c" + i} role="columnheader">{header(c, "col")}</div>)}
        {rows.map((r, ri) => (
          <div key={"r" + ri} className="grid-row" role="row">
            <div role="rowheader">{header(r, "row")}</div>
            {cols.map((c, ci) => {
              const i = ri * 3 + ci;
              const cell = s.cells[i];
              return (
                <button
                  key={i}
                  role="gridcell"
                  className={`grid-cell${cell ? " is-filled" : ""}${open === i ? " is-open" : ""}`}
                  disabled={!!cell || s.done}
                  onClick={() => { setOpen(i); setQuery(""); setNote(""); }}
                  aria-label={cell ? `${cell.title}, picked by ${cell.pct}% of players` : `${clueText(r).pre} ${r.label} and ${clueText(c).pre.toLowerCase()} ${c.label}`}
                >
                  {cell ? (
                    <>
                      <span className="grid-cell-title">{cell.title}</span>
                      <span className="grid-cell-pct">{cell.pct}%</span>
                    </>
                  ) : s.done ? <span className="grid-cell-miss">—</span> : <span className="grid-cell-plus" aria-hidden>+</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="grid-status">
        <span><b>{s.left}</b> {s.left === 1 ? "guess" : "guesses"} left</span>
        <span>Rarity <b>{rarityScore(pcts)}</b></span>
        {!s.done && got > 0 && (
          <button className="grid-link" onClick={() => save(finish(s))}>Give up</button>
        )}
      </div>

      {s.done && (
        <section className="grid-done" aria-live="polite">
          <h2>{got === 9 ? <>Immaculate. <i>9/9.</i></> : <>{got}/9 <i>today.</i></>}</h2>
          <p>Rarity score {rarityScore(pcts)}. Lower is better: it adds up the share of players who picked the same films as you, and every empty square counts 100.</p>
          <div className="grid-done-actions">
            <button className="pill pill--signal" onClick={share}>{copied ? "Copied" : "Share your grid"}</button>
            <span className="grid-next">Next grid in {clock}</span>
          </div>
          <p className="grid-small">Every answer, and what everyone else picked, goes up after midnight New York time on <Link href={`/grid/${day}`}>today’s answers page</Link>.</p>
        </section>
      )}

      {open !== null && (
        <div className="grid-sheet" role="dialog" aria-modal="true" aria-label="Pick a film" onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
          <div className="grid-sheet-panel">
            <div className="grid-sheet-head">
              <p>
                {clueText(rows[Math.floor(open / 3)]).pre} <b>{rows[Math.floor(open / 3)].label}</b>
                <br />
                {clueText(cols[open % 3]).pre} <b>{cols[open % 3].label}</b>
              </p>
              <button className="grid-x" onClick={() => setOpen(null)} aria-label="Close">×</button>
            </div>
            <input
              ref={input}
              className="grid-search"
              placeholder={films ? "Search for a film" : "Loading films…"}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setNote(""); }}
              autoComplete="off"
              spellCheck={false}
            />
            {note && <p className="grid-note">{note}</p>}
            <ul className="grid-results">
              {results.map((f) => (
                <li key={f[0]}>
                  <button disabled={busy || used.has(f[0])} onClick={() => guess(f)}>
                    <span>{f[1]}</span>
                    <span className="grid-year">{used.has(f[0]) ? "used" : f[2]}</span>
                  </button>
                </li>
              ))}
              {films && query.length >= 2 && !results.length && <li className="grid-empty">No film by that name in our list.</li>}
            </ul>
            <p className="grid-small">Each guess uses one of your {GUESSES}. A film can only be used once.</p>
          </div>
        </div>
      )}
    </div>
  );
}

