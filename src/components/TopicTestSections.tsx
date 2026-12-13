import Link from 'next/link';
import Icon from './Icon';
import type { TopicSet } from '@/lib/topicTests';

type Props = {
  sets: TopicSet[];
  counts: Map<string, number>;
  questions: number;
  minutes: number;
  signedIn: boolean;
};

/** The topic-wise test cards, in three groups. Used on the Topics & concepts page. */
export default function TopicTestSections({ sets, counts, questions, minutes, signedIn }: Props) {
  // Sets TW-01..05 are rules and administration, 06..11 general papers, the rest technical.
  const num = (code: string) => Number(code.replace(/\D/g, '')) || 0;
  const groups: [string, string, string, TopicSet[]][] = [
    ['rules', 'Rules and administration', 'For office, clerical and ministerial posts', sets.filter((s) => num(s.code) <= 5)],
    ['general', 'General papers', 'Common to almost every recruitment', sets.filter((s) => num(s.code) >= 6 && num(s.code) <= 11)],
    ['technical', 'Technical and domain', 'For technician, assistant and officer posts', sets.filter((s) => num(s.code) >= 12)],
  ];

  return (
    <>
      {groups.filter(([, , , list]) => list.length > 0).map(([id, title, note, list]) => (
        <div key={id} id={id} className="pt-6 scroll-mt-24">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <h3 className="text-lg">{title}</h3>
            <p className="text-sm text-muted">{note}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((s) => {
              const n = counts.get(s.code) ?? 0;
              return (
                <div key={s.code} className={`card p-4 sm:p-5 flex flex-col gap-3 ${n > 0 ? '' : 'opacity-60'}`}>
                  <span>{n > 0 ? <span className="tag tag-ok">Free</span> : <span className="tag tag-muted">Coming soon</span>}</span>
                  <h4 className="text-base leading-snug">{s.title}</h4>
                  {s.description && <p className="text-sm text-muted -mt-1">{s.description}</p>}
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-muted">
                    <span className="inline-flex items-center gap-1.5"><Icon name="questions" size={14} />{questions} Questions</span>
                    <span className="inline-flex items-center gap-1.5"><Icon name="clock" size={14} />{minutes} Mins</span>
                    {n > 0 && <span className="inline-flex items-center gap-1.5"><Icon name="layers" size={14} />{n.toLocaleString('en-IN')} in the bank</span>}
                  </p>
                  <div className="mt-auto pt-3 border-t border-line flex items-center justify-between">
                    <span className="code">{s.code}</span>
                    {n > 0 && <Link href={`/topic-tests/${s.slug}`} className="btn btn-primary btn-sm">{signedIn ? 'Start now' : 'Log in to start'}</Link>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}
