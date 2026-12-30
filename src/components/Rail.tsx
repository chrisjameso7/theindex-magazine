"use client";
import { useRef } from "react";

/** A horizontally scrolling row with arrow buttons on wide screens. */
export default function Rail({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLOListElement>(null);
  const by = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <div className="rail">
      <button type="button" className="rail-arrow is-left" onClick={() => by(-1)} aria-label={`Scroll ${label} left`}>‹</button>
      <ol ref={ref} className="rail-track" aria-label={label}>{children}</ol>
      <button type="button" className="rail-arrow is-right" onClick={() => by(1)} aria-label={`Scroll ${label} right`}>›</button>
    </div>
  );
}
