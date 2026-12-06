import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addDays,
  layoutStars,
  parseDay,
  weekStart,
  windowStats,
  type DayCount,
  type Layout,
  type Tier,
} from "../lib/constellationLayout";
import { loadJson, type ContributionsFile } from "../lib/data";
import { useReducedMotion } from "../lib/useReducedMotion";

const TIER_COLOR: Record<Tier, string> = {
  1: "#82948A",
  2: "#B6F09C",
  3: "#42E8D4",
  4: "#D5A85C",
};
const LINE_COLOR = "#42E8D4";
const TEXT_MUTED = "#82948A";
const RING = "#E6EEE8";
const MONO = 'ui-monospace, "JetBrains Mono", "SF Mono", Menlo, Consolas, monospace';

type View = string; // "last" | "all" | a four-digit year

const fmtDate = (day: string) =>
  new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(parseDay(day));

function flatten(data: ContributionsFile): DayCount[] {
  return Object.values(data.years).flatMap((y) => y.days.map(([date, count]) => ({ date, count })));
}

function windowFor(view: View, data: ContributionsFile, days: DayCount[]) {
  if (view === "last") {
    return { start: addDays(weekStart(data.to), -52 * 7), end: data.to };
  }
  if (view === "all") {
    const first = days.reduce((m, d) => (d.date < m ? d.date : m), data.to);
    return { start: first, end: data.to };
  }
  const end = `${view}-12-31` < data.to ? `${view}-12-31` : data.to;
  return { start: `${view}-01-01`, end };
}

