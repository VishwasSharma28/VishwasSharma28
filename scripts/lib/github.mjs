// Minimal GitHub GraphQL client (no dependencies, Node 20+).
const ENDPOINT = "https://api.github.com/graphql";

export async function gql(token, query, variables = {}, attempt = 0) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "profile-constellation",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status >= 500 && attempt < 2) {
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    return gql(token, query, variables, attempt + 1);
  }
  if (!res.ok) throw new Error(`GitHub GraphQL HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = await res.json();
  if (body.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${body.errors.map((e) => e.message).join("; ")}`);
  }
  return body.data;
}

const PROFILE = `
query($login: String!, $after: String) {
  user(login: $login) {
    name
    createdAt
    followers { totalCount }
    following { totalCount }
    publicRepos: repositories(ownerAffiliations: OWNER, privacy: PUBLIC) { totalCount }
    owned: repositories(ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, first: 100, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes { stargazerCount }
    }
    contributionsCollection { contributionYears }
  }
}`;

const YEAR = `
query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalIssueContributions
      totalPullRequestContributions
      totalPullRequestReviewContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

export async function fetchProfile(token, login) {
  let after = null;
  let stars = 0;
  let head;
  do {
    const { user } = await gql(token, PROFILE, { login, after });
    if (!user) throw new Error(`GitHub user "${login}" not found`);
    head ??= user;
    stars += user.owned.nodes.reduce((s, n) => s + n.stargazerCount, 0);
    after = user.owned.pageInfo.hasNextPage ? user.owned.pageInfo.endCursor : null;
  } while (after);
  return {
    name: head.name,
    createdAt: head.createdAt,
    followers: head.followers.totalCount,
    following: head.following.totalCount,
    publicRepos: head.publicRepos.totalCount,
    starsReceived: stars,
    years: [...head.contributionsCollection.contributionYears].sort(),
  };
}

export async function fetchYear(token, login, year, now = new Date()) {
  const from = `${year}-01-01T00:00:00Z`;
  const yearEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59));
  const to = (yearEnd < now ? yearEnd : now).toISOString();
  const { user } = await gql(token, YEAR, { login, from, to });
  const c = user.contributionsCollection;
  const days = c.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
  return {
    year,
    total: c.contributionCalendar.totalContributions,
    commits: c.totalCommitContributions,
    pullRequests: c.totalPullRequestContributions,
    issues: c.totalIssueContributions,
    // The calendar pads the first/last week with neighbouring-year days; keep only this year's.
    days: days.filter((d) => d.date.startsWith(String(year))).map((d) => [d.date, d.contributionCount]),
  };
}

export async function fetchRepos(token, login, names) {
  const safe = names.filter((n) => /^[A-Za-z0-9._-]+$/.test(n));
  if (!safe.length) return [];
  const fields = safe
    .map(
      (n, i) => `r${i}: repository(owner: ${JSON.stringify(login)}, name: ${JSON.stringify(n)}) {
        name description url stargazerCount pushedAt isFork isArchived primaryLanguage { name } languages(first: 5) { nodes { name } }
      }`,
    )
    .join("\n");
  const data = await gql(token, `query { ${fields} }`);
  return safe
    .map((_, i) => data[`r${i}`])
    .filter(Boolean)
    .map((r) => ({
      name: r.name,
      description: r.description,
      language: r.primaryLanguage?.name ?? null,
      languages: r.languages.nodes.map((language) => language.name),
      stars: r.stargazerCount,
      url: r.url,
      pushedAt: r.pushedAt ? r.pushedAt.slice(0, 10) : null,
    }));
}
