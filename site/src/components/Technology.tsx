import SectionHeading from "./SectionHeading";

const groups = [
  ["Languages", "JavaScript", "TypeScript"],
  ["AI / ML", "AI / ML exploration", "Applied experiments"],
  ["Frontend", "React", "Vite", "CSS", "Three.js"],
  ["Backend", "Node.js", "GitHub GraphQL API"],
  ["Databases", "No database configured"],
  ["Infrastructure & tools", "GitHub Actions", "GitHub Pages", "Git"],
];

export default function Technology() {
  return <section id="technology" className="section" aria-labelledby="technology-h">
    <SectionHeading number="03" title="Technology Stack" id="technology-h" />
    <div className="technology-grid">{groups.map(([title, ...items], i) => <article className="tech-card" key={title}>
      <p className="tech-label mono">{String(i + 1).padStart(2, "0")} / {title}</p>
      <div className="tech-tags">{items.map((item) => <span key={item}>{item}</span>)}</div>
    </article>)}</div>
  </section>;
}
