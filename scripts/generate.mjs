#!/usr/bin/env node
// Generates the contribution constellation + stats assets from GitHub data.
//
//   GITHUB_TOKEN=… node scripts/generate.mjs            # real data → repo files
//   node scripts/generate.mjs --fixture --out /tmp/x    # synthetic data, test only
//
// Writes data/contributions.json, data/profile.json, assets/constellation.svg
// and assets/stats.svg. A file is only rewritten when its content changed, so
// the workflow can tell "nothing new" from "something to commit".
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchProfile, fetchRepos, fetchYear } from "./lib/github.mjs";
import { fixtureData } from "./lib/fixture.mjs";
import { constellationSvg, statsSvg } from "./lib/svg.mjs";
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
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!token) {
    console.error("GITHUB_TOKEN is not set.");
    process.exit(1);
  }
  const now = new Date();
  to = now.toISOString().slice(0, 10);
  profile = await fetchProfile(token, config.login);
  years = [];
  for (const y of profile.years) years.push(await fetchYear(token, config.login, y, now));
  repos = await fetchRepos(token, config.login, config.featured);
}

// Calendar padding can list days after today; drop them.
for (const y of years) y.days = y.days.filter(([d]) => d <= to);

const allDays = years.flatMap((y) => y.days.map(([date, count]) => ({ date, count })));
const active = allDays.filter((d) => d.count > 0);

// ---- derived stats --------------------------------------------------------
const activeSet = new Set(active.map((d) => d.date));
let cursor = activeSet.has(to) ? to : addDays(to, -1); // today may simply not have happened yet
let current = 0;
while (activeSet.has(cursor)) {
  current++;
  cursor = addDays(cursor, -1);
}
const longest = windowStats(allDays).longestStreak;
const lastYearStart = addDays(to, -364);
const lastYear = windowStats(allDays.filter((d) => d.date >= lastYearStart && d.date <= to));

// ---- files ----------------------------------------------------------------
const contributions =
  "{\n" +
  `  "login": ${JSON.stringify(config.login)},\n` +
  `  "from": ${JSON.stringify(years.length ? `${years[0].year}-01-01` : to)},\n` +
  `  "to": ${JSON.stringify(to)},\n` +
  `  "years": {\n` +
  years
    .map((y) => `    "${y.year}": { "total": ${y.total}, "days": ${JSON.stringify(y.days.filter(([, n]) => n > 0))} }`)
    .join(",\n") +
  "\n  }\n}\n";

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
        contributions: sum("total"),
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
writeIfChanged("data/profile.json", profileJson);
writeIfChanged("assets/constellation.svg", constellationSvg(allDays, to));
writeIfChanged(
  "assets/stats.svg",
  statsSvg([
    { label: "contributions · 12 mo", value: lastYear.total.toLocaleString("en-US") },
    { label: "current streak", value: `${current} d` },
    { label: "longest streak", value: `${longest} d` },
    { label: "public repos", value: String(profile.publicRepos) },
    { label: "stars earned", value: String(profile.starsReceived) },
  ]),
);
console.log(written ? `${written} file(s) updated.` : "No changes.");
