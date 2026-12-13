import Link from 'next/link';
import Icon from './Icon';
import type { TopicSet } from '@/lib/topicTests';
import { chapterLabel, type ChapterGroup } from '@/lib/chapters';

type Props = {
  sets: TopicSet[];
  counts: Map<string, number>;
  /** Chapter practice for each topic set, by set code, grouped by concept. */
  chapters?: Record<string, ChapterGroup[]>;
  questions: number;
  minutes: number;
  signedIn: boolean;
};

const fmt = (v: number) => v.toLocaleString('en-IN');

/**
 * The topic-wise test cards, in three groups, each with the chapters of its
 * subject, so a subject shows once. Used on the Topics & concepts page.
 */
export default function TopicTestSections({ sets, counts, chapters = {}, questions, minutes, signedIn }: Props) {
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 grid-flow-dense">
            {list.map((s) => {
              const n = counts.get(s.code) ?? 0;
              const chapterGroups = chapters[s.code] ?? [];
              const chapterTotal = chapterGroups.reduce((t, g) => t + g.chapters.length, 0);
              const wide = chapterTotal > 0;
              return (
                <div key={s.code}
                  className={`card p-4 sm:p-5 flex flex-col gap-3 ${wide ? 'sm:col-span-2 lg:col-span-3' : ''} ${n > 0 || wide ? '' : 'opacity-60'}`}>
                  <div className={wide ? 'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between' : 'contents'}>
                    <div className="flex flex-col gap-3">
                      <span>{n > 0 ? <span className="tag tag-ok">Free</span> : <span className="tag tag-muted">Coming soon</span>}</span>
                      <h4 className="text-base leading-snug">{s.title}</h4>
                      {s.description && <p className="text-sm text-muted -mt-1">{s.description}</p>}
                      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-muted">
                        <span className="inline-flex items-center gap-1.5"><Icon name="questions" size={14} />{questions} Questions</span>
                        <span className="inline-flex items-center gap-1.5"><Icon name="clock" size={14} />{minutes} Mins</span>
                        {n > 0 && <span className="inline-flex items-center gap-1.5"><Icon name="layers" size={14} />{fmt(n)} in the bank</span>}
                        {wide && <span className="inline-flex items-center gap-1.5"><Icon name="doc" size={14} />{chapterTotal} {chapterTotal === 1 ? 'chapter' : 'chapters'}</span>}
                      </p>
                    </div>
                    {wide && n > 0 && (
                      <div className="flex items-center gap-3 sm:flex-col sm:items-end shrink-0">
                        <span className="code">{s.code}</span>
                        <Link href={`/topic-tests/${s.slug}`} className="btn btn-primary btn-sm">{signedIn ? 'Start topic test' : 'Log in to start'}</Link>
                      </div>
                    )}
                  </div>

                  {wide && (
                    <div className="pt-3 border-t border-line">
                      <p className="text-sm font-semibold">Practise chapter by chapter</p>
                      <div className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                        {chapterGroups.map((g) => (
                          <div key={g.name}>
                            {chapterGroups.length > 1 && <p className="text-xs font-semibold uppercase tracking-wide text-muted">{g.name}</p>}
                            <ul className="divide-y divide-line">
                              {g.chapters.map((c) => {
                                const [no, name] = chapterLabel(c.title);
                                return (
                                  <li key={c.code}>
                                    <Link href={`/paper/${c.slug}`} className="flex items-center gap-3 py-2 text-sm hover:text-brand">
                                      {no && <span className="chip !text-xs shrink-0">Ch {no}</span>}
                                      <span className="flex-1">{name}</span>
                                      <span className="text-xs text-muted whitespace-nowrap">{fmt(c.question_count ?? 0)} Qs →</span>
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {!wide && (
                    <div className="mt-auto pt-3 border-t border-line flex items-center justify-between">
                      <span className="code">{s.code}</span>
                      {n > 0 && <Link href={`/topic-tests/${s.slug}`} className="btn btn-primary btn-sm">{signedIn ? 'Start now' : 'Log in to start'}</Link>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}
