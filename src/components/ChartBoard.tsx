"use client";
import Link from "next/link";
import { useState } from "react";
import { movement, VOTES_PER_CHART, type Kind } from "@/people/core";
import { TrailerButton } from "./Trailer";


export function SignInForm({ compactForm = false }: { compactForm?: boolean }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setState("sending"); setMsg("");
    try {
      const r = await fetch("/api/index/signin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const j = (await r.json()) as { ok?: boolean; error?: string };
      if (j.ok) setState("sent"); else { setState("error"); setMsg(j.error ?? "Something went wrong."); }
    } catch { setState("error"); setMsg("Couldn’t reach the server. Try again."); }
  }
  if (state === "sent") return <p className="ix-signin-sent"><b>Check your email.</b> We sent a link to {email}. Tap it to finish signing in, then cast your votes.</p>;
  return (
    <form className={`ix-signin${compactForm ? " is-compact" : ""}`} onSubmit={submit}>
      <label htmlFor="ix-email">Sign in with your email to vote. No password: we send you a link.</label>
      <div>
        <input id="ix-email" type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <button className="pill pill--signal" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send my link"}</button>
      </div>
      {msg && <p className="ix-error">{msg}</p>}
    </form>
  );
}

export type ChartRow = { trailer?: string | null; key: string; name: string; slug: string; subtitle: string | null; image: string | null; rank: number; lastWeek: number | null; peak: number; weeks: number; votes: number };

export default function ChartBoard({ kind, rows, voters, mine, signedIn, current, people }: { kind: Kind; rows: ChartRow[]; voters: number; mine: string[]; signedIn: boolean; current: boolean; people: boolean }) {
  const [backed, setBacked] = useState<string[]>(mine);
  const [counts, setCounts] = useState<Record<string, number>>(() => Object.fromEntries(rows.map((r) => [r.key, r.votes])));
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [askSignIn, setAskSignIn] = useState(false);
  const [voterCount, setVoterCount] = useState(voters);

  async function vote(key: string) {
    if (!signedIn) { setAskSignIn(true); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    setBusy(key); setNote("");
    try {
      const r = await fetch("/api/index/vote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, qid: key }) });
      const j = (await r.json()) as { votes?: string[]; error?: string };
      if (j.error === "signin") { setAskSignIn(true); return; }
      if (j.error) { setNote(j.error); return; }
      const next = j.votes ?? backed;
      const had = backed.includes(key), has = next.includes(key);
      if (had !== has) setCounts((c) => ({ ...c, [key]: Math.max(0, (c[key] ?? 0) + (has ? 1 : -1)) }));
      if (backed.length === 0 && next.length > 0) setVoterCount((v) => v + 1);
      if (backed.length > 0 && next.length === 0) setVoterCount((v) => Math.max(0, v - 1));
      setBacked(next);
    } catch { setNote("Couldn’t save that vote. Try again."); }
    finally { setBusy(null); }
  }

  return (
    <div className="ch-board">
      {current && (
        <div className="ix-votebar" aria-live="polite">
          {signedIn ? (
            <p><b>{backed.length} of {VOTES_PER_CHART}</b> backs used this month. Tap <i>Back</i> on your favourites; tap again to take it back.</p>
          ) : askSignIn ? <SignInForm /> : (
            <p>Love something on this chart? <button className="ix-linkbtn" onClick={() => setAskSignIn(true)}>Sign in to back up to {VOTES_PER_CHART} a month</button>.</p>
          )}
          {note && <p className="ix-error">{note}</p>}
        </div>
      )}
      <div className="ch-legend" aria-hidden="true"><span>This week</span><span /><span>Last</span><span>Peak</span><span>Weeks</span>{current && <span />}</div>
      <ol className="ch-list">
        {rows.map((r) => {
          const mv = movement(r.rank, r.lastWeek, r.weeks);
          const share = voterCount > 0 ? Math.round(((counts[r.key] ?? 0) / voterCount) * 100) : 0;
          const isBacked = backed.includes(r.key);
          return (
            <li key={r.key} className={`ch-row${isBacked ? " is-backed" : ""}${r.rank === 1 ? " is-top" : ""}`}>
              <span className="ch-pos">
                <span className="ch-rank">{r.rank}</span>
                <span className={`ch-move is-${mv.tone}`} aria-label={mv.tone === "up" ? `Up ${r.lastWeek! - r.rank}` : mv.tone === "down" ? `Down ${r.rank - r.lastWeek!}` : mv.label}>{mv.label}</span>
              </span>
              <div className="ch-title">
                <span className={people ? "ch-face" : "ch-poster"}>
                  <Link href={`/charts/${kind}/${r.slug}`} tabIndex={-1} aria-hidden>
                    {r.image ? <img src={r.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span>{r.name.slice(0, 1)}</span>}
                  </Link>
                  {r.trailer && <span className="ch-play"><TrailerButton videoKey={r.trailer} title={r.name} variant="icon" /></span>}
                </span>
                <Link className="ch-words" href={`/charts/${kind}/${r.slug}`}>
                  <b>{r.name}</b>
                  {r.subtitle && <small>{r.subtitle}</small>}
                  {share > 0 && <small className="ch-fans">{share}% of voters back this</small>}
                </Link>
              </div>
              <span className="ch-num" data-label="Last">{r.lastWeek ?? "–"}</span>
              <span className="ch-num" data-label="Peak">{r.peak}</span>
              <span className="ch-num" data-label="Wks">{r.weeks}</span>
              {current && (
                <button className={`ix-back${isBacked ? " is-on" : ""}`} disabled={busy === r.key} onClick={() => vote(r.key)} aria-pressed={isBacked} aria-label={isBacked ? `Take back your vote for ${r.name}` : `Back ${r.name}`}>
                  {isBacked ? "Backed" : "Back"}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
