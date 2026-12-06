import { useEffect, useState } from "react";
import { config, loadJson, type ProfileFile, type ProjectMeta } from "../lib/data";
import SectionHeading from "./SectionHeading";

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
        languages: [],
        stars: 0,
        url: repoUrl(name),
        pushedAt: null,
      },
  );

  return (
    <section id="projects" className="section" aria-labelledby="projects-h">
      <SectionHeading number="02" title="Selected Projects" id="projects-h" />
      <ul className="projects">
        {items.map((p) => (
          <li key={p.name}>
            <a className="project" href={p.url} target="_blank" rel="noopener noreferrer">
              <span className="project-name mono">{p.name}</span>
              <span className="project-desc">
                {p.description ?? "Repository description not available yet."}
              </span>
              <span className="project-meta mono">
                {p.language && <span>{p.language}</span>}
                {p.languages?.filter((language) => language !== p.language).map((language) => <span key={language}>{language}</span>)}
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
