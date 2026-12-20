import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import ImportPanel from './ImportPanel';
import PaperRow from './PaperRow';
import SubmissionRow, { type SubmissionView } from './SubmissionRow';
import ReportRow, { type ReportView } from './ReportRow';
import type { Paper } from '@/lib/types';
import { isOpenAccess } from '@/lib/trial';
import SiteAnalytics, { SiteAnalyticsLoading } from './SiteAnalytics';
import { toRange } from '@/lib/siteStats';

function sevenDaysAgo() {
  return new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
}

type Signup = { id: string; email: string | null; full_name: string | null; created_at: string };
type AttemptRow = {
  id: string; user_id: string; started_at: string; submitted_at: string | null;
  score: number | null; total: number | null; papers: { code: string; title: string } | null;
  topic_sets: { title: string } | null;
  custom_title: string | null;
};
type SubmissionRowData = {
  id: string; user_id: string; organisation: string; post: string; exam_year: number;
  note: string | null; file_path: string; file_name: string; file_size: number;
  status: 'pending' | 'approved' | 'rejected'; review_note: string | null; created_at: string;
  subscriptions: { expires_at: string | null } | null;
};
type PaymentRow = {
  id: string; user_id: string; plan_code: string; amount_paise: number;
  status: 'created' | 'paid' | 'failed'; razorpay_order_id: string;
  razorpay_payment_id: string | null; live_mode: boolean; error: string | null;
  created_at: string; paid_at: string | null;
};
type Feedback = { id: string; created_at: string; page: string | null; message: string; contact: string | null };

