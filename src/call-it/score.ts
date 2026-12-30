/**
 * Call It scoring.
 *
 * Each artist has up to three signals, measured at the start and end of a week:
 * - YouTube: total channel views and subscribers (cumulative counts)
 * - Wikipedia: page views over the previous 7 days (a rate)
 * - Last.fm: listeners (cumulative count)
 *
 * Growth is the log ratio end/start, so it is scale-free: a channel going from
 * 10k to 20k views scores the same as one going from 10M to 20M. Each signal's
 * growth is turned into a robust z-score across the board (median and MAD, so
 * one viral outlier cannot squash everyone else), clipped at ±3, and the
 * signals are averaged with fixed weights over whichever ones an artist has.
 *
 * Players score the growth percentile of their picks, times an early bonus
 * fixed at the moment they pick: the smaller the artist then, the bigger the
 * bonus. That is "who's next, first" as arithmetic.
 */

export const signals = ["ytViews", "ytSubs", "wiki", "lastfm"] as const;
export type Signal = (typeof signals)[number];

export const weights: Record<Signal, number> = {
  ytViews: 0.25,
  ytSubs: 0.15,
  wiki: 0.3,
  lastfm: 0.3,
};

/** Smoothing added to both ends so tiny counts and zeros do not explode. */
const smoothing: Record<Signal, number> = {
  ytViews: 1000,
  ytSubs: 100,
  wiki: 20,
  lastfm: 100,
};

export type Reading = Partial<Record<Signal, number | null>>;

export type ArtistWeek = {
  id: string | number;
  start: Reading;
  end: Reading;
};

export type ArtistScore = {
  id: string | number;
  /** Weighted robust z of growth; 0 is a typical week on this board. */
  composite: number | null;
  /** Share of the board this artist out-grew, 0–100. */
  growthPercentile: number | null;
  /** Share of the board this artist is bigger than, 0–100 (from end readings). */
  sizePercentile: number | null;
  /** Per-signal log growth, for charts and debugging. */
  growth: Partial<Record<Signal, number>>;
};

const valid = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;

export function logGrowth(start: number, end: number, signal: Signal) {
  const c = smoothing[signal];
  return Math.log((end + c) / (start + c));
}

export function median(values: number[]) {
  if (!values.length) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Robust z-scores: (x - median) / (1.4826 * MAD), clipped to ±limit. */
export function robustZ(values: number[], limit = 3) {
  const med = median(values);
  const mad = median(values.map((v) => Math.abs(v - med)));
  // With no spread (everyone identical, or one artist), everyone is typical.
  const scale = mad > 0 ? 1.4826 * mad : 0;
  return values.map((v) => {
    if (!scale) return 0;
    const z = (v - med) / scale;
    return Math.max(-limit, Math.min(limit, z));
  });
}

/** Percentile rank in 0–100: the share of other values strictly below, ties counting half. */
export function percentileRanks(values: number[]) {
  const n = values.length;
  if (n === 1) return [50];
  return values.map((v) => {
    let below = 0;
    let equal = 0;
    for (const w of values) {
      if (w < v) below++;
      else if (w === v) equal++;
    }
    return Math.round((100 * (below + (equal - 1) / 2)) / (n - 1));
  });
}

export function scoreWeek(artists: ArtistWeek[]): ArtistScore[] {
  const growth = artists.map((a) => {
    const g: Partial<Record<Signal, number>> = {};
    for (const s of signals) {
      const x0 = a.start[s];
      const x1 = a.end[s];
      if (valid(x0) && valid(x1)) g[s] = logGrowth(x0, x1, s);
    }
    return g;
  });

  // Robust z per signal, over the artists that have that signal.
  const z: Partial<Record<Signal, number>>[] = artists.map(() => ({}));
  for (const s of signals) {
    const idx = growth.map((g, i) => (s in g ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) continue;
    const zs = robustZ(idx.map((i) => growth[i][s] as number));
    idx.forEach((i, k) => (z[i][s] = zs[k]));
  }

  const composite = z.map((zi) => {
    let sum = 0;
    let w = 0;
    for (const s of signals) {
      if (zi[s] === undefined) continue;
      sum += weights[s] * (zi[s] as number);
      w += weights[s];
    }
    return w ? sum / w : null;
  });

  // Size: mean log of end readings, standardised per signal so they're comparable.
  const sizeZ: Partial<Record<Signal, number>>[] = artists.map(() => ({}));
  for (const s of signals) {
    const idx = artists.map((a, i) => (valid(a.end[s]) ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) continue;
    const zs = robustZ(idx.map((i) => Math.log((artists[i].end[s] as number) + smoothing[s])), 10);
    idx.forEach((i, k) => (sizeZ[i][s] = zs[k]));
  }
  const size = sizeZ.map((zi) => {
    const v = signals.filter((s) => zi[s] !== undefined).map((s) => zi[s] as number);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  });

  const scoredIdx = composite.map((c, i) => (c === null ? -1 : i)).filter((i) => i >= 0);
  const growthPct = percentileRanks(scoredIdx.map((i) => composite[i] as number));
  const sizedIdx = size.map((c, i) => (c === null ? -1 : i)).filter((i) => i >= 0);
  const sizePct = percentileRanks(sizedIdx.map((i) => size[i] as number));

  return artists.map((a, i) => ({
    id: a.id,
    composite: composite[i],
    growthPercentile: scoredIdx.includes(i) ? growthPct[scoredIdx.indexOf(i)] : null,
    sizePercentile: sizedIdx.includes(i) ? sizePct[sizedIdx.indexOf(i)] : null,
    growth: growth[i],
  }));
}

/** Early bonus fixed when a pick is made: ×2 for the smallest artist on the board, ×1 for the biggest. */
export function earlyBonus(sizePercentileAtPick: number | null) {
  if (sizePercentileAtPick === null) return 1.5;
  const p = Math.max(0, Math.min(100, sizePercentileAtPick));
  return Math.round((2 - p / 100) * 100) / 100;
}

/** Points for one pick in one week: the growth percentile times the early bonus. */
export function pickPoints(growthPercentile: number | null, bonus: number) {
  if (growthPercentile === null) return 0;
  return Math.round(growthPercentile * bonus);
}
