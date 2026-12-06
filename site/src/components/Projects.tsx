import { useEffect, useState } from "react";
import { config, loadJson, type ProfileFile, type ProjectMeta } from "../lib/data";

const repoUrl = (name: string) => `https://github.com/${config.login}/${name}`;

export default function Projects() {
  const [live, setLive] = useState<ProjectMeta[] | null>(null);

  useEffect(() => {
    loadJson<ProfileFile>("profile.json").then((p) => setLive(p?.projects ?? []));
  }, []);

  // Order follows profile.config.json; live metadata (description, language,
  // stars) fills in from the generated profile.json when it exists.
  const items: ProjectMeta[] = config.featured.map(
    (name) =>
      live?.find((p) => p.name.toLowerCase() === name.toLowerCase()) ?? {
        name,
        description: null,
        language: null,
        stars: 0,
        url: repoUrl(name),
        pushedAt: null,
      },
  );

  return (
    <section id="projects" className="section" aria-labelledby="projects-h">
      <h2 id="projects-h">Selected projects</h2>
      <ul className="projects">
        {items.map((p) => (
          <li key={p.name}>
            <a className="project" href={p.url} target="_blank" rel="noopener noreferrer">
              <span className="project-name mono">{p.name}</span>
              <span className="project-desc">
                {p.description ?? "Open on GitHub for details."}
              </span>
              <span className="project-meta mono">
                {p.language && <span>{p.language}</span>}
                {p.stars > 0 && <span>★ {p.stars}</span>}
                <span className="arrow" aria-hidden="true">
                  ↗
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
