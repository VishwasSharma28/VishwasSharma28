// SVG renderers. Pure string output — no DOM, no dependencies.
// Layout comes from the same module the interactive site uses.
import { addDays, layoutStars, weekStart, windowStats } from "../../site/src/lib/constellationLayout.ts";

const C = {
  bg: "#090D0B",
  bg2: "#14231D",
  line: "#294638",
  accent: "#B6F09C",
  accent2: "#42E8D4",
  gold: "#D5A85C",
  text: "#E6EEE8",
  muted: "#82948A",
};
const TIER = { 1: C.muted, 2: C.accent, 3: C.accent2, 4: C.gold };
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', monospace";
const SANS = "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const n1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = (n) => n.toLocaleString("en-US");

/** Static GitHub-style contribution calendar for README rendering. */
export function calendarSvg(days, to) {
  const W = 980, cell = 12, gap = 3, left = 48, top = 42;
  const end = new Date(`${to}T00:00:00Z`);
  const requestedStart = new Date(end);
  requestedStart.setUTCDate(requestedStart.getUTCDate() - 364);
  const start = new Date(requestedStart);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  const firstOffset = Math.round((requestedStart - start) / 86400000);
  const map = new Map(days.map((d) => [d.date, d.count]));
  const max = Math.max(1, ...map.values());
  const color = (n) => n === 0 ? C.bg2 : n <= max * .25 ? "#315841" : n <= max * .5 ? "#6fba77" : n <= max * .75 ? C.accent : C.accent2;
  const cells = [];
  for (let i = firstOffset; i < firstOffset + 365; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    if (d > end) break;
    const date = d.toISOString().slice(0, 10);
    const x = left + Math.floor(i / 7) * (cell + gap);
    const y = top + d.getUTCDay() * (cell + gap);
    const count = map.get(date) ?? 0;
    cells.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${color(count)}"><title>${date}: ${count} contributions</title></rect>`);
  }
  const months = [];
  for (let i = firstOffset; i < firstOffset + 365; i++) {
    const d = new Date(start); d.setUTCDate(start.getUTCDate() + i);
    if (d > end) break;
    if (d.getUTCDate() === 1) months.push(`<text x="${left + Math.floor(i / 7) * (cell + gap)}" y="27">${MONTHS[d.getUTCMonth()]}</text>`);
  }
  const H = top + 7 * (cell + gap) + 20;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">
<title id="t">GitHub contribution calendar</title><desc id="d">Daily contributions for the 365 days through ${esc(to)}.</desc>
<rect width="100%" height="100%" rx="12" fill="${C.bg}"/><rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="11.5" fill="none" stroke="${C.line}"/>
<g font-family="${MONO}" font-size="10" fill="${C.muted}">${months.join("")}<text x="10" y="${top + 18}">Sun</text><text x="10" y="${top + 48}">Tue</text><text x="10" y="${top + 78}">Thu</text></g>${cells.join("")}
<text x="${W - 108}" y="${H - 7}" font-family="${MONO}" font-size="10" fill="${C.muted}">LESS</text>
${[C.bg2,"#315841","#6fba77",C.accent,C.accent2].map((c,i)=>`<rect x="${W-77+i*14}" y="${H-17}" width="10" height="10" rx="2" fill="${c}"/>`).join("")}</svg>`;
}

/** days: [{date,count}], to: "YYYY-MM-DD" */
export function constellationSvg(days, to) {
  const W = 880;
  const H = 300;
  const start = addDays(weekStart(to), -52 * 7);
  const layout = layoutStars(days, {
    start,
    end: to,
    width: W,
    height: H,
    padX: 30,
    padTop: 58,
    padBottom: 36,
    rMin: 1.1,
    rMax: 4.2,
  });
  const stats = windowStats(days.filter((d) => d.date >= start && d.date <= to));

  const lines = layout.lines
    .map(([a, b]) => {
      const p = layout.stars[a];
      const q = layout.stars[b];
      return `M${n1(p.x)} ${n1(p.y)}L${n1(q.x)} ${n1(q.y)}`;
    })
    .join("");

  const halos = layout.stars
    .filter((s) => s.tier >= 3)
    .map((s) => `<circle cx="${n1(s.x)}" cy="${n1(s.y)}" r="${n1(s.r * 2.8)}" fill="${TIER[s.tier]}" opacity="0.13"/>`)
    .join("");

  const stars = layout.stars
    .map((s, i) => {
      const tw = s.tier >= 3 ? ` class="tw" style="animation-delay:-${(i * 0.77) % 6}s"` : "";
      return `<circle${tw} cx="${n1(s.x)}" cy="${n1(s.y)}" r="${n1(s.r)}" fill="${TIER[s.tier]}" opacity="${n1(0.55 + 0.1 * s.tier)}"/>`;
    })
    .join("");

  const months = layout.months
    .map((m) => `<text x="${n1(m.x)}" y="${H - 14}" text-anchor="middle">${esc(m.label)}</text>`)
    .join("");

  const legend = [1, 2, 3, 4]
    .map((t, i) => `<circle cx="${W - 150 + i * 16}" cy="26" r="${2 + i * 0.7}" fill="${TIER[t]}"/>`)
    .join("");

  const summary = `${fmt(stats.total)} contributions on ${stats.activeDays} days in the last 12 months`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">
<title id="t">Contribution constellation</title>
<desc id="d">${esc(summary)}. Each star is a day with activity; larger, brighter stars are busier days.</desc>
<style>
.tw{animation:tw 5.5s ease-in-out infinite}
@keyframes tw{0%,100%{opacity:.6}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){.tw{animation:none}}
</style>
<defs><radialGradient id="g" cx="50%" cy="0%" r="120%"><stop offset="0" stop-color="${C.bg2}"/><stop offset="0.7" stop-color="${C.bg}"/></radialGradient></defs>
<rect width="${W}" height="${H}" rx="12" fill="url(#g)"/>
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="11.5" fill="none" stroke="${C.line}"/>
<g font-family="${MONO}" font-size="11" fill="${C.muted}">
<text x="30" y="30" letter-spacing="1.4" fill="${C.text}">CONTRIBUTION CONSTELLATION</text>
<text x="30" y="46">${esc(summary)}</text>
<text x="${W - 160}" y="30" text-anchor="end">less</text>
<text x="${W - 78}" y="30">more</text>
${months}
</g>
${legend}
<path d="${lines}" fill="none" stroke="${C.accent2}" stroke-opacity="0.22" stroke-width="0.7"/>
${halos}
${stars}
</svg>
`;
}

/** cells: [{label, value}] */
export function statsSvg(cells) {
  const W = 1040;
  const H = 164;
  const cols = 4;
  const cw = (W - 48) / cols;
  const body = cells
    .map((c, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = 24 + col * cw, y = 16 + row * 76;
      const bar = col > 0 ? `<path d="M${n1(x - 8)} ${y + 4}V${y + 58}" stroke="${C.line}"/>` : "";
      return `${bar}<text x="${n1(x + (col > 0 ? 8 : 0))}" y="${y + 28}" font-family="${SANS}" font-size="25" font-weight="600" fill="${C.text}" letter-spacing="-0.5">${esc(c.value)}</text><text x="${n1(x + (col > 0 ? 8 : 0))}" y="${y + 51}" font-family="${MONO}" font-size="9.5" fill="${C.muted}" letter-spacing="0.5">${esc(c.label.toUpperCase())}</text>`;
    })
    .join("");
  const summary = cells.map((c) => `${c.label}: ${c.value}`).join(", ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(summary)}">
<title>GitHub statistics</title>
<rect width="${W}" height="${H}" rx="12" fill="${C.bg}"/>
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="11.5" fill="none" stroke="${C.line}"/>
${body}
</svg>
`;
}
