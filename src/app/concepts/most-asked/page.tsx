import Link from 'next/link';
import { notFound } from 'next/navigation';
import MostAsked from '@/components/MostAsked';
import TopicTabs from '@/components/TopicTabs';
import { currentUser } from '@/lib/currentUser';
import { MOST_ASKED_PATH, startAsked } from '@/lib/mostAsked';
import { loadMostAsked } from '@/lib/mostAskedData';
import { createClient } from '@/lib/supabase/server';

export const metadata = {
  title: 'Most asked questions',
  description: 'The office rules that central government exams ask again and again, with the exam and year for each, repeated questions and a 50-question GFR test.',
  alternates: { canonical: MOST_ASKED_PATH },
};

/** The rules exams ask most, questions that came word for word again, and the same point in other words. */
export default async function MostAskedPage() {
  const [{ data, failed }, user] = await Promise.all([loadMostAsked(await createClient()), currentUser()]);
  if (!data && !failed) notFound();

  const years = data?.exams.map((e) => e[3]) ?? [];
  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-6xl px-4 pt-8 pb-5">
          <TopicTabs on="asked" />
          <h1 className="text-2xl sm:text-3xl">What exams ask again and again</h1>
          <p className="mt-1 max-w-3xl text-muted">
            {data ? `Office rules from ${data.exams.length} exams, ${Math.min(...years)} to ${Math.max(...years)}, with the exam and year for each.`
              : 'The list could not load just now. Please refresh the page.'}
          </p>
          {data && !data.live && (
            <p className="mt-3 rounded-lg border border-brand-line bg-surface px-4 py-3 text-sm">Preview: only admins can see this page.</p>
          )}
        </div>
      </div>
      {data && (
        <div className="mx-auto max-w-6xl px-4 pt-4 pb-10">
          {data.gfr_questions > 0 && (
            <section className="grid items-center gap-3.5 rounded-xl bg-[#1d4ed8] p-4 text-white shadow-[var(--soft-shadow)] sm:grid-cols-[minmax(0,1fr)_auto] sm:px-6 sm:py-5">
              <div>
                <h2 className="text-xl">GFR most asked test</h2>
                <p className="mt-0.5 text-[#dbeafe]">
                  {data.gfr_questions} questions, {data.gfr_questions} minutes, from the GFR rules that exams ask most.
                </p>
              </div>
              <Link href={startAsked('gfr')} className="btn min-h-11 bg-white !font-semibold text-[#1e3a8a] hover:bg-[#eff6ff]">
                {user ? 'Start the test' : 'Log in to start'}
              </Link>
            </section>
          )}
          <MostAsked data={data} />
        </div>
      )}
    </>
  );
}
