import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  topicSetCounts, topicSettings, topicTestsLive, topicTestsVisible, type TopicSet,
} from '@/lib/topicTests';

export const metadata = { title: 'Topic-wise exams' };

export default async function TopicTestsPage() {
  const supabase = await createClient();
  if (!(await topicTestsVisible(supabase))) notFound();

  const [{ data }, counts, live, settings] = await Promise.all([
    supabase.from('topic_sets').select('code,slug,title,description,sort_order').order('sort_order'),
    topicSetCounts(supabase),
    topicTestsLive(supabase),
    topicSettings(supabase),
  ]);
  const sets = (data ?? []) as TopicSet[];

  // Sets TW-01..05 are rules and administration, 06..11 general papers, the rest technical.
  const num = (code: string) => Number(code.replace(/\D/g, '')) || 0;
  const groups: [string, string, TopicSet[]][] = [
    ['Rules and administration', 'For office, clerical and ministerial posts', sets.filter((s) => num(s.code) <= 5)],
    ['General papers', 'Common to almost every recruitment', sets.filter((s) => num(s.code) >= 6 && num(s.code) <= 11)],
    ['Technical and domain', 'For technician, assistant and officer posts', sets.filter((s) => num(s.code) >= 12)],
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      {!live && (
        <p className="mb-5 rounded-md border border-line bg-brand-soft px-4 py-3 text-sm">
          Preview: only admins can see this page. It goes into the menu for everyone once
          <code className="mx-1">topic_tests_live</code> is set to true.
        </p>
      )}
      <p className="eyebrow">Practice</p>
      <h1 className="mt-2 text-3xl sm:text-4xl">Topic-wise exams</h1>
      <p className="text-muted mt-3 max-w-2xl">
        Practise one subject at a time. Each test draws <strong className="text-ink">{settings.questions} random
        questions</strong> on the topic from published papers, with <strong className="text-ink">{settings.minutes} minutes</strong> on
        the clock. Start again for a new set.
      </p>

      {groups.filter(([, , list]) => list.length > 0).map(([title, note, list]) => (
        <section key={title} className="mt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink/80 pb-2">
            <h2 className="font-display text-xl font-bold">{title}</h2>
            <p className="text-sm text-muted">{note}</p>
          </div>
          <ul className="divide-y divide-line">
            {list.map((s) => {
              const n = counts.get(s.code) ?? 0;
              const body = (
                <>
                  <span className="min-w-0">
                    <span className="block font-medium group-hover:text-brand">{s.title}</span>
                    {s.description && <span className="block text-sm text-muted">{s.description}</span>}
                  </span>
                  <span className="font-mono text-sm text-muted text-right whitespace-nowrap">
                    {n > 0 ? `${n.toLocaleString('en-IN')} Qs` : 'Coming soon'}
                  </span>
                  <span className="hidden sm:block text-sm font-semibold text-brand whitespace-nowrap">
                    {n > 0 ? 'Start test →' : ''}
                  </span>
                </>
              );
              const cls = 'group grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_6rem_7rem] items-center gap-x-6 py-3.5';
              return (
                <li key={s.code}>
                  {n > 0
                    ? <Link href={`/topic-tests/${s.slug}`} className={cls}>{body}</Link>
                    : <div className={`${cls} opacity-60`}>{body}</div>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
