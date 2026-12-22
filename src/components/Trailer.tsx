"use client";
import { useEffect, useRef, useState } from "react";

const embed = (key: string) => `https://www.youtube-nocookie.com/embed/${key}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
export const trailerThumb = (key: string) => `https://i.ytimg.com/vi/${key}/hqdefault.jpg`;

function Play({ size = 18 }: { size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>;
}

/** A button that opens the trailer in a full-screen player. The video only loads when opened. */
export function TrailerButton({ videoKey, title, variant = "pill" }: { videoKey: string; title: string; variant?: "pill" | "icon" | "ghost" }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <button
        type="button"
        className={variant === "icon" ? "tr-icon" : variant === "ghost" ? "pill tr-ghost" : "pill tr-pill"}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}
        aria-label={`Play the trailer for ${title}`}
      >
        <Play size={variant === "icon" ? 16 : 18} />
        {variant !== "icon" && <span>Play trailer</span>}
      </button>
      <dialog
        ref={ref}
        className="tr-dialog"
        aria-label={`${title} trailer`}
        onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
      >
        <div className="tr-frame">
          <button type="button" className="tr-close" onClick={() => setOpen(false)} aria-label="Close trailer">✕</button>
          {open && <iframe src={embed(videoKey)} title={`${title} trailer`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />}
        </div>
        <p className="tr-caption">{title}</p>
      </dialog>
    </>
  );
}

/** An inline trailer: a still with a play button that turns into the player when tapped. */
export function TrailerInline({ videoKey, title }: { videoKey: string; title: string }) {
  const [on, setOn] = useState(false);
  return (
    <div className="tr-inline">
      {on ? (
        <iframe src={embed(videoKey)} title={`${title} trailer`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      ) : (
        <button type="button" onClick={() => setOn(true)} aria-label={`Play the trailer for ${title}`}>
          <img src={trailerThumb(videoKey)} alt="" loading="lazy" referrerPolicy="no-referrer" />
          <span className="tr-big"><Play size={34} /></span>
        </button>
      )}
    </div>
  );
}