export default function Activity() {
  const reduced = useReducedMotion();
  const [data, setData] = useState<ContributionsFile | null | undefined>(undefined);
  const [view, setView] = useState<View>("last");
  const [active, setActive] = useState<number | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reveal = useRef(1);
  const raf = useRef(0);

  useEffect(() => {
    loadJson<ContributionsFile>("contributions.json").then(setData);
  }, []);

  const days = useMemo(() => (data ? flatten(data) : []), [data]);
  const years = useMemo(() => (data ? Object.keys(data.years).sort().reverse() : []), [data]);

  const win = useMemo(() => (data ? windowFor(view, data, days) : null), [data, view, days]);

  const layout: Layout | null = useMemo(() => {
    if (!win || size.w === 0) return null;
    return layoutStars(days, {
      ...win,
      width: size.w,
      height: size.h,
      padX: size.w < 520 ? 14 : 24,
      rMax: size.w < 520 ? 3.4 : 4.4,
    });
  }, [days, win, size]);

  const stats = useMemo(() => {
    if (!win) return null;
    return windowStats(days.filter((d) => d.date >= win.start && d.date <= win.end));
  }, [days, win]);

  // Keep the canvas sized to its container.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.floor(entry.contentRect.width);
      setSize({ w, h: w < 520 ? 230 : 300 });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [data]);

  const layoutRef = useRef<Layout | null>(null);
  const activeRef = useRef<number | null>(null);
  layoutRef.current = layout;
  activeRef.current = active;

  const draw = useCallback(() => {
    const cv = canvas.current;
    const lay = layoutRef.current;
    if (!cv || !lay) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { w, h } = { w: cv.clientWidth, h: cv.clientHeight };
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    ctx.font = `11px ${MONO}`;
    ctx.textAlign = "center";
    ctx.fillStyle = TEXT_MUTED;
    ctx.globalAlpha = 0.85;
    let lastLabelX = -Infinity;
    for (const m of lay.months) {
      if (m.x - lastLabelX < 40) continue; // skip labels that would collide
      ctx.fillText(m.label, m.x, h - 8);
      lastLabelX = m.x;
    }

    const rv = reveal.current;
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = LINE_COLOR;
    for (const [a, b] of lay.lines) {
      const sa = lay.stars[a];
      const sb = lay.stars[b];
      if (sb.t > rv) continue;
      ctx.globalAlpha = 0.24 * Math.min(1, (rv - sb.t) / 0.05 + 0.2);
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.stroke();
    }

    lay.stars.forEach((s, i) => {
      if (s.t > rv) return;
      const fade = Math.min(1, (rv - s.t) / 0.05);
      const color = TIER_COLOR[s.tier];
      if (s.tier >= 3) {
        ctx.globalAlpha = 0.14 * fade;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = (0.55 + 0.1 * s.tier) * fade;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (i === activeRef.current) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = RING;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r + 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = LINE_COLOR;
        ctx.lineWidth = 0.7;
      }
    });
    ctx.globalAlpha = 1;
  }, []);

  const play = useCallback(() => {
    cancelAnimationFrame(raf.current);
    if (reduced) {
      reveal.current = 1;
      draw();
      return;
    }
    reveal.current = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      reveal.current = Math.min(1, (now - t0) / 2400);
      draw();
      if (reveal.current < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, [draw, reduced]);

  // Replay the timeline whenever the window changes; just redraw on other changes.
  useEffect(() => {
    if (layout) play();
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, data, size.w]);
  useEffect(() => draw(), [active, draw]);

  const nearest = (clientX: number, clientY: number): number | null => {
    const cv = canvas.current;
    const lay = layoutRef.current;
    if (!cv || !lay) return null;
    const rect = cv.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best: number | null = null;
    let bestD = 18 * 18;
    lay.stars.forEach((s, i) => {
      if (s.t > reveal.current) return;
      const d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const n = layout?.stars.length ?? 0;
    if (!n) return;
    let next: number | null = active;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = active === null ? 0 : Math.min(n - 1, active + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = active === null ? n - 1 : Math.max(0, active - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else if (e.key === "Escape") next = null;
    else return;
    e.preventDefault();
    reveal.current = 1;
    setActive(next);
  };

  const star = layout && active !== null ? layout.stars[active] : null;
  const label = star ? `${fmtDate(star.date)}: ${star.count} contribution${star.count === 1 ? "" : "s"}` : "";

  return (
    <section id="activity" className="section" aria-labelledby="activity-h">
      <h2 id="activity-h">Contribution constellation</h2>
      <p className="section-note">
        Every day with activity is a star. Brighter, larger stars are busier days; runs of nearby
        days are joined into constellations.
      </p>

      {data === undefined && <p className="empty mono">loading star map…</p>}
      {data === null && (
        <p className="empty mono">
          No contribution data yet. It is generated by the scheduled “constellation” workflow —
          run it once from the Actions tab.
        </p>
      )}

      {data && (
        <>
          <div className="chips" role="group" aria-label="Time range">
            {["last", ...years, "all"].map((v) => (
              <button
                key={v}
                type="button"
                className="chip mono"
                aria-pressed={view === v}
                onClick={() => {
                  setActive(null);
                  setView(v);
                }}
              >
                {v === "last" ? "last 12 mo" : v}
              </button>
            ))}
            <button type="button" className="chip chip-ghost mono" onClick={play}>
              ↻ replay
            </button>
          </div>

          <div className="sky" ref={frame}>
            <canvas
              ref={canvas}
              style={{ width: "100%", height: size.h || 300 }}
              tabIndex={0}
              role="img"
              aria-label={`Contribution constellation. ${stats?.total ?? 0} contributions on ${
                stats?.activeDays ?? 0
              } days. Use the arrow keys to step through active days.`}
              onKeyDown={onKeyDown}
              onPointerMove={(e) => setActive(nearest(e.clientX, e.clientY))}
              onPointerDown={(e) => setActive(nearest(e.clientX, e.clientY))}
              onPointerLeave={() => setActive(null)}
              onBlur={() => setActive(null)}
            />
            {star && (
              <div
                className="tip mono"
                style={{
                  left: Math.min(Math.max(star.x, 80), size.w - 80),
                  top: Math.max(star.y - 14, 8),
                }}
                aria-hidden="true"
              >
                <b>{fmtDate(star.date)}</b>
                <span>
                  {star.count} contribution{star.count === 1 ? "" : "s"}
                </span>
              </div>
            )}
            {layout && layout.stars.length === 0 && (
              <p className="empty mono sky-empty">no activity in this range</p>
            )}
          </div>
          <p className="sr-only" aria-live="polite">
            {label}
          </p>

          {stats && (
            <dl className="stats mono">
              <div>
                <dt>contributions</dt>
                <dd>{stats.total.toLocaleString("en")}</dd>
              </div>
              <div>
                <dt>active days</dt>
                <dd>{stats.activeDays}</dd>
              </div>
              <div>
                <dt>longest streak</dt>
                <dd>{stats.longestStreak} d</dd>
              </div>
            </dl>
          )}
        </>
      )}
    </section>
  );
}
