import { config } from "../lib/data";

export default function Contact() {
  return (
    <footer id="contact" className="section contact" aria-labelledby="contact-h">
      <h2 id="contact-h">Contact</h2>
      <ul className="links mono">
        <li>
          <a href={`mailto:${config.contact.email}`}>{config.contact.email}</a>
        </li>
        <li>
          <a href={`https://${config.contact.linkedin}`} target="_blank" rel="noopener noreferrer">
            {config.contact.linkedin}
          </a>
        </li>
        <li>
          <a href={`https://github.com/${config.login}`} target="_blank" rel="noopener noreferrer">
            github.com/{config.login}
          </a>
        </li>
      </ul>
    </footer>
  );
}
