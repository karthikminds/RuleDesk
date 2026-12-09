import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { customTestsVisible, decodeCounts, MAX_TOTAL, MIN_TOTAL } from '@/lib/customTests';
import PracticeRunner from '@/app/paper/[slug]/practice/PracticeRunner';

export const metadata = { title: 'Custom test' };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CustomTestStartPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const self = `/custom-test/start?${new URLSearchParams(
    Object.entries(sp).flatMap(([k, v]) => (v == null ? [] : [[k, String(one(v))]])),
  ).toString()}`;
  if (!user) redirect(`/login?next=${encodeURIComponent(self)}`);
  if (!(await customTestsVisible(supabase))) notFound();

  const counts = decodeCounts(one(sp.c));
  const total = Object.values(counts).reduce((a, n) => a + n, 0);
  const minutes = Math.min(240, Math.max(5, Number(one(sp.t)) || total || 30));
  const title = (one(sp.n) ?? '').trim().slice(0, 80) || 'My custom test';

  if (total < MIN_TOTAL || total > MAX_TOTAL) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-2xl sm:text-3xl">This test can&apos;t start</h1>
        <p className="text-muted mt-2">
          A custom test needs between {MIN_TOTAL} and {MAX_TOTAL} questions. Go back and change the numbers.
        </p>
        <Link href="/custom-test" className="inline-block mt-4 text-brand font-semibold">← Build a test</Link>
      </div>
    );
  }

  return (
    <PracticeRunner
      paperTitle={title}
      custom={{ title, counts }}
      plannedCount={total}
      minutes={minutes}
      questions={[]}
      backHref="/custom-test"
      backLabel="Change the mix"
    />
  );
}
