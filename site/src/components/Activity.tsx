import { useEffect, useMemo, useState } from "react";
import { loadJson, type ContributionsFile } from "../lib/data";
import SectionHeading from "./SectionHeading";

type Day = { date: string; count: number };
const dateLabel = (date: string) => new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
function completeYear(data: ContributionsFile, year: string): Day[] {
  const raw = new Map(data.years[year]?.days ?? []);
  const start = new Date(Date.UTC(Number(year), 0, 1));
  const end = new Date(Date.UTC(Number(year), 11, 31));
  const days: Day[] = [];
  for (let d = start; d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    if (date <= data.to) days.push({ date, count: raw.get(date) ?? 0 });
  }
  return days;
}
function level(n: number, max: number) { return n === 0 ? 0 : n <= max * .25 ? 1 : n <= max * .5 ? 2 : n <= max * .75 ? 3 : 4; }
const palette = ["#14231D", "#315841", "#6FBA77", "#B6F09C", "#42E8D4"];

export default function Activity() {
  const [data, setData] = useState<ContributionsFile | null | undefined>();
  const [year, setYear] = useState("");
  const [selected, setSelected] = useState<Day | null>(null);
  useEffect(() => { loadJson<ContributionsFile>("contributions.json").then((next) => {
    setData(next);
    if (next) setYear(Object.keys(next.years).sort().at(-1) ?? "");
  }); }, []);
  const years = useMemo(() => data ? Object.keys(data.years).sort().reverse() : [], [data]);
  const days = useMemo(() => data && year ? completeYear(data, year) : [], [data, year]);
  const max = Math.max(1, ...days.map((d) => d.count));
  const firstWeekday = days.length ? (new Date(`${days[0].date}T00:00:00Z`).getUTCDay() + 6) % 7 : 0;
  const weeks = Math.ceil((firstWeekday + days.length) / 7);
  const monthStarts = days.filter((d) => d.date.endsWith("-01")).map((d) => ({
    label: new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(new Date(`${d.date}T00:00:00Z`)),
    week: Math.floor((firstWeekday + days.indexOf(d)) / 7),
  }));
  const selectedDay = selected ?? days.at(-1) ?? null;
  const activeDays = days.filter((d) => d.count > 0).length;

  return <>
    <section id="calendar" className="section" aria-labelledby="calendar-h">
      <SectionHeading number="05" title="Contribution Calendar" id="calendar-h" />
      <div className="activity-toolbar"><p className="section-note">A daily record of public contributions. Each square is one day.</p>
        {data && <label className="year-select mono">YEAR <select value={year} onChange={(e) => { setYear(e.target.value); setSelected(null); }}>{years.map((y) => <option key={y}>{y}</option>)}</select></label>}
      </div>
      {data === undefined && <p className="empty mono">Loading contribution data…</p>}
      {data === null && <p className="empty mono">Contribution data is not available yet. Run the contribution workflow to generate live data.</p>}
      {data && <div className="viz-panel">
        <div className="calendar-scroll" tabIndex={0} aria-label={`${year} contribution calendar; horizontally scrollable on small screens`}>
          <div className="calendar" style={{ gridTemplateColumns: `42px repeat(${weeks}, 13px)` }}>
            <div className="calendar-months" style={{ gridColumn: `2 / span ${weeks}` }}>{monthStarts.map((m) => <span key={`${m.week}-${m.label}`} style={{ gridColumn: m.week + 1 }}>{m.label}</span>)}</div>
            <div className="weekday-labels mono"><span>Mon</span><span>Wed</span><span>Fri</span></div>
            <div className="calendar-grid" style={{ gridTemplateColumns: `repeat(${weeks}, 13px)`, gridTemplateRows: "repeat(7, 13px)" }}>
              {days.map((d, i) => {
                const day = new Date(`${d.date}T00:00:00Z`).getUTCDay();
                const row = (day + 6) % 7;
                const col = Math.floor((firstWeekday + i) / 7);
                return <button key={d.date} className={`day-cell level-${level(d.count, max)}`} style={{ gridColumn: col + 1, gridRow: row + 1 }} title={`${dateLabel(d.date)} · ${d.count} contributions`} aria-label={`${dateLabel(d.date)}: ${d.count} contributions`} onClick={() => setSelected(d)} onFocus={() => setSelected(d)} />;
              })}
            </div>
          </div>
        </div>
        <div className="viz-foot mono"><span>{selectedDay ? `${dateLabel(selectedDay.date)} · ${selectedDay.count} contributions` : `${days.length} days`}</span><span>{activeDays} active days</span><span className="legend">LESS {palette.map((c, i) => <i key={i} style={{ background: c }} />)} MORE</span></div>
      </div>}
    </section>

    <section id="terrain" className="section" aria-labelledby="terrain-h">
      <SectionHeading number="06" title="Contribution Terrain" id="terrain-h" />
      <div className="activity-toolbar"><p className="section-note">Daily activity rises into a low-relief landscape. Select a tile for its count.</p><span className="vector-note mono">SVG / VECTOR VIEW</span></div>
      {data && <div className="viz-panel terrain-panel">
        <div className="terrain-scroll" tabIndex={0} aria-label={`${year} contribution terrain; horizontally scrollable on small screens`}>
          <svg className="terrain-svg" viewBox={`0 0 ${Math.max(880, weeks * 16 + 56)} 196`} role="img" aria-label={`${year} contribution terrain with ${activeDays} active days`}>
            <g className="terrain-months mono">{monthStarts.map((m) => <text key={`${m.week}-${m.label}`} x={36 + m.week * 16} y="14">{m.label}</text>)}</g>
            <g transform="translate(32 42)">{days.map((d, i) => {
              const day = new Date(`${d.date}T00:00:00Z`).getUTCDay();
              const week = Math.floor((firstWeekday + i) / 7);
              const baseY = day * 17;
              const h = d.count ? 3 + 11 * Math.sqrt(d.count / max) : 1.5;
              const fill = palette[level(d.count, max)];
              const points = `0,${baseY - h} 7,${baseY - h - 4} 14,${baseY - h} 7,${baseY - h + 4}`;
              return <g key={d.date} transform={`translate(${week * 16} 0)`} className="terrain-tile" role="button" tabIndex={0} aria-label={`${dateLabel(d.date)}: ${d.count} contributions`} onClick={() => setSelected(d)} onFocus={() => setSelected(d)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(d); } }}>
                <title>{dateLabel(d.date)} · {d.count} contributions</title>
                <polygon points={`0,${baseY - 1.5} 7,${baseY + 2.5} 7,${baseY - h + 4} 0,${baseY - h}`} fill="#21392E" />
                <polygon points={`7,${baseY + 2.5} 14,${baseY - 1.5} 14,${baseY - h} 7,${baseY - h + 4}`} fill="#294638" />
                <polygon points={points} fill={fill} stroke="#090D0B" strokeWidth=".7" />
                <rect x="-1" y={baseY - h - 6} width="16" height={h + 12} fill="transparent" />
              </g>;
            })}</g>
          </svg>
        </div>
        <div className="viz-foot mono"><span>{selectedDay ? `${dateLabel(selectedDay.date)} · ${selectedDay.count} contributions` : `${days.length} days`}</span><span>Height = activity</span><span className="legend">QUIET {palette.map((c, i) => <i key={i} style={{ background: c }} />)} BUSY</span></div>
      </div>}
      {data === null && <p className="empty mono">Terrain will appear when real contribution data is generated.</p>}
    </section>
  </>;
}
