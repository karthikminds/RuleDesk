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

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {!live && (
        <p className="mb-5 rounded-xl border border-line bg-brand-soft px-4 py-3 text-sm">
          Preview: only admins can see this page. It goes into the menu for everyone once
          <code className="mx-1">topic_tests_live</code> is set to true.
        </p>
      )}
      <h1 className="text-2xl font-bold">Topic-wise exams</h1>
      <p className="text-muted mt-1">
        Practise one subject at a time. Each test draws {settings.questions} random questions on the
        topic from published papers, with {settings.minutes} minutes on the clock. Start again for a
        new set.
      </p>

      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sets.map((s) => {
          const n = counts.get(s.code) ?? 0;
          return (
            <li key={s.code} className="bg-surface border border-line rounded-2xl p-5 flex flex-col">
              <h2 className="font-semibold">{s.title}</h2>
              {s.description && <p className="text-sm text-muted mt-1">{s.description}</p>}
              <p className="text-sm text-muted mt-1">
                {n > 0 ? `${n.toLocaleString('en-IN')} questions in the bank` : 'Questions coming soon'}
              </p>
              {n > 0 && (
                <Link
                  href={`/topic-tests/${s.slug}`}
                  className="mt-4 self-start rounded-xl bg-brand text-white font-semibold px-4 py-2 text-sm"
                >
                  Start a test
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
