import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { topicSetCounts } from '@/lib/topicTests';
import { customTestsLive, customTestsVisible, EXAM_MODELS } from '@/lib/customTests';
import CustomTestBuilder, { type BuilderTopic } from './CustomTestBuilder';

export const metadata = { title: 'Custom test' };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CustomTestPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  if (!(await customTestsVisible(supabase))) notFound();

  const [{ data }, counts, live, { data: { user } }] = await Promise.all([
    supabase.from('topic_sets').select('code,title,sort_order').order('sort_order'),
    topicSetCounts(supabase),
    customTestsLive(supabase),
    supabase.auth.getUser(),
  ]);
  const topics: BuilderTopic[] = ((data ?? []) as { code: string; title: string }[])
    .map((s) => ({ code: s.code, title: s.title, available: counts.get(s.code) ?? 0 }));

  const firstModel = one(sp.model);
  const initial = EXAM_MODELS.some((m) => m.code === firstModel) ? firstModel! : EXAM_MODELS[0].code;

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-6xl px-4 pt-5 pb-6">
          {!live && (
            <p className="mb-4 rounded-lg border border-brand-line bg-surface px-4 py-3 text-sm">
              Preview: only admins can see this page. It goes into the menu for everyone once
              <code className="mx-1">custom_tests_live</code> is set to true.
            </p>
          )}
          <nav className="text-sm text-muted flex gap-2" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">Home</Link><span aria-hidden>›</span>
            <span className="text-brand">Custom test</span>
          </nav>
          <h1 className="mt-3 text-2xl sm:text-3xl">Build your own test</h1>
          <p className="text-muted mt-2 max-w-2xl">
            Pick the exam you are preparing for and RuleDesk fills in how many questions to draw from
            each topic. Change any number, add or drop topics, set the time, and start. Every test is a
            new random set from published papers.
          </p>
        </div>
      </div>

      <CustomTestBuilder topics={topics} models={EXAM_MODELS} initialModel={initial} signedIn={Boolean(user)} />
    </>
  );
}
