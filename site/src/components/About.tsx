import { config } from "../lib/data";
import SectionHeading from "./SectionHeading";

export default function About() {
  return <section id="operator" className="section" aria-labelledby="about-h">
    <SectionHeading number="01" title="Operator Profile" id="about-h" />
    <div className="operator-panel">
      <div className="operator-index mono">IDENTITY / 001<br />STATUS / ACTIVE</div>
      <div><p className="operator-role">{config.role}</p>
        <p className="operator-copy">Exploring AI / ML, backend systems, developer tools, open source and distributed systems.</p>
        <p className="operator-tag mono">{config.tagline}</p></div>
    </div>
  </section>;
}
