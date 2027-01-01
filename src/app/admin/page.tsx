import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import ImportPanel from './ImportPanel';
import PaperRow from './PaperRow';
import SubmissionRow, { type SubmissionView } from './SubmissionRow';
import ReportRow, { type ReportView } from './ReportRow';
import type { Paper } from '@/lib/types';
import { currentUser } from '@/lib/currentUser';
import { navFlags } from '@/lib/navFlags';
import { allRows } from '@/lib/allRows';
import { TrafficSummary, TrafficDetails, StudentActivity, LoadingBlock } from './SiteAnalytics';
import { toRange, RANGES, type RangeKey } from '@/lib/siteStats';
import { Group, Block, Tiles, Tile, Line, Pill, More } from './Bento';
import Link from 'next/link';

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

type StatusFilter = 'all' | 'published' | 'draft' | 'hidden';
const STATUS_LABEL: Record<StatusFilter, string> = { all: 'All', published: 'Published', draft: 'Draft', hidden: 'Hidden' };

type Params = { range?: string; ps?: string; pq?: string; pn?: string };

/** Admin link that keeps the other settings (range, paper filter) as they are. */
function adminHref(p: { range: RangeKey; ps: StatusFilter; pq: string; pn?: number }, hash = '') {
  const q = new URLSearchParams();
  if (p.range !== '7') q.set('range', p.range);
  if (p.ps !== 'all') q.set('ps', p.ps);
  if (p.pq) q.set('pq', p.pq);
  if (p.pn && p.pn > 50) q.set('pn', String(p.pn));
  const qs = q.toString();
  return `/admin${qs ? `?${qs}` : ''}${hash}`;
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const range = toRange(sp.range);
  const ps: StatusFilter = sp.ps && sp.ps in STATUS_LABEL ? (sp.ps as StatusFilter) : 'all';
  // Letters, digits, spaces and - . / only, so the words can't change the filter itself.
  const pq = (sp.pq ?? '').replace(/[^\p{L}\p{N} \-./]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  const pn = Math.min(1000, Math.max(50, Number(sp.pn) || 50));
  const nav = { range, ps, pq };

  // Who is asking: the signed token is checked here (no trip to the auth
  // server), and the admin mark comes with the site switches in one call that
  // the header shares. The database still checks admin rights on every read.
  const [user, flags] = await Promise.all([currentUser(), navFlags()]);
  if (!user) redirect('/login?next=/admin');
  const supabase = await createClient();

  if (!flags.isAdmin) {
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

  let paperQuery = supabase.from('papers')
    .select('id,code,title,question_count,status,access', { count: 'exact' })
    .order('code').limit(pn);
  if (ps !== 'all') paperQuery = paperQuery.eq('status', ps);
  if (pq) paperQuery = paperQuery.or(`code.ilike.%${pq}%,title.ilike.%${pq}%`);
  const paperCount = (status?: StatusFilter) => {
    const q = supabase.from('papers').select('id', { count: 'exact', head: true });
    return status ? q.eq('status', status) : q;
  };

  // Payments don't depend on anything below, so they start with the rest.
  const paymentsP = Promise.all([
    supabase.from('payments')
      .select('id,user_id,plan_code,amount_paise,status,razorpay_order_id,razorpay_payment_id,live_mode,error,created_at,paid_at')
      .order('created_at', { ascending: false }).limit(30),
    supabase.rpc('payments_live').then((r) => Boolean(r.data)),
  ]);
  const [{ data: papers, count: shownTotal }, { count: paperTotal }, { count: publishedCount },
    { count: draftCount }, { count: hiddenCount }, questionCount, { count: ruleCount },
    { count: topicCount }, openAccess, { data: feedbackRows }, { count: feedbackWeek },
    { data: signupRows, count: userCount }, { data: attemptRows, count: attemptCount },
    { count: submittedCount }, { count: newThisWeek }, { data: pendingRows }, { data: reviewedRows },
    { data: reportRows }, { count: threadCount }, { count: replyCount }, discussLive] =
    await Promise.all([
      paperQuery,
      paperCount(),
      paperCount('published'),
      paperCount('draft'),
      paperCount('hidden'),
      // Added up from the papers: counting 96,000 questions one by one ran past the time limit and showed 0.
      allRows<{ question_count: number | null }>((from, to) =>
        supabase.from('papers').select('question_count').order('id').range(from, to))
        .then((r) => r.data?.reduce((sum, p) => sum + (p.question_count ?? 0), 0) ?? null),
      supabase.from('rules').select('code', { count: 'exact', head: true }),
      supabase.from('topics').select('code', { count: 'exact', head: true }),
      Promise.resolve(flags.openAccess),
      supabase.from('feedback')
        .select('id,created_at,page,message,contact')
        .order('created_at', { ascending: false }).limit(100),
      supabase.from('feedback')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', sevenDaysAgo()),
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
  const ist = (t: string) => new Date(t).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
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
  const [{ data: paymentRows }, paymentsLive] = await paymentsP;
  const payments = (paymentRows ?? []) as PaymentRow[];
  const payerIds = [...new Set(payments.map((p) => p.user_id))];
  const { data: payers } = payerIds.length
    ? await supabase.from('profiles').select('id,email').in('id', payerIds)
    : { data: [] as { id: string; email: string | null }[] };
  const payerEmail = new Map((payers ?? []).map((u) => [u.id, u.email ?? '']));
  const paidTotal = payments.filter((p) => p.status === 'paid' && p.live_mode)
    .reduce((sum, p) => sum + p.amount_paise, 0);
  const paidCount = payments.filter((p) => p.status === 'paid').length;

  const rows = (papers ?? []) as unknown as Paper[];
  const n = (x: number | null | undefined) => (x ?? 0).toLocaleString('en-IN');
  const counts: Record<StatusFilter, number> = {
    all: paperTotal ?? 0, published: publishedCount ?? 0, draft: draftCount ?? 0, hidden: hiddenCount ?? 0,
  };
  const needs = [pendingSubs, reports.length, counts.draft, feedbackWeek ?? 0].filter((x) => x > 0).length;
  const attemptName = (a: AttemptRow) =>
    a.papers ? `${a.papers.code} · ${a.papers.title}` : a.custom_title ? `Mock · ${a.custom_title}` : `Topic-wise · ${a.topic_sets?.title ?? ''}`;

  const signupItem = (u: Signup) => (
    <Line key={u.id} label={<span className="block truncate">{u.email ?? u.full_name}</span>}>
      <span className="text-xs text-muted whitespace-nowrap">{ist(u.created_at)}</span>
    </Line>
  );
  const attemptItem = (a: AttemptRow) => (
    <li key={a.id} className="py-1.5 border-b border-line last:border-b-0 text-sm">
      <span className="block truncate">{attemptName(a)}</span>
      <span className="text-muted text-xs">
        {emailOf.get(a.user_id) || 'earlier user'} · {ist(a.started_at)} ·{' '}
        {a.submitted_at ? `${a.score ?? 0} / ${a.total ?? 0}` : 'not submitted'}
      </span>
    </li>
  );
  const feedbackItem = (f: Feedback) => (
    <li key={f.id} className="py-2.5 border-b border-line last:border-b-0 text-sm">
      <p className="text-xs text-muted">
        {ist(f.created_at)}
        {f.page && <> · {f.page}</>}
        {f.contact && <> · {f.contact}</>}
      </p>
      <p className="mt-1 whitespace-pre-line">{f.message}</p>
    </li>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      <header className="bg-surface border border-line border-b-[3px] border-b-brand rounded-xl px-4 py-3 space-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex-1 min-w-48">
            <h1 className="text-xl font-bold text-brand-dark leading-tight">RuleDesk Admin</h1>
            <p className="text-xs text-muted">Only admin accounts can open this page.</p>
          </div>
          <nav className="flex flex-wrap gap-1.5 text-sm" aria-label="Date range for traffic and tests">
            {(Object.keys(RANGES) as RangeKey[]).map((k) => (
              <Link key={k} href={adminHref({ ...nav, range: k })} scroll={false}
                aria-current={k === range ? 'true' : undefined}
                className={`px-3 py-1 rounded-full border ${k === range ? 'bg-brand text-white border-brand' : 'border-line hover:bg-muted-soft'}`}>
                {RANGES[k]}
              </Link>
            ))}
          </nav>
        </div>
        <nav aria-label="Jump to a section" className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
          <span className="text-muted font-normal">Jump to</span>
          <a href="#g-overview" className="text-brand hover:underline">Overview</a>
          <a href="#g-traffic" className="text-brand hover:underline">Traffic and search</a>
          <a href="#g-students" className="text-brand hover:underline">Students</a>
          <a href="#g-content" className="text-brand hover:underline">Papers and uploads</a>
          <a href="#g-community" className="text-brand hover:underline">Discussion and payments</a>
        </nav>
      </header>

      <Group id="g-overview" title="Overview">
        <Block tone="bad" title="Needs you now" note={needs ? `${needs} ${needs === 1 ? 'item' : 'items'}` : 'all clear'}>
          <Line label="Uploaded papers waiting">
            <b className={pendingSubs ? 'text-bad' : ''}>{pendingSubs}</b>{pendingSubs > 0 && <a href="#uploads" className="ml-2 text-xs text-brand">Open</a>}
          </Line>
          <Line label="Reported discussion posts">
            <b className={reports.length ? 'text-bad' : ''}>{reports.length}</b>{reports.length > 0 && <a href="#discussions" className="ml-2 text-xs text-brand">Open</a>}
          </Line>
          <Line label="Draft papers to check and publish">
            <b className={counts.draft ? 'text-bad' : ''}>{n(counts.draft)}</b>
            {counts.draft > 0 && <Link href={adminHref({ ...nav, ps: 'draft', pq: '' }, '#papers')} className="ml-2 text-xs text-brand">Open</Link>}
          </Line>
          <Line label="Feedback in the last 7 days">
            <b className={feedbackWeek ? 'text-bad' : ''}>{feedbackWeek ?? 0}</b>{(feedbackWeek ?? 0) > 0 && <a href="#feedback" className="ml-2 text-xs text-brand">Open</a>}
          </Line>
        </Block>

        <Block title="Library">
          <Tiles cols={3}>
            <Tile label="Papers" value={n(counts.all)} />
            <Tile label="Published" value={n(counts.published)} />
            <Tile label="Drafts" value={n(counts.draft)} />
            <Tile label="Questions" value={questionCount === null ? '–' : n(questionCount)} />
            <Tile label="Topics" value={n(topicCount)} />
            <Tile label="Rules" value={n(ruleCount)} />
          </Tiles>
        </Block>

        <Block title="Students" note="all time">
          <Tiles cols={2}>
            <Tile label="Accounts" value={n(userCount)} />
            <Tile label="New in the last 7 days" value={n(newThisWeek)} />
            <Tile label="Tests started" value={n(attemptCount)} />
            <Tile label="Tests submitted" value={n(submittedCount)} />
          </Tiles>
        </Block>

        <Suspense key={`ts-${range}`} fallback={<LoadingBlock title="Traffic" span={8} />}>
          <TrafficSummary range={range} />
        </Suspense>

        <Block tone="dark" title="Site switches" note="app_settings in Supabase">
          <Line label="Trial run, everything free">
            {openAccess ? <Pill tone="ok">On</Pill> : <Pill tone="warn">Off, quota and Pass apply</Pill>}
          </Line>
          <Line label="Discussion Desk">
            {discussLive ? <Pill tone="ok">Open to everyone</Pill> : <Pill tone="warn">Admins only</Pill>}
          </Line>
          <Line label="Payments">
            {paymentsLive ? <Pill tone="ok">Open to everyone</Pill> : <Pill tone="warn">Admins only</Pill>}
          </Line>
          <p className="text-xs text-muted">
            Set by <code>open_access</code>, <code>discussions_live</code> and <code>payments_live</code>.
            Turning the trial off brings back the free quota and RuleDesk Pass.
          </p>
        </Block>
      </Group>

      <Group id="g-traffic" title="Traffic and search">
        <Suspense key={`td-${range}`} fallback={<LoadingBlock title="Traffic and search" span={12} />}>
          <TrafficDetails range={range} />
        </Suspense>
      </Group>

      <Group id="g-students" title="Students">
        <Block title="Latest sign-ups" note={`${n(userCount)} accounts`}>
          {signups.length === 0 ? <p className="text-muted text-sm">None yet.</p> : (
            <>
              <div>{signups.slice(0, 6).map(signupItem)}</div>
              {signups.length > 6 && <More label={`Show ${signups.length - 6} more`}><div>{signups.slice(6).map(signupItem)}</div></More>}
            </>
          )}
        </Block>

        <Block title="Latest test attempts">
          {attempts.length === 0 ? <p className="text-muted text-sm">None yet.</p> : (
            <>
              <ul>{attempts.slice(0, 5).map(attemptItem)}</ul>
              {attempts.length > 5 && <More label={`Show ${attempts.length - 5} more`}><ul>{attempts.slice(5).map(attemptItem)}</ul></More>}
            </>
          )}
        </Block>

        <Suspense key={`sa-${range}`} fallback={<LoadingBlock title="What signed-in students did" />}>
          <StudentActivity range={range} />
        </Suspense>

        <Block span={12} id="feedback" title="Feedback" note={`${feedback.length} ${feedback.length === 1 ? 'message' : 'messages'}`}>
          {feedback.length === 0 ? (
            <p className="text-muted text-sm">No feedback yet. Visitors send it from the Feedback link in the footer.</p>
          ) : (
            <>
              <ul>{feedback.slice(0, 5).map(feedbackItem)}</ul>
              {feedback.length > 5 && <More label={`Show ${feedback.length - 5} more`}><ul>{feedback.slice(5).map(feedbackItem)}</ul></More>}
            </>
          )}
        </Block>
      </Group>

      <Group id="g-content" title="Papers and uploads">
        <Block span={5} id="uploads" title="Uploaded papers" note={`${pendingSubs} waiting`}>
          <p className="text-muted text-xs">
            Papers visitors sent from the Get free access page. Approving one adds 7 days of full access to that
            visitor&rsquo;s account. It does not add the paper to the library; load it through the importer as usual.
          </p>
          {subViews.length === 0 ? (
            <p className="text-sm">Nothing uploaded yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {subViews.map((v) => <SubmissionRow key={v.id} s={v} />)}
            </ul>
          )}
        </Block>

        <Block span={7} title="Import content">
          <ImportPanel />
        </Block>

        <Block span={12} id="papers" title="Papers" note={`${n(counts.all)} in all`}>
          <div className="flex flex-wrap items-center gap-2">
            <form action="/admin" method="get" className="flex flex-1 min-w-60 gap-2" role="search">
              {range !== '7' && <input type="hidden" name="range" value={range} />}
              {ps !== 'all' && <input type="hidden" name="ps" value={ps} />}
              <label htmlFor="pq" className="sr-only">Find a paper</label>
              <input id="pq" name="pq" type="search" defaultValue={pq} placeholder="Find by code, organisation or post"
                className="flex-1 min-w-0 rounded-lg border border-line-strong bg-input px-3 py-2 text-base" />
              <button type="submit" className="btn btn-primary">Find</button>
            </form>
            <nav aria-label="Filter papers by status" className="flex flex-wrap gap-1.5">
              {(Object.keys(STATUS_LABEL) as StatusFilter[]).map((k) => (
                <Link key={k} href={adminHref({ ...nav, ps: k }, '#papers')} scroll={false}
                  aria-current={k === ps ? 'true' : undefined}
                  className={`rounded-full px-3 py-1 text-sm font-semibold ${k === ps ? 'bg-brand text-white' : 'bg-muted-soft text-ink-2 hover:bg-line'}`}>
                  {STATUS_LABEL[k]} {n(counts[k])}
                </Link>
              ))}
            </nav>
          </div>
          <p className="text-xs text-muted">A paper is only visible to students once it is published.</p>
          {rows.length === 0 ? (
            <p className="text-sm text-muted">No papers match{pq ? ` "${pq}"` : ''}.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-left text-muted bg-muted-soft">
                  <tr>
                    <th scope="col" className="py-2 px-2 font-semibold">Code</th>
                    <th scope="col" className="py-2 px-2 font-semibold">Title</th>
                    <th scope="col" className="py-2 px-2 font-semibold text-center">Qs</th>
                    <th scope="col" className="py-2 px-2 font-semibold">Access</th>
                    <th scope="col" className="py-2 px-2 font-semibold">Status</th>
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
          )}
          <p className="text-sm text-muted">
            Showing {n(rows.length)} of {n(shownTotal)}{ps !== 'all' ? ` ${STATUS_LABEL[ps].toLowerCase()}` : ''} papers{pq ? ` matching "${pq}"` : ''}.
            {(shownTotal ?? 0) > rows.length && (
              <> <Link href={adminHref({ ...nav, pn: pn + 50 }, '#papers')} scroll={false} className="text-brand font-semibold">Show 50 more</Link></>
            )}
            {pq && <> <Link href={adminHref({ ...nav, pq: '' }, '#papers')} scroll={false} className="text-brand font-semibold">Clear search</Link></>}
          </p>
        </Block>
      </Group>

      <Group id="g-community" title="Discussion and payments">
        <Block span={6} id="discussions" title="Discussion Desk" note={discussLive ? 'open to everyone' : 'preview, only admins see it'}>
          <Tiles cols={3}>
            <Tile label="Discussions" value={n(threadCount)} />
            <Tile label="Replies" value={n(replyCount)} />
            <Tile label="Reported" value={n(reports.length)} tone={reports.length ? 'bad' : undefined} />
          </Tiles>
          <p className="text-xs text-muted">
            A post that three people report is hidden until you look at it. You can also hide or delete any post
            from its own page. Controlled by <code>app_settings.discussions_live</code>.
          </p>
          {reports.length === 0 ? (
            <p className="text-sm">Nothing reported.</p>
          ) : (
            <ul className="divide-y divide-line">
              {reports.map((r) => <ReportRow key={`${r.kind}-${r.id}`} r={r} />)}
            </ul>
          )}
        </Block>

        <Block span={6} id="payments" title="Payments" note={paymentsLive ? 'open to everyone' : 'preview, only admins can buy'}>
          <Tiles cols={3}>
            <Tile label="Orders" value={n(payments.length)} />
            <Tile label="Paid" value={n(paidCount)} />
            <Tile label="Live money received" value={`₹${(paidTotal / 100).toLocaleString('en-IN')}`} />
          </Tiles>
          <p className="text-xs text-muted">
            Razorpay orders from the Plans page, newest 30. A paid order starts the plan at once; test-mode orders are
            marked Test. Controlled by <code>app_settings.payments_live</code>.
          </p>
          {payments.length === 0 ? (
            <p className="text-sm">No payments yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="text-left text-muted">
                  <tr>
                    <th scope="col" className="py-2 pr-3">When</th><th scope="col" className="py-2 pr-3">Who</th>
                    <th scope="col" className="py-2 pr-3">Plan</th><th scope="col" className="py-2 pr-3">Amount</th>
                    <th scope="col" className="py-2 pr-3">Status</th><th scope="col" className="py-2">Razorpay IDs</th>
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
        </Block>
      </Group>
    </div>
  );
}
