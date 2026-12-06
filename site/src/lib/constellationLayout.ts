/**
 * Contribution Constellation layout.
 *
 * Pure functions: contribution days in, star positions + constellation lines
 * out. Shared by the interactive canvas (browser) and the SVG generator
 * (Node) so both renderings always agree. Dates are plain "YYYY-MM-DD"
 * strings handled in UTC, so results never depend on the local time zone.
 *
 * Erasable TypeScript only, no imports — it runs unmodified under Node.
 */

export interface DayCount {
  date: string;
  count: number;
}

/** 1 = faintest quartile … 4 = the brightest few percent of active days. */
export type Tier = 1 | 2 | 3 | 4;

export interface Star {
  date: string;
  count: number;
  x: number;
  y: number;
  r: number;
  tier: Tier;
  /** Position along the timeline, 0..1 — drives the "evolving" reveal. */
  t: number;
}

export interface MonthTick {
  x: number;
  label: string;
}

export interface Layout {
  stars: Star[];
  /** Index pairs into `stars`. */
  lines: [number, number][];
  months: MonthTick[];
  weeks: number;
  maxCount: number;
}

export interface LayoutOptions {
  /** First day of the window. Snapped back to the preceding Sunday. */
  start: string;
  end: string;
  width: number;
  height: number;
  padX?: number;
  padTop?: number;
  padBottom?: number;
  /** Radius range in px. */
  rMin?: number;
  rMax?: number;
  /** Only link stars at most this many days apart. */
  maxGapDays?: number;
}

const DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const parseDay = (s: string): number => {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

export const formatDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The Sunday on or before the given day. */
export const weekStart = (s: string): string => {
  const ms = parseDay(s);
  return formatDay(ms - new Date(ms).getUTCDay() * DAY);
};

export const addDays = (s: string, n: number): string => formatDay(parseDay(s) + n * DAY);

/** Deterministic pseudo-random pair in [0,1) from a string (FNV-1a + mixing). */
function hash2(s: string): [number, number] {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const a = Math.imul(h ^ (h >>> 15), 2246822507);
  const b = Math.imul(a ^ (a >>> 13), 3266489909);
  return [((a ^ (a >>> 16)) >>> 0) / 4294967296, ((b ^ (b >>> 16)) >>> 0) / 4294967296];
}

function tierThresholds(counts: number[]): [number, number, number] {
  if (!counts.length) return [0, 0, 0];
  const sorted = [...counts].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  return [q(0.4), q(0.8), q(0.94)];
}

export function layoutStars(days: DayCount[], o: LayoutOptions): Layout {
  const padX = o.padX ?? 24;
  const padTop = o.padTop ?? 24;
  const padBottom = o.padBottom ?? 28;
  const rMin = o.rMin ?? 1.1;
  const rMax = o.rMax ?? 4.2;
  const maxGap = o.maxGapDays ?? 6;

  const start = weekStart(o.start);
  const startMs = parseDay(start);
  const endMs = parseDay(o.end);
  const weeks = Math.max(1, Math.floor((endMs - startMs) / DAY / 7) + 1);

  const active = days
    .filter((d) => d.count > 0 && parseDay(d.date) >= startMs && parseDay(d.date) <= endMs)
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  const innerW = Math.max(1, o.width - padX * 2);
  const innerH = Math.max(1, o.height - padTop - padBottom);
  const maxCount = active.reduce((m, d) => Math.max(m, d.count), 0);
  const [t1, t2, t3] = tierThresholds(active.map((d) => d.count));
  const span = Math.max(1, endMs - startMs);

  const stars: Star[] = active.map((d) => {
    const ms = parseDay(d.date);
    const off = Math.round((ms - startMs) / DAY);
    const dow = off % 7;
    const [jx, jy] = hash2(d.date);
    // x is continuous time (every day gets its own slot); y is the weekday
    // band, loosened by a deterministic jitter so the field reads as sky.
    const x = padX + ((off + 0.5 + (jx - 0.5) * 1.6) / (weeks * 7)) * innerW;
    const y = padTop + ((dow + 0.5 + (jy - 0.5) * 0.9) / 7) * innerH;
    const tier: Tier = d.count <= t1 ? 1 : d.count <= t2 ? 2 : d.count <= t3 ? 3 : 4;
    const r = rMin + (rMax - rMin) * Math.sqrt(d.count / (maxCount || 1));
    return { date: d.date, count: d.count, x, y, r, tier, t: (ms - startMs) / span };
  });

  // Constellation lines: each star links to its nearest neighbour among days
  // within `maxGap` (brighter stars link to two), capped at three links per
  // star. Sparse, short links — figures rather than a hairball.
  const n = stars.length;
  const dayIdx = stars.map((s) => Math.round((parseDay(s.date) - startMs) / DAY));
  const degree: number[] = new Array(n).fill(0);
  const seen = new Set<string>();
  const lines: [number, number][] = [];
  const dist2 = (a: number, b: number) => (stars[a].x - stars[b].x) ** 2 + (stars[a].y - stars[b].y) ** 2;
  for (let i = 0; i < n; i++) {
    const want = stars[i].tier >= 3 ? 2 : 1;
    const cands: number[] = [];
    for (let j = i - 1; j >= 0 && dayIdx[i] - dayIdx[j] <= maxGap; j--) cands.push(j);
    for (let j = i + 1; j < n && dayIdx[j] - dayIdx[i] <= maxGap; j++) cands.push(j);
    cands.sort((a, b) => dist2(i, a) - dist2(i, b));
    let added = 0;
    for (const c of cands) {
      if (added >= want) break;
      if (degree[c] >= 3) continue;
      const key = i < c ? `${i}-${c}` : `${c}-${i}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push(i < c ? [i, c] : [c, i]);
      degree[i]++;
      degree[c]++;
      added++;
    }
  }
  lines.sort((a, b) => a[1] - b[1] || a[0] - b[0]);

  // Month ticks along the bottom axis, placed at each month's 1st.
  const months: MonthTick[] = [];
  const totalDays = weeks * 7;
  for (let off = 0; off < totalDays; off++) {
    const day = new Date(startMs + off * DAY);
    if (day.getUTCDate() !== 1 || startMs + off * DAY > endMs) continue;
    const month = day.getUTCMonth();
    months.push({
      x: padX + ((off + 0.5) / totalDays) * innerW,
      label: month === 0 ? String(day.getUTCFullYear()) : MONTHS[month],
    });
  }

  return { stars, lines, months, weeks, maxCount };
}

export interface WindowStats {
  total: number;
  activeDays: number;
  longestStreak: number;
}

export function windowStats(days: DayCount[]): WindowStats {
  const active = days.filter((d) => d.count > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  let longest = 0;
  let run = 0;
  let prev = 0;
  for (const d of active) {
    const ms = parseDay(d.date);
    run = prev && ms - prev === DAY ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = ms;
  }
  return {
    total: active.reduce((s, d) => s + d.count, 0),
    activeDays: active.length,
    longestStreak: longest,
  };
}
