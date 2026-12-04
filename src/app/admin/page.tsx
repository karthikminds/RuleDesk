import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import ImportPanel from './ImportPanel';
import PaperRow from './PaperRow';
import type { Paper } from '@/lib/types';

export const metadata = { title: 'Admin' };

export default async function AdminPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/admin');

  const { data: profile } = await supabase
    .from('profiles').select('is_admin').eq('id', user.id).maybeSingle();

  if (!profile?.is_admin) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-2xl font-bold">Admin access required</h1>
        <p className="text-muted mt-2">
          This account is not an admin. Run this once in the Supabase SQL editor,
          then reload:
        </p>
        <pre className="mt-4 bg-surface border border-line rounded-xl p-4 text-xs overflow-x-auto">
{`update public.profiles set is_admin = true
 where email = '${user.email}';`}
        </pre>
      </div>
    );
  }

  const [{ data: papers }, { count: questionCount }, { count: ruleCount }, { count: topicCount }] =
    await Promise.all([
      supabase.from('papers')
        .select('id,code,title,question_count,status,access')
        .order('code').limit(300),
      supabase.from('questions').select('id', { count: 'exact', head: true }),
      supabase.from('rules').select('code', { count: 'exact', head: true }),
      supabase.from('topics').select('code', { count: 'exact', head: true }),
    ]);

  const rows = (papers ?? []) as unknown as Paper[];
  const published = rows.filter((p) => p.status === 'published').length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <h1 className="text-2xl font-bold">Admin</h1>

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ['Papers', rows.length],
          ['Published', published],
          ['Questions', questionCount ?? 0],
          ['Topics / rules', `${topicCount ?? 0} / ${ruleCount ?? 0}`],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-surface border border-line rounded-2xl p-5">
            <span className="block text-2xl font-extrabold">{value}</span>
            <span className="text-sm text-muted">{label}</span>
          </div>
        ))}
      </div>

      <ImportPanel />

      <section className="bg-surface border border-line rounded-2xl p-6">
        <h2 className="text-lg font-bold">Papers</h2>
        <p className="text-muted text-sm mt-1">
          A paper is only visible to students once it is published.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted">
              <tr>
                <th className="pb-2 pr-3 font-semibold">Code</th>
                <th className="pb-2 pr-3 font-semibold">Title</th>
                <th className="pb-2 pr-3 font-semibold text-center">Qs</th>
                <th className="pb-2 pr-3 font-semibold">Access</th>
                <th className="pb-2 pr-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <PaperRow
                  key={p.id}
                  id={p.id}
                  code={p.code}
                  title={p.title}
                  questionCount={p.question_count}
                  status={p.status}
                  access={p.access}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// Reads the session cookie and live data, so it renders per request.
export const instant = false;
