import { config } from "../lib/data";

export default function About() {
  return (
    <section id="about" className="section" aria-labelledby="about-h">
      <h2 id="about-h">About</h2>
      <div className="terminal" role="group" aria-label="Terminal-style introduction">
        <div className="terminal-bar mono" aria-hidden="true">
          <span />
          <span />
          <span />
          <em>zsh — {config.login.toLowerCase()}</em>
        </div>
        <div className="terminal-body mono">
          <p>
            <span className="prompt">$</span> whoami
          </p>
          <p className="out">
            {config.name} — {config.role.toLowerCase()}
          </p>
          <p>
            <span className="prompt">$</span> cat focus.txt
          </p>
          <p className="out">{config.focus.join("  ·  ").toLowerCase()}</p>
          <p>
            <span className="prompt">$</span> cat personality.txt
          </p>
          <p className="out">{config.tagline.toLowerCase()}</p>
          <p>
            <span className="prompt">$</span> ratio
          </p>
          <div className="meters">
            <Meter label="ideas" pct={91} />
            <Meter label="execution" pct={24} />
          </div>
          <p>
            <span className="prompt">$</span> status
          </p>
          <p className="out">
            {config.status.toLowerCase()}
            <span className="caret" aria-hidden="true" />
          </p>
        </div>
      </div>
    </section>
  );
}

function Meter({ label, pct }: { label: string; pct: number }) {
  return (
    <div className="meter" role="img" aria-label={`${label}: ${pct} percent`}>
      <span>{label}</span>
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${pct}%` }} />
      </div>
      <b>{pct}%</b>
    </div>
  );
}
