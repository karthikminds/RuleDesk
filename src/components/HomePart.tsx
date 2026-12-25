/** One part of the home page: its name on the left (above on tablets and phones), its content beside it. */
export default function HomePart({ id, title, more, tint = false, children }: {
  id: string; title: string; more?: React.ReactNode; tint?: boolean; children: React.ReactNode;
}) {
  return (
    <section className={tint ? 'hm-pt hm-tint' : 'hm-pt'} aria-labelledby={id}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="hm-in">
          <div className="hm-name"><h2 id={id}>{title}</h2>{more}</div>
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </section>
  );
}
