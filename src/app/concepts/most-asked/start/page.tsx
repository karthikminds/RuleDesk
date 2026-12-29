import { notFound, redirect } from 'next/navigation';
import PracticeRunner from '@/app/paper/[slug]/practice/PracticeRunner';
import { MOST_ASKED_PATH, startAsked } from '@/lib/mostAsked';
import { createClient } from '@/lib/supabase/server';

export const metadata = { title: 'Most asked test', robots: { index: false } };

type Search = Record<string, string | string[] | undefined>;

/** Start card of the GFR test (?test=gfr) or of practice on one rule (?test=<its key>). */
export default async function MostAskedStartPage({ searchParams }: { searchParams: Promise<Search> }) {
  const raw = (await searchParams).test;
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key) redirect(MOST_ASKED_PATH);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(startAsked(key))}`);

  const { data, error } = await supabase.rpc('most_asked_test_info', { p_key: key });
  if (error) redirect(MOST_ASKED_PATH); // its page says that the list could not load
  const info = data as { title: string; questions: number } | null;
  if (!info || info.questions === 0) notFound();

  return (
    <PracticeRunner
      paperTitle={info.title}
      asked={key}
      plannedCount={info.questions}
      minutes={info.questions}
      questions={[]}
      backHref={MOST_ASKED_PATH}
      backLabel="Most asked"
    />
  );
}
