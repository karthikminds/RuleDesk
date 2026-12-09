import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';
import UploadForm from './UploadForm';

export const metadata = {
  title: 'Get free access: upload a question paper',
  description:
    'Upload a question paper from a central government recruitment and get a week of free access to every exam on RuleDesk once it is checked.',
};

type MySubmission = {
  id: string; organisation: string; post: string; exam_year: number;
  file_name: string; status: 'pending' | 'approved' | 'rejected';
  review_note: string | null; created_at: string;
  subscriptions: { expires_at: string | null } | null;
};

const ist = (t: string) =>
  new Date(t).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });

export default async function ContributePage() {
  const supabase = await createClient();
  const [{ data: { user } }, openAccess] = await Promise.all([
    supabase.auth.getUser(),
    isOpenAccess(supabase),
  ]);

  let mine: MySubmission[] = [];
  if (user) {
    const { data } = await supabase
      .from('paper_submissions')
      .select('id,organisation,post,exam_year,file_name,status,review_note,created_at,subscriptions(expires_at)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);
    mine = (data ?? []) as unknown as MySubmission[];
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-2xl sm:text-3xl">
        {openAccess ? 'Upload a question paper' : 'Get free access: upload a question paper'}
      </h1>
      {openAccess ? (
        <p className="text-muted mt-2">
          Have a question paper from a central government organisation&rsquo;s
          recruitment? Upload it here. Every paper you send helps other candidates prepare.
        </p>
      ) : (
        <p className="text-muted mt-2">
          Have a question paper from a central government organisation&rsquo;s
          recruitment? Upload it here. Once we check it, you get{' '}
          <strong className="text-ink">one week of free access to every exam</strong>{' '}
          on RuleDesk. Each approved paper adds another week.
        </p>
      )}

      <ul className="mt-4 text-sm text-muted list-disc pl-5 space-y-1">
        <li>PDF, JPG, PNG or WebP, up to 15 MB per file.</li>
        <li>The whole paper, clearly readable. Upload a separate file for each paper.</li>
        {!openAccess && <li>Your week starts on the day your paper is approved.</li>}
      </ul>

      {openAccess && (
        <p className="mt-4 rounded-lg border border-brand-line bg-brand-soft px-4 py-3 text-sm">
          RuleDesk is free for everyone during the trial run. When paid access
          starts, each approved paper will earn you a week of full access.
        </p>
      )}

      {user ? (
        <UploadForm userId={user.id} />
      ) : (
        <div className="mt-6 card p-6">
          <h2 className="text-lg font-bold">Sign in to upload</h2>
          <p className="text-muted mt-1 text-sm">
            {openAccess
              ? 'We need an account to know who sent the paper. It takes a minute.'
              : 'We need an account to add your free week to. It takes a minute.'}
          </p>
          <div className="mt-4 flex gap-2">
            <Link href="/login?next=/contribute" className="btn btn-primary">
              Log in
            </Link>
            <Link href="/signup?next=/contribute" className="btn btn-outline">
              Sign up free
            </Link>
          </div>
        </div>
      )}

      {user && mine.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-bold">Your uploads</h2>
          <ul className="mt-2 divide-y divide-line card">
            {mine.map((s) => (
              <li key={s.id} className="p-4 text-sm">
                <div className="flex gap-3 items-start">
                  <span className="flex-1">
                    <span className="block font-semibold">
                      {s.organisation} · {s.post} · {s.exam_year}
                    </span>
                    <span className="text-muted text-xs">{s.file_name} · sent {ist(s.created_at)}</span>
                  </span>
                  <span
                    className={
                      'text-xs font-semibold rounded-full px-2 py-0.5 ' +
                      (s.status === 'approved' ? 'bg-ok/10 text-ok'
                        : s.status === 'rejected' ? 'bg-bad/10 text-bad' : 'bg-warn/10 text-warn')
                    }
                  >
                    {s.status === 'approved' ? 'Approved' : s.status === 'rejected' ? 'Not accepted' : 'Waiting for review'}
                  </span>
                </div>
                {s.status === 'approved' && s.subscriptions?.expires_at && (
                  <p className="mt-1 text-ok text-xs">Free access until {ist(s.subscriptions.expires_at)}</p>
                )}
                {s.review_note && <p className="mt-1 text-xs text-muted">Note: {s.review_note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
