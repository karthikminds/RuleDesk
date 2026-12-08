import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import ImportPanel from './ImportPanel';
import PaperRow from './PaperRow';
import type { Paper } from '@/lib/types';
import { isOpenAccess } from '@/lib/trial';

function sevenDaysAgo() {
  return new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
}

type Signup = { id: string; email: string | null; full_name: string | null; created_at: string };
type AttemptRow = {
  id: string; user_id: string; started_at: string; submitted_at: string | null;
  score: number | null; total: number | null; papers: { code: string; title: string } | null;
};
type Feedback = { id: string; created_at: string; page: string | null; message: string; contact: string | null };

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

  const [{ data: papers }, { count: questionCount }, { count: ruleCount }, { count: topicCount },
    openAccess, { data: feedbackRows }, { data: signupRows, count: userCount },
    { data: attemptRows, count: attemptCount }, { count: submittedCount }, { count: newThisWeek }] =
    await Promise.all([
      supabase.from('papers')
        .select('id,code,title,question_count,status,access')
        .order('code').limit(300),
      supabase.from('questions').select('id', { count: 'exact', head: true }),
      supabase.from('rules').select('code', { count: 'exact', head: true }),
      supabase.from('topics').select('code', { count: 'exact', head: true }),
      isOpenAccess(supabase),
      supabase.from('feedback')
        .select('id,created_at,page,message,contact')
        .order('created_at', { ascending: false }).limit(100),
      supabase.from('profiles')
        .select('id,email,full_name,created_at', { count: 'exact' })
        .order('created_at', { ascending: false }).limit(20),
      supabase.from('attempts')
        .select('id,user_id,started_at,submitted_at,score,total,papers(code,title)', { count: 'exact' })
        .order('started_at', { ascending: false }).limit(30),
      supabase.from('attempts')
        .select('id', { count: 'exact', head: true })
        .not('submitted_at', 'is', null),
      supabase.from('profiles')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', sevenDaysAgo()),
    ]);
  const signups = (signupRows ?? []) as Signup[];
  const attempts = (attemptRows ?? []) as unknown as AttemptRow[];
  const emailOf = new Map(signups.map((u) => [u.id, u.email ?? u.full_name ?? '']));
  const ist = (t: string) => new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const feedback = (feedbackRows ?? []) as Feedback[];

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

      <section className="bg-surface border border-line rounded-2xl p-6">
        <h2 className="text-lg font-bold">Users</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-4 text-sm">
          {[
            ['Accounts', userCount ?? 0],
            ['New in the last 7 days', newThisWeek ?? 0],
            ['Tests started', attemptCount ?? 0],
            ['Tests submitted', submittedCount ?? 0],
          ].map(([label, value]) => (
            <div key={String(label)} className="border border-line rounded-xl p-3">
              <span className="block text-xl font-extrabold">{value}</span>
              <span className="text-muted">{label}</span>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="font-bold">Latest sign-ups</h3>
            {signups.length === 0 ? (
              <p className="text-muted text-sm mt-1">None yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line text-sm">
                {signups.map((u) => (
                  <li key={u.id} className="py-2 flex gap-3">
                    <span className="flex-1 truncate">{u.email ?? u.full_name}</span>
                    <span className="text-muted text-xs">{ist(u.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="font-bold">Latest test attempts</h3>
            {attempts.length === 0 ? (
              <p className="text-muted text-sm mt-1">None yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line text-sm">
                {attempts.map((a) => (
                  <li key={a.id} className="py-2">
                    <span className="block truncate">
                      {a.papers?.code} · {a.papers?.title}
                    </span>
                    <span className="text-muted text-xs">
                      {emailOf.get(a.user_id) || 'earlier user'} · {ist(a.started_at)} ·{' '}
                      {a.submitted_at ? `${a.score ?? 0} / ${a.total ?? 0}` : 'not submitted'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section className="bg-surface border border-line rounded-2xl p-6">
        <h2 className="text-lg font-bold">
          Trial run: {openAccess ? 'on, everything is free' : 'off, quota and Pass apply'}
        </h2>
        <p className="text-muted text-sm mt-1">
          Controlled by <code>app_settings.open_access</code> in Supabase. Set it to{' '}
          <code>false</code> to bring back the free quota and RuleDesk Pass.
        </p>

        <h3 className="font-bold mt-5">Feedback ({feedback.length})</h3>
        {feedback.length === 0 ? (
          <p className="text-muted text-sm mt-1">Nothing yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line text-sm">
            {feedback.map((f) => (
              <li key={f.id} className="py-3">
                <p className="text-xs text-muted">
                  {new Date(f.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  {f.page && <> · {f.page}</>}
                  {f.contact && <> · {f.contact}</>}
                </p>
                <p className="mt-1 whitespace-pre-line">{f.message}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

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
