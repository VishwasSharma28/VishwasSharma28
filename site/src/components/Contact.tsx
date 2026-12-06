import { config } from "../lib/data";
import SectionHeading from "./SectionHeading";

const links = [
  { label: "LinkedIn", value: config.contact.linkedin, href: `https://${config.contact.linkedin}`, tone: "green" },
  { label: "Email", value: config.contact.email, href: `mailto:${config.contact.email}`, tone: "cyan" },
  { label: "GitHub", value: `github.com/${config.login}`, href: `https://github.com/${config.login}`, tone: "amber" },
];

export default function Contact() {
  return <footer id="contact" className="section contact" aria-labelledby="contact-h">
    <SectionHeading number="07" title="Connect With Me" id="contact-h" />
    <ul className="links">{links.map((link) => <li key={link.label}>
      <a className={`contact-card ${link.tone}`} href={link.href} target={link.href.startsWith("mailto:") ? undefined : "_blank"} rel="noopener noreferrer">
        <span className="contact-label mono">{link.label}</span><span>{link.value}</span><span className="contact-arrow" aria-hidden="true">↗</span>
      </a>
    </li>)}</ul>
    <p className="footer-note mono">VISHWAS SHARMA / PERSONAL PROFILE / {new Date().getFullYear()}</p>
  </footer>;
}
