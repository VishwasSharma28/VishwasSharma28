import config from "../../../profile.config.json";

export { config };

export interface ContributionsFile {
  login: string;
  /** Calendar window covered, inclusive. */
  from: string;
  to: string;
  /** Daily contribution counts, including zero-activity days. */
  years: Record<string, { total: number; days: [string, number][] }>;
}

export interface ProjectMeta {
  name: string;
  description: string | null;
  language: string | null;
  languages?: string[];
  stars: number;
  url: string;
  pushedAt: string | null;
}

export interface ProfileFile {
  login: string;
  followers: number;
  following: number;
  publicRepos: number;
  starsReceived: number;
  totals: { contributions: number; commits: number; pullRequests: number; issues: number };
  streak: { current: number; longest: number };
  projects: ProjectMeta[];
}

const base = import.meta.env.BASE_URL;

/** Fetch a generated JSON file. Returns null if absent (e.g. before the first workflow run). */
export async function loadJson<T>(name: string): Promise<T | null> {
  try {
    const res = await fetch(`${base}data/${name}`, { cache: "no-cache" });
    if (!res.ok) return null;
    // A dev server may answer a missing file with index.html.
    if (!(res.headers.get("content-type") ?? "").includes("json")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const assetUrl = (path: string) => `${base}${path}`;