export const metadata = { title: 'Admin' };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = toRange((await searchParams).range);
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
    { data: attemptRows, count: attemptCount }, { count: submittedCount }, { count: newThisWeek },
    { data: pendingRows }, { data: reviewedRows }, { data: reportRows }, { count: threadCount },
    { count: replyCount }, discussLive] =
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
        .select('id,user_id,started_at,submitted_at,score,total,custom_title,papers(code,title),topic_sets(title)', { count: 'exact' })
        .order('started_at', { ascending: false }).limit(30),
      supabase.from('attempts')
        .select('id', { count: 'exact', head: true })
        .not('submitted_at', 'is', null),
      supabase.from('profiles')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', sevenDaysAgo()),
      supabase.from('paper_submissions')
        .select('id,user_id,organisation,post,exam_year,note,file_path,file_name,file_size,status,review_note,created_at,subscriptions(expires_at)')
        .eq('status', 'pending')
        .order('created_at', { ascending: true }).limit(100),
      supabase.from('paper_submissions')
        .select('id,user_id,organisation,post,exam_year,note,file_path,file_name,file_size,status,review_note,created_at,subscriptions(expires_at)')
        .neq('status', 'pending')
        .order('reviewed_at', { ascending: false }).limit(20),
      supabase.rpc('discussion_open_reports'),
      supabase.from('discussion_threads').select('id', { count: 'exact', head: true }).eq('status', 'visible'),
      supabase.from('discussion_replies').select('id', { count: 'exact', head: true }).eq('status', 'visible'),
      supabase.rpc('discussions_live').then((r) => Boolean(r.data)),
    ]);
  const reports = (reportRows ?? []) as ReportView[];
  const signups = (signupRows ?? []) as Signup[];
  const attempts = (attemptRows ?? []) as unknown as AttemptRow[];
  const emailOf = new Map(signups.map((u) => [u.id, u.email ?? u.full_name ?? '']));
  const ist = (t: string) => new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const feedback = (feedbackRows ?? []) as Feedback[];

  // Uploaded papers: signed links last an hour, and only admins can make them.
  const subRows = [...(pendingRows ?? []), ...(reviewedRows ?? [])] as unknown as SubmissionRowData[];
  const uploaderIds = [...new Set(subRows.map((r) => r.user_id))];
  const [{ data: uploaders }, { data: signed }] = await Promise.all([
    uploaderIds.length
      ? supabase.from('profiles').select('id,email').in('id', uploaderIds)
      : Promise.resolve({ data: [] as { id: string; email: string | null }[] }),
    subRows.length
      ? supabase.storage.from('paper-uploads').createSignedUrls(subRows.map((r) => r.file_path), 3600)
      : Promise.resolve({ data: [] as { path: string | null; signedUrl: string }[] }),
  ]);
  const uploaderEmail = new Map((uploaders ?? []).map((u) => [u.id, u.email ?? '']));
  const urlOf = new Map((signed ?? []).map((x) => [x.path, x.signedUrl]));
  const toView = (r: SubmissionRowData): SubmissionView => ({
    id: r.id, organisation: r.organisation, post: r.post, exam_year: r.exam_year, note: r.note,
    file_name: r.file_name, file_size: r.file_size, status: r.status, review_note: r.review_note,
    created_at: r.created_at, email: uploaderEmail.get(r.user_id) ?? '',
    url: urlOf.get(r.file_path) ?? null, access_until: r.subscriptions?.expires_at ?? null,
  });
  const pendingSubs = (pendingRows ?? []).length;
  const subViews = subRows.map(toView);

  // Razorpay payments (newest first) and who made them.
  const [{ data: paymentRows }, paymentsLive] = await Promise.all([
    supabase.from('payments')
      .select('id,user_id,plan_code,amount_paise,status,razorpay_order_id,razorpay_payment_id,live_mode,error,created_at,paid_at')
      .order('created_at', { ascending: false }).limit(30),
    supabase.rpc('payments_live').then((r) => Boolean(r.data)),
  ]);
  const payments = (paymentRows ?? []) as PaymentRow[];
  const payerIds = [...new Set(payments.map((p) => p.user_id))];
  const { data: payers } = payerIds.length
    ? await supabase.from('profiles').select('id,email').in('id', payerIds)
    : { data: [] as { id: string; email: string | null }[] };
  const payerEmail = new Map((payers ?? []).map((u) => [u.id, u.email ?? '']));
  const paidTotal = payments.filter((p) => p.status === 'paid' && p.live_mode)
    .reduce((sum, p) => sum + p.amount_paise, 0);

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
          <div key={String(label)} className="card p-5">
            <span className="block text-2xl font-extrabold">{value}</span>
            <span className="text-sm text-muted">{label}</span>
          </div>
        ))}
      </div>

      <section className="card p-6">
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
                      {a.papers ? `${a.papers.code} · ${a.papers.title}` : a.custom_title ? `Mock · ${a.custom_title}` : `Topic-wise · ${a.topic_sets?.title ?? ''}`}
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

      <Suspense key={range} fallback={<SiteAnalyticsLoading />}>
        <SiteAnalytics range={range} />
      </Suspense>

      <section className="card p-6">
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

      <section id="uploads" className="card p-6">
        <h2 className="text-lg font-bold">Uploaded papers ({pendingSubs} waiting)</h2>
        <p className="text-muted text-sm mt-1">
          Papers visitors sent from the Get free access page. Approving one adds 7 days of
          full access to that visitor&rsquo;s account. It does not add the paper to the
          library; load it through the importer as usual.
        </p>
        {subViews.length === 0 ? (
          <p className="text-muted text-sm mt-3">Nothing uploaded yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {subViews.map((v) => <SubmissionRow key={v.id} s={v} />)}
          </ul>
        )}
      </section>

      <section id="payments" className="card p-6">
        <h2 className="text-lg font-bold">
          Payments: {paymentsLive ? 'open to everyone' : 'preview, only admins can buy'}
        </h2>
        <p className="text-muted text-sm mt-1">
          Razorpay orders from the Plans page, newest 30. Controlled by{' '}
          <code>app_settings.payments_live</code>. A paid order starts the plan at once; test-mode
          orders are marked Test. Live money received in this list: ₹{(paidTotal / 100).toLocaleString('en-IN')}.
        </p>
        {payments.length === 0 ? (
          <p className="text-muted text-sm mt-3">No payments yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  <th className="py-2 pr-3">When</th><th className="py-2 pr-3">Who</th>
                  <th className="py-2 pr-3">Plan</th><th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th><th className="py-2">Razorpay IDs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {payments.map((p) => (
                  <tr key={p.id} className="align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{ist(p.created_at)}</td>
                    <td className="py-2 pr-3">{payerEmail.get(p.user_id) || p.user_id.slice(0, 8)}</td>
                    <td className="py-2 pr-3">{p.plan_code}</td>
                    <td className="py-2 pr-3">₹{(p.amount_paise / 100).toLocaleString('en-IN')}</td>
                    <td className="py-2 pr-3">
                      <span className={p.status === 'paid' ? 'text-ok' : p.status === 'failed' ? 'text-bad' : 'text-muted'}>
                        {p.status}
                      </span>
                      {!p.live_mode && <span className="ml-1 text-xs text-warn">Test</span>}
                      {p.error && <span className="block text-xs text-bad">{p.error}</span>}
                    </td>
                    <td className="py-2 text-xs text-muted break-all">
                      {p.razorpay_order_id}{p.razorpay_payment_id ? <><br />{p.razorpay_payment_id}</> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section id="discussions" className="card p-6">
        <h2 className="text-lg font-bold">
          Discussion Desk: {discussLive ? 'open to everyone' : 'preview, only admins see it'}
        </h2>
        <p className="text-muted text-sm mt-1">
          {threadCount ?? 0} discussions and {replyCount ?? 0} replies on the board. Controlled by{' '}
          <code>app_settings.discussions_live</code>. A post that three people report is hidden until
          you look at it. You can also hide or delete any post from its own page.
        </p>
        <h3 className="font-bold mt-5">Reported posts ({reports.length})</h3>
        {reports.length === 0 ? (
          <p className="text-muted text-sm mt-1">Nothing reported.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {reports.map((r) => <ReportRow key={`${r.kind}-${r.id}`} r={r} />)}
          </ul>
        )}
      </section>

      <ImportPanel />

      <section className="card p-6">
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
