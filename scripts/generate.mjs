#!/usr/bin/env node
// Generates the contribution constellation + stats assets from GitHub data.
//
//   PROFILE_TOKEN=… node scripts/generate.mjs            # real data → repo files
//   node scripts/generate.mjs --fixture --out /tmp/x    # synthetic data, test only
//
// Writes normalized contribution/profile/terrain data and README SVGs. A file
// is only rewritten when its content changes, so Actions commits only updates.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchProfile, fetchRepos, fetchYear } from "./lib/github.mjs";
import { fixtureData } from "./lib/fixture.mjs";
import { calendarSvg, constellationSvg, statsSvg } from "./lib/svg.mjs";
import { addDays, windowStats } from "../site/src/lib/constellationLayout.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const config = JSON.parse(readFileSync(join(root, "profile.config.json"), "utf8"));
const fixture = flag("fixture");
const outDir = opt("out") ? resolve(opt("out")) : root;
if (fixture && outDir === root) {
  console.error("Refusing to write synthetic fixture data into the repository. Pass --out <dir>.");
  process.exit(1);
}

let written = 0;
function writeIfChanged(rel, content) {
  const file = join(outDir, rel);
  mkdirSync(dirname(file), { recursive: true });
  if (existsSync(file) && readFileSync(file, "utf8") === content) return;
  writeFileSync(file, content);
  written++;
  console.log(`  wrote ${rel}`);
}

// ---- gather ---------------------------------------------------------------
let profile, years, repos, to;
if (fixture) {
  ({ profile, years, repos, to } = fixtureData());
} else {
  const token = process.env.PROFILE_TOKEN;
  if (!token) {
    console.error("PROFILE_TOKEN is required. Add it under Settings → Secrets and variables → Actions → Repository secrets → New repository secret, name it PROFILE_TOKEN, then rerun this workflow.");
    process.exit(1);
  }
  const now = new Date();
  to = now.toISOString().slice(0, 10);
  profile = await fetchProfile(token, config.login);
  years = [];
  for (const y of profile.years) years.push(await fetchYear(token, config.login, y, now));
  repos = await fetchRepos(process.env.GITHUB_TOKEN || token, config.login, config.featured);
}

// Normalize sparse API results to a complete daily series for each contribution year.
const normalizedYears = years.map((year) => {
  const counts = new Map(year.days.filter(([date]) => date <= to));
  const days = [];
  const date = new Date(Date.UTC(year.year, 0, 1));
  const end = new Date(Date.UTC(year.year, 11, 31));
  for (; date <= end && date.toISOString().slice(0, 10) <= to; date.setUTCDate(date.getUTCDate() + 1)) {
    const key = date.toISOString().slice(0, 10);
    days.push([key, counts.get(key) ?? 0]);
  }
  return { ...year, days };
});

const allDays = normalizedYears.flatMap((y) => y.days.map(([date, count]) => ({ date, count })));
const active = allDays.filter((d) => d.count > 0);
const totalContributions = allDays.reduce((sum, day) => sum + day.count, 0);

// ---- derived stats --------------------------------------------------------
const activeSet = new Set(active.map((d) => d.date));
let cursor = activeSet.has(to) ? to : addDays(to, -1); // today may simply not have happened yet
let current = 0;
while (activeSet.has(cursor)) {
  current++;
  cursor = addDays(cursor, -1);
}
const longest = windowStats(allDays).longestStreak;

// ---- files ----------------------------------------------------------------
const contributions =
  "{\n" +
  `  "login": ${JSON.stringify(config.login)},\n` +
  `  "from": ${JSON.stringify(normalizedYears.length ? `${normalizedYears[0].year}-01-01` : to)},\n` +
  `  "to": ${JSON.stringify(to)},\n` +
  `  "years": {\n` +
  normalizedYears
    .map((y) => `    "${y.year}": { "total": ${y.total}, "days": ${JSON.stringify(y.days)} }`)
    .join(",\n") +
  "\n  }\n}\n";

const terrain = JSON.stringify({
  login: config.login,
  years: Object.fromEntries(normalizedYears.map((year) => [String(year.year), year.days])),
}, null, 2) + "\n";

const sum = (k) => years.reduce((s, y) => s + y[k], 0);
const profileJson =
  JSON.stringify(
    {
      login: config.login,
      followers: profile.followers,
      following: profile.following,
      publicRepos: profile.publicRepos,
      starsReceived: profile.starsReceived,
      totals: {
        contributions: totalContributions,
        commits: sum("commits"),
        pullRequests: sum("pullRequests"),
        issues: sum("issues"),
      },
      streak: { current, longest },
      projects: repos,
      ...(fixture ? { fixture: true } : {}),
    },
    null,
    2,
  ) + "\n";

console.log(`${config.login}: ${active.length} active days across ${years.length} year(s), through ${to}`);
writeIfChanged("data/contributions.json", contributions);
writeIfChanged("data/contribution-terrain.json", terrain);
writeIfChanged("data/profile.json", profileJson);
writeIfChanged("assets/constellation.svg", constellationSvg(allDays, to));
writeIfChanged("assets/calendar.svg", calendarSvg(allDays, to));
writeIfChanged(
  "assets/stats.svg",
  statsSvg([
    { label: "total contributions", value: totalContributions.toLocaleString("en-US") },
    { label: "current streak", value: `${current} d` },
    { label: "longest streak", value: `${longest} d` },
    { label: "public repos", value: String(profile.publicRepos) },
    { label: "stars earned", value: String(profile.starsReceived) },
    { label: "followers", value: String(profile.followers) },
    { label: "pull requests", value: String(sum("pullRequests")) },
    { label: "issues", value: String(sum("issues")) },
  ]),
);
console.log(written ? `${written} file(s) updated.` : "No changes.");
