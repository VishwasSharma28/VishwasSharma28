import { useEffect, useState } from "react";
import { loadJson, type ProfileFile } from "../lib/data";
import SectionHeading from "./SectionHeading";

export default function Telemetry() {
  const [profile, setProfile] = useState<ProfileFile | null | undefined>();
  useEffect(() => { loadJson<ProfileFile>("profile.json").then(setProfile); }, []);
  const metrics: [string, string][] = profile ? [
    ["Total contributions", profile.totals.contributions.toLocaleString("en")],
    ["Current streak", `${profile.streak.current} days`],
    ["Longest streak", `${profile.streak.longest} days`],
    ["Public repositories", String(profile.publicRepos)],
    ["Stars received", String(profile.starsReceived)],
    ["Followers", String(profile.followers)],
    ["Pull requests", profile.totals.pullRequests.toLocaleString("en")],
    ["Issues", profile.totals.issues.toLocaleString("en")],
  ] : [];
  return <section id="telemetry" className="section" aria-labelledby="telemetry-h">
    <SectionHeading number="04" title="GitHub Telemetry" id="telemetry-h" />
    {profile === undefined && <p className="empty mono">Loading profile telemetry…</p>}
    {profile === null && <p className="empty mono">Live telemetry is waiting for the first successful contribution data run.</p>}
    {profile && <dl className="telemetry-grid">{metrics.map(([label, value], i) => <div className="metric-card" key={label}>
      <dt className="mono"><span>{String(i + 1).padStart(2, "0")}</span>{label}</dt><dd>{value}</dd>
    </div>)}</dl>}
  </section>;
}
