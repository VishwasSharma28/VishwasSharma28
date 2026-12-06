export default function SectionHeading({ number, title, id }: { number: string; title: string; id: string }) {
  return <div className="section-heading"><span className="section-number mono">{number}</span><h2 id={id}>{title}</h2><span className="heading-rule" /></div>;
}
