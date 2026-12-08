import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PAPER_TYPE_LABEL, FOCUS_LABEL, type Paper } from '@/lib/types';
import OpenGate from './OpenGate';
import { isOpenAccess } from '@/lib/trial';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from('papers').select('title').eq('slug', slug).maybeSingle();
  return { title: data?.title ?? 'Paper' };
}

export default async function PaperPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: paperRow } = await supabase
    .from('papers')
    .select('*,organisations(slug,name,ministry,category)')
    .eq('slug', slug)
    .maybeSingle();

  if (!paperRow) notFound();
  const paper = paperRow as unknown as Paper;

  const [{ data: opened }, { data: premium }, { data: quota }, { count: usedCount }, openAccess] =
    await Promise.all([
      supabase.from('paper_views').select('paper_id').eq('paper_id', paper.id).maybeSingle(),
      supabase.rpc('is_premium'),
      supabase.from('app_settings').select('value').eq('key', 'free_paper_quota').maybeSingle(),
      supabase.from('paper_views').select('paper_id', { count: 'exact', head: true }),
      isOpenAccess(supabase),
    ]);

  const isPremium = Boolean(premium);
  const hasOpened = Boolean(opened);
  // During the trial run every published paper is open to every visitor.
  const canRead = openAccess || isPremium || hasOpened || paper.access === 'free_sample';
  const quotaTotal = Number(quota?.value ?? 3);
  const quotaLeft = Math.max(0, quotaTotal - (usedCount ?? 0));

  // Only the number is needed here. Never select('*') on questions: `correct`,
  // `rule_code` and `similar_example` are not granted to signed-in users, and
  // asking for them makes Postgres refuse the whole query.
  let questionCount = 0;
  if (canRead && paper.paper_type === 'objective') {
    const { count } = await supabase
      .from('questions')
      .select('id', { count: 'exact', head: true })
      .eq('paper_id', paper.id);
    questionCount = count ?? 0;
  }

  // A descriptive paper answers in prose, so it has no practice test. Count its
  // written answers instead. The same rule applies here: the answer columns are
  // not granted to this role, so only the free-to-read columns may be selected.
  let answerCount = 0;
  if (paper.paper_type === 'descriptive') {
    const { count } = await supabase
      .from('descriptive_questions')
      .select('id', { count: 'exact', head: true })
      .eq('paper_id', paper.id);
    answerCount = count ?? 0;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <Link href="/papers" className="text-sm text-brand font-semibold">← Back to papers</Link>

      <h1 className="mt-3 text-2xl font-bold">{paper.title}</h1>
      <p className="text-muted mt-1">
        {paper.organisations?.name} · {paper.post} · {paper.exam_date_text ?? paper.exam_year}
      </p>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <span className="rounded-full border border-line bg-surface px-3 py-1">
          {PAPER_TYPE_LABEL[paper.paper_type]}
        </span>
        <span className="rounded-full border border-line bg-surface px-3 py-1">
          {FOCUS_LABEL[paper.focus]}
        </span>
        {paper.organisations?.ministry && (
          <span className="rounded-full border border-line bg-surface px-3 py-1">
            {paper.organisations.ministry}
          </span>
        )}
        <span className="rounded-full border border-line bg-surface px-3 py-1">
          Paper code {paper.code}
        </span>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_300px] items-start">
        <div className="space-y-5">
          {!user && !openAccess && (
            <div className="bg-surface border border-line rounded-2xl p-6">
              <h2 className="text-lg font-bold">Log in to open this paper</h2>
              <p className="text-muted mt-1">
                A free account opens {quotaTotal} objective papers with full practice tests.
              </p>
              <div className="mt-4 flex gap-2">
                <Link href={`/signup?next=/paper/${slug}`} className="rounded-xl bg-brand text-white font-semibold px-5 py-2.5">
                  Sign up free
                </Link>
                <Link href={`/login?next=/paper/${slug}`} className="rounded-xl border border-line px-5 py-2.5">
                  Log in
                </Link>
              </div>
            </div>
          )}

          {user && !canRead && paper.access === 'premium' && (
            <div className="bg-surface border border-line rounded-2xl p-6">
              <h2 className="text-lg font-bold">This paper is part of RuleDesk Pass</h2>
              <p className="text-muted mt-1">
                {PAPER_TYPE_LABEL[paper.paper_type]} papers are included with the Pass.
              </p>
              <Link href="/pass" className="inline-block mt-4 rounded-xl bg-brand text-white font-semibold px-5 py-2.5">
                See plans
              </Link>
            </div>
          )}

          {user && !canRead && paper.access !== 'premium' && (
            <OpenGate
              paperId={paper.id}
              slug={slug}
              quotaLeft={quotaLeft}
              countsAgainstQuota={paper.access === 'free_quota'}
            />
          )}

          {canRead && (
            <div className="bg-surface border border-line rounded-2xl p-6">
              <h2 className="text-lg font-bold">Question paper</h2>
              {paper.pdf_key ? (
                <p className="text-muted mt-1">The PDF viewer loads below.</p>
              ) : (
                <p className="text-muted mt-1">
                  The PDF is not yet served from RuleDesk storage.
                  {paper.drive_url && (
                    <>
                      {' '}The archived copy is{' '}
                      <a href={paper.drive_url} target="_blank" rel="noreferrer"
                         className="text-brand font-semibold underline">
                        in Drive
                      </a>.
                    </>
                  )}
                </p>
              )}

              {paper.has_answer_key && (
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-ok/10 text-ok text-sm font-semibold px-2.5 py-1">
                  Verified solutions with rule positions
                </p>
              )}

              {paper.paper_type === 'descriptive' && (
                <div className="mt-5 border-t border-line pt-5">
                  <h3 className="font-bold">Model answers</h3>
                  {answerCount > 0 ? (
                    <>
                      <p className="text-muted text-sm mt-1">
                        {answerCount} question{answerCount === 1 ? '' : 's'} with a
                        written model answer, the mark allocation and the rule
                        position behind each one.
                      </p>
                      {user ? (
                        <Link
                          href={`/paper/${slug}/answers`}
                          className="inline-block mt-3 rounded-xl bg-brand text-white font-semibold px-5 py-2.5"
                        >
                          Read the model answers
                        </Link>
                      ) : (
                        <>
                          <p className="text-sm mt-2">
                            Sign in to read the model answers. It is free.
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Link
                              href={`/signup?next=/paper/${slug}/answers`}
                              className="rounded-xl bg-brand text-white font-semibold px-5 py-2.5"
                            >
                              Sign up free
                            </Link>
                            <Link
                              href={`/login?next=/paper/${slug}/answers`}
                              className="rounded-xl border border-line font-semibold px-5 py-2.5"
                            >
                              Log in
                            </Link>
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <p className="text-muted text-sm mt-1">
                      No model answers have been loaded for this paper yet.
                    </p>
                  )}
                </div>
              )}

              {paper.paper_type === 'objective' && (
                <div className="mt-5 border-t border-line pt-5">
                  <h3 className="font-bold">Practice test</h3>
                  {questionCount > 0 ? (
                    <>
                      <p className="text-muted text-sm mt-1">
                        {questionCount} questions. Answers and explanations are shown after you submit.
                      </p>
                      {user ? (
                        <Link
                          href={`/paper/${slug}/practice`}
                          className="inline-block mt-3 rounded-xl bg-brand text-white font-semibold px-5 py-2.5"
                        >
                          Start practice test
                        </Link>
                      ) : (
                        <>
                          <p className="text-sm mt-2">
                            Sign in to take the test. It is free, and your scores are saved.
                          </p>
                          <div className="mt-3 flex gap-2">
                            <Link
                              href={`/signup?next=/paper/${slug}/practice`}
                              className="rounded-xl bg-brand text-white font-semibold px-5 py-2.5"
                            >
                              Sign up free
                            </Link>
                            <Link
                              href={`/login?next=/paper/${slug}/practice`}
                              className="rounded-xl border border-line px-5 py-2.5"
                            >
                              Log in
                            </Link>
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <p className="text-muted text-sm mt-1">
                      No questions have been loaded for this paper yet.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {paper.source_note && (
            <p className="text-sm text-muted">{paper.source_note}</p>
          )}
          {paper.source_url && (
            <p className="text-sm text-muted">
              Source:{' '}
              <a href={paper.source_url} target="_blank" rel="noreferrer" className="text-brand underline">
                {paper.organisations?.name} official page
              </a>
            </p>
          )}
        </div>

        {openAccess && (
          <aside className="bg-surface border border-line rounded-2xl p-5 lg:sticky lg:top-24">
            <span className="rounded-md bg-ok/10 text-ok px-2 py-0.5 text-xs font-bold">
              Free during the trial
            </span>
            <h2 className="font-bold mt-2">Every paper is open</h2>
            <p className="mt-2 text-sm text-muted">
              Answers, explanations, rule positions and model answers are free for
              everyone while RuleDesk is in its trial run.
              {!user && ' Practice tests and model answers need a free account.'}
            </p>
            <Link
              href={`/feedback?from=/paper/${slug}`}
              className="block text-center mt-3 rounded-xl bg-brand text-white font-semibold px-4 py-2.5"
            >
              Send feedback
            </Link>
          </aside>
        )}

        {!openAccess && !isPremium && (
          <aside className="bg-surface border border-line rounded-2xl p-5 lg:sticky lg:top-24">
            <span className="rounded-md bg-warn/15 text-warn px-2 py-0.5 text-xs font-bold">
              RuleDesk Pass
            </span>
            <h2 className="font-bold mt-2">Unlock every paper</h2>
            <ul className="mt-2 text-sm text-muted list-disc pl-5 space-y-1">
              <li>Descriptive and skill-test papers</li>
              <li>Rule position on every MCQ</li>
              <li>Similar worked examples</li>
              <li>No limit on papers opened</li>
            </ul>
            {user && (
              <p className="mt-3 text-sm">
                <strong>{quotaLeft}</strong> of {quotaTotal} free papers left
              </p>
            )}
            <Link href="/pass" className="block text-center mt-3 rounded-xl bg-brand text-white font-semibold px-4 py-2.5">
              See plans
            </Link>
          </aside>
        )}
      </div>
    </div>
  );
}
