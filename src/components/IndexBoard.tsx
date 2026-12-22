"use client";
import Link from "next/link";
import { useState } from "react";
import { changeLabel, compact, VOTES_PER_CHART, type Kind } from "@/people/core";

export type BoardRow = { qid: string; name: string; slug: string; rank: number; perDay: number; change: number | null; votes: number; image: string | null };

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

export default function IndexBoard({ kind, rows, voters, mine, signedIn, current }: { kind: Kind; rows: BoardRow[]; voters: number; mine: string[]; signedIn: boolean; current: boolean }) {
  const [backed, setBacked] = useState<string[]>(mine);
  const [counts, setCounts] = useState<Record<string, number>>(() => Object.fromEntries(rows.map((r) => [r.qid, r.votes])));
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [askSignIn, setAskSignIn] = useState(false);
  const [voterCount, setVoterCount] = useState(voters);

  async function vote(qid: string) {
    if (!signedIn) { setAskSignIn(true); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    setBusy(qid); setNote("");
    try {
      const r = await fetch("/api/index/vote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, qid }) });
      const j = (await r.json()) as { votes?: string[]; error?: string };
      if (j.error === "signin") { setAskSignIn(true); return; }
      if (j.error) { setNote(j.error); return; }
      const next = j.votes ?? backed;
      const had = backed.includes(qid), has = next.includes(qid);
      if (had !== has) setCounts((c) => ({ ...c, [qid]: Math.max(0, (c[qid] ?? 0) + (has ? 1 : -1)) }));
      if (backed.length === 0 && next.length > 0) setVoterCount((v) => v + 1);
      if (backed.length > 0 && next.length === 0) setVoterCount((v) => Math.max(0, v - 1));
      setBacked(next);
    } catch { setNote("Couldn’t save that vote. Try again."); }
    finally { setBusy(null); }
  }

  return (
    <div className="ix-board">
      {current && (
        <div className="ix-votebar" aria-live="polite">
          {signedIn ? (
            <p><b>{backed.length} of {VOTES_PER_CHART}</b> votes used in this chart. Tap <i>Back</i> on anyone who had a great month; tap again to take it back.</p>
          ) : askSignIn ? <SignInForm /> : (
            <p>Who had the best month? <button className="ix-linkbtn" onClick={() => setAskSignIn(true)}>Sign in to back up to {VOTES_PER_CHART}</button>.</p>
          )}
          {note && <p className="ix-error">{note}</p>}
        </div>
      )}
      <ol className="ix-list">
        {rows.map((r) => {
          const share = voterCount > 0 ? Math.round(((counts[r.qid] ?? 0) / voterCount) * 100) : 0;
          const isBacked = backed.includes(r.qid);
          return (
            <li key={r.qid} className={`ix-row${isBacked ? " is-backed" : ""}`}>
              <span className="ix-rank">{r.rank}</span>
              <Link className="ix-name" href={`/the-index/${kind}/${r.slug}`}>
                <span className="ix-face" aria-hidden>
                  {r.image ? <img src={r.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span>{r.name.slice(0, 1)}</span>}
                </span>
                <span>{r.name}</span>
              </Link>
              <span className="ix-stat"><b>{compact(r.perDay)}</b><small>a day</small></span>
              <span className={`ix-change${r.change == null ? "" : r.change > 0 ? " is-up" : r.change < 0 ? " is-down" : ""}`}>{changeLabel(r.change)}</span>
              <span className="ix-fans"><b>{share}%</b><small>fans</small></span>
              {current && (
                <button className={`ix-back${isBacked ? " is-on" : ""}`} disabled={busy === r.qid} onClick={() => vote(r.qid)} aria-pressed={isBacked} aria-label={isBacked ? `Take back your vote for ${r.name}` : `Back ${r.name}`}>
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
