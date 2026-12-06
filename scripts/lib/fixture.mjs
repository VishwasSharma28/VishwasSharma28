// Deterministic SYNTHETIC data, used only to test the generator and renderers
// offline. Never written into the repository: generate.mjs requires --out.
export function fixtureData(today = "2026-12-02") {
  let s = 1234567;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const years = [];
  const end = new Date(`${today}T00:00:00Z`);
  for (const year of [2023, 2024, 2025, 2026]) {
    const days = [];
    for (let d = new Date(Date.UTC(year, 0, 1)); d.getUTCFullYear() === year && d <= end; d = new Date(d.getTime() + 864e5)) {
      const dow = d.getUTCDay();
      const burst = Math.sin(d.getTime() / 864e5 / 23) > 0.1;
      const p = (dow === 0 || dow === 6 ? 0.25 : 0.55) * (burst ? 1.5 : 0.7);
      if (rnd() < p) {
        const n = 1 + Math.floor(Math.pow(rnd(), 2.2) * (burst ? 16 : 7));
        days.push([d.toISOString().slice(0, 10), n]);
      }
    }
    years.push({
      year,
      total: days.reduce((a, [, n]) => a + n, 0),
      commits: 0,
      pullRequests: 0,
      issues: 0,
      days,
    });
  }
  return {
    profile: {
      name: "FIXTURE",
      createdAt: "2023-01-01T00:00:00Z",
      followers: 0,
      following: 0,
      publicRepos: 0,
      starsReceived: 0,
      years: years.map((y) => y.year),
    },
    years,
    repos: [],
    to: today,
  };
}
