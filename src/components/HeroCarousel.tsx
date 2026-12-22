"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { TrailerButton } from "./Trailer";

export type Slide = {
  href: string; label: string; name: string; subtitle: string | null; overview: string | null;
  backdrop: string | null; image: string | null; trailer: string | null; tall: boolean;
};

/** The home page marquee: this week's number ones, one after another. */
export default function HeroCarousel({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = slides.length;
  const go = useCallback((to: number) => setI(((to % n) + n) % n), [n]);
  const touch = useRef<number | null>(null);
  useEffect(() => {
    if (paused || n < 2) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => go(i + 1), 7000);
    return () => clearTimeout(t);
  }, [i, paused, n, go]);
  if (!n) return null;
  return (
    <section
      className="hero"
      aria-roledescription="carousel"
      aria-label="This week’s number ones"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touch.current == null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      {slides.map((s, k) => (
        <div key={s.href} className={`hero-slide${k === i ? " is-on" : ""}${s.backdrop ? "" : " is-cover"}`} aria-hidden={k !== i} role="group" aria-roledescription="slide" aria-label={`${k + 1} of ${n}`}>
          <div className="hero-bg" aria-hidden>
            {s.backdrop ? <img src={s.backdrop} alt="" referrerPolicy="no-referrer" fetchPriority={k === 0 ? "high" : "low"} /> : s.image ? <img className="is-blur" src={s.image} alt="" referrerPolicy="no-referrer" /> : null}
          </div>
          <div className="wrap hero-inner">
            <div className="hero-copy">
              <span className="hero-label">{s.label}</span>
              <h2>{s.name}</h2>
              {s.subtitle && <p className="hero-sub">{s.subtitle}</p>}
              {s.overview && <p className="hero-over">{s.overview}</p>}
              <div className="hero-actions">
                {s.trailer && <TrailerButton videoKey={s.trailer} title={s.name} />}
                <Link className="pill tr-ghost" href={s.href} tabIndex={k === i ? 0 : -1}>Details</Link>
              </div>
            </div>
            {!s.backdrop && s.image && (
              <img className={`hero-art${s.tall ? " is-tall" : ""}`} src={s.image} alt="" referrerPolicy="no-referrer" />
            )}
          </div>
        </div>
      ))}
      {n > 1 && (
        <div className="wrap hero-dots">
          {slides.map((s, k) => (
            <button key={s.href} type="button" className={k === i ? "is-on" : ""} onClick={() => go(k)} aria-label={`Show ${s.name}`} aria-current={k === i}>
              <span style={k === i && !paused ? { animationDuration: "7s" } : undefined} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
