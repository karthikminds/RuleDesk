import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import PracticeRunner, { type RevisionSpec } from '@/app/paper/[slug]/practice/PracticeRunner';

export const metadata = { title: 'Revision test' };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const TITLES: Record<RevisionSpec['mode'], string> = {
  mistakes: 'Revision: my mistakes',
  weak: 'Revision: weak topics',
  mixed: 'Revision: mixed',
  saved: 'Revision: saved questions',
};

export default async function RevisionTestPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const self = `/revision/test?${new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (v == null ? [] : [[k, String(one(v))]]))).toString()}`;
  if (!user) redirect(`/login?next=${encodeURIComponent(self)}`);

  const raw = one(sp.mode) ?? 'mistakes';
  const mode = (raw in TITLES ? raw : 'mistakes') as RevisionSpec['mode'];
  const count = Math.min(50, Math.max(5, Number(one(sp.count)) || 20));
  const topic = one(sp.topic)?.slice(0, 40) || null;

  let title = TITLES[mode];
  if (topic) {
    const { data: t } = await supabase.from('topics').select('name').eq('code', topic).maybeSingle();
    if (t?.name) title = `${title} · ${t.name}`;
  }

  return (
    <PracticeRunner
      paperTitle={title}
      revision={{ mode, count, topic }}
      plannedCount={count}
      minutes={count}
      questions={[]}
      backHref="/dashboard#revision"
      backLabel="Back to revision"
    />
  );
}
