"use client";
import { useEffect, useRef, useState } from "react";

type Shape = "post" | "story";
const SHAPES: { key: Shape; label: string }[] = [{ key: "post", label: "Post" }, { key: "story", label: "Story" }];

/** Opens the week's card, ready to share, save or link to. */
export default function ShareCard({ card, name, text, path, query, label = "Share" }: { card: string; name: string; text: string; path: string; query: string; label?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [shape, setShape] = useState<Shape>("post");
  const [files, setFiles] = useState<Partial<Record<Shape, { file: File; url: string }>>>({});
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState("");
  const ready = files[shape];
  const link = () => new URL(path, window.location.origin).href;

  // The picture is fetched up front: phones only allow sharing straight after a tap.
  useEffect(() => {
    if (!open || ready) return;
    let live = true;
    fetch(`/share/${card}/${shape}${query}`)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        if (!live) return;
        const file = new File([b], `the-index-${card}-${shape}.jpg`, { type: "image/jpeg" });
        setFiles((f) => ({ ...f, [shape]: { file, url: URL.createObjectURL(b) } }));
      })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [open, ready, card, shape, query]);

  function show() { setOpen(true); setFailed(false); setNote(""); dialog.current?.showModal(); }
  const canShare = !!ready && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [ready.file] });

  async function share() {
    if (!ready) return;
    try { await navigator.share({ files: [ready.file], text: `${text} ${link()}` }); }
    catch (e) { if ((e as Error).name !== "AbortError") setNote("Your phone couldn’t share it. Save the picture instead."); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link()); setNote("Link copied."); }
    catch { setNote(link()); }
  }

  return (
    <>
      <button type="button" className="btn sc-open" onClick={show}>{label}</button>
      <dialog ref={dialog} className="sc" aria-label={`Share ${name}`} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div className="sc-in">
          <div className="sc-top">
            <h2>Share {name}</h2>
            <button type="button" className="sc-x" onClick={() => dialog.current?.close()} aria-label="Close">×</button>
          </div>
          <div className="sc-shapes" role="group" aria-label="Picture shape">
            {SHAPES.map((s) => <button type="button" key={s.key} aria-pressed={shape === s.key} onClick={() => { setShape(s.key); setFailed(false); }}>{s.label}</button>)}
          </div>
          <div className="sc-pic" data-shape={shape}>
            {ready ? <img src={ready.url} alt={text} /> : <p role="status">{failed ? "The picture didn’t load. Close this and try again." : "Drawing your card…"}</p>}
          </div>
          <div className="btns">
            {canShare && <button type="button" className="btn btn--primary" onClick={share}>Share picture</button>}
            {ready && <a className={`btn${canShare ? "" : " btn--primary"}`} href={ready.url} download={ready.file.name}>Save picture</a>}
            <button type="button" className="btn" onClick={copy}>Copy link</button>
            {open && <a className="btn" target="_blank" rel="noopener" href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link())}`}>Post on X</a>}
          </div>
          <p className="sc-note" aria-live="polite">{note}</p>
        </div>
      </dialog>
    </>
  );
}
