import Link from 'next/link';
import Icon from '@/components/Icon';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  topicSetCounts, topicSettings, topicTestsLive, topicTestsVisible, type TopicSet,
} from '@/lib/topicTests';

export const metadata = { title: 'Topic-wise exams', alternates: { canonical: '/topic-tests' } };

export default async function TopicTestsPage() {
  const supabase = await createClient();
  if (!(await topicTestsVisible(supabase))) notFound();

  const [{ data }, counts, live, settings, { data: { user } }] = await Promise.all([
    supabase.from('topic_sets').select('code,slug,title,description,sort_order').order('sort_order'),
    topicSetCounts(supabase),
    topicTestsLive(supabase),
    topicSettings(supabase),
    supabase.auth.getUser(),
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
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-6xl px-4 pt-5 pb-6">
          {!live && (
            <p className="mb-4 rounded-lg border border-brand-line bg-surface px-4 py-3 text-sm">
              Preview: only admins can see this page. It goes into the menu for everyone once
              <code className="mx-1">topic_tests_live</code> is set to true.
            </p>
          )}
          <nav className="text-sm text-muted flex gap-2" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">Home</Link><span aria-hidden>›</span>
            <span className="text-brand">Topic-wise tests</span>
          </nav>
          <h1 className="mt-3 text-2xl sm:text-3xl">Topic-wise tests</h1>
          <p className="text-muted mt-2 max-w-2xl">
            Practise one subject at a time. Each test draws <strong className="text-ink">{settings.questions} random
            questions</strong> on the topic from published papers. Choose <strong className="text-ink">Practice mode</strong> to
            see each answer and its explanation as you go, or <strong className="text-ink">Exam mode</strong> for{' '}
            {settings.minutes} minutes on the clock. Start again for a new set.
          </p>
          <nav className="mt-4 flex flex-wrap gap-2" aria-label="Groups">
            {groups.filter(([, , list]) => list.length > 0).map(([title]) => (
              <a key={title} href={`#${title.split(' ')[0].toLowerCase()}`} className="chip">{title}</a>
            ))}
          </nav>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4">
        {groups.filter(([, , list]) => list.length > 0).map(([title, note, list]) => (
          <section key={title} id={title.split(' ')[0].toLowerCase()} className="pt-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <h2 className="text-xl">{title}</h2>
              <p className="text-sm text-muted">{note}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((s) => {
                const n = counts.get(s.code) ?? 0;
                return (
                  <div key={s.code} className={`card p-4 sm:p-5 flex flex-col gap-3 ${n > 0 ? '' : 'opacity-60'}`}>
                    <span>{n > 0 ? <span className="tag tag-ok">Free</span> : <span className="tag tag-muted">Coming soon</span>}</span>
                    <h3 className="text-base leading-snug">{s.title}</h3>
                    {s.description && <p className="text-sm text-muted -mt-1">{s.description}</p>}
                    <p className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-muted">
                      <span className="inline-flex items-center gap-1.5"><Icon name="questions" size={14} />{settings.questions} Questions</span>
                      <span className="inline-flex items-center gap-1.5"><Icon name="clock" size={14} />{settings.minutes} Mins</span>
                      {n > 0 && <span className="inline-flex items-center gap-1.5"><Icon name="layers" size={14} />{n.toLocaleString('en-IN')} in the bank</span>}
                    </p>
                    <div className="mt-auto pt-3 border-t border-line flex items-center justify-between">
                      <span className="code">{s.code}</span>
                      {n > 0 && <Link href={`/topic-tests/${s.slug}`} className="btn btn-primary btn-sm">{user ? 'Start now' : 'Log in to start'}</Link>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
