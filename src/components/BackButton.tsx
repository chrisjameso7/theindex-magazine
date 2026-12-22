"use client";
import { useState } from "react";
import { VOTES_PER_CHART, type Kind } from "@/people/core";
import { SignInForm } from "./ChartBoard";

/** Back (fan vote) from a title page. Only shown while the entry is on this week's chart. */
export default function BackButton({ kind, itemKey, name, backed: initial, signedIn }: { kind: Kind; itemKey: string; name: string; backed: boolean; signedIn: boolean }) {
  const [backed, setBacked] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState(false);
  async function vote() {
    if (!signedIn) { setAsk(true); return; }
    setBusy(true); setNote("");
    try {
      const r = await fetch("/api/index/vote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, qid: itemKey }) });
      const j = (await r.json()) as { votes?: string[]; error?: string };
      if (j.error === "signin") { setAsk(true); return; }
      if (j.votes) setBacked(j.votes.includes(itemKey));
      if (j.error) setNote(j.error);
    } catch { setNote("Couldn’t save that. Try again."); }
    finally { setBusy(false); }
  }
  return (
    <div className="bb">
      <button type="button" className={`pill bb-btn${backed ? " is-on" : ""}`} onClick={vote} disabled={busy} aria-pressed={backed}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" fill={backed ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" /></svg>
        <span>{backed ? "Backed" : "Back this"}</span>
      </button>
      {ask && !signedIn && <div className="bb-signin"><p>Back up to {VOTES_PER_CHART} favourites per chart each month. Sign in with your email to back {name}.</p><SignInForm compactForm /></div>}
      {note && <p className="ix-error">{note}</p>}
    </div>
  );
}
