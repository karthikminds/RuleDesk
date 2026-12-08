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

  const orgName = paper.organisations?.name;
  const facts: [string, string][] = [
    ['Paper', PAPER_TYPE_LABEL[paper.paper_type]],
    ...(paper.paper_type === 'objective' && questionCount > 0 ? [['Questions', String(questionCount)] as [string, string]] : []),
    ...(paper.paper_type === 'descriptive' && answerCount > 0 ? [['Questions', String(answerCount)] as [string, string]] : []),
    ...(paper.duration_min ? [['Duration', `${paper.duration_min} min`] as [string, string]] : []),
    ['Exam', paper.exam_date_text ?? String(paper.exam_year)],
    ['Posts', FOCUS_LABEL[paper.focus]],
  ];
  const panel = 'bg-surface border border-line rounded-md';

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <nav className="text-sm text-muted flex flex-wrap gap-1.5" aria-label="Breadcrumb">
        <Link href="/papers" className="hover:text-brand">Papers</Link>
        <span aria-hidden>/</span>
        {paper.organisations?.slug ? (
          <Link href={`/papers?org=${paper.organisations.slug}`} className="hover:text-brand">{orgName}</Link>
        ) : <span>{orgName}</span>}
      </nav>

      <header className="mt-5 pb-6 border-b border-line">
        <p className="font-mono text-xs text-muted">{paper.code}</p>
        <h1 className="mt-1 text-3xl sm:text-4xl leading-tight">{paper.post}</h1>
        <p className="mt-2 text-muted">
          {orgName}
          {paper.organisations?.ministry && <> · {paper.organisations.ministry}</>}
        </p>
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt className="eyebrow">{k}</dt>
              <dd className="mt-0.5 font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_280px] items-start">
        <div className="space-y-5">
          {!user && !openAccess && (
            <div className={`${panel} p-6`}>
              <h2 className="text-lg font-semibold">Log in to open this paper</h2>
              <p className="text-muted mt-1">
                A free account opens {quotaTotal} objective papers with full practice tests.
              </p>
              <div className="mt-4 flex gap-2">
                <Link href={`/signup?next=/paper/${slug}`} className="btn btn-primary">Sign up free</Link>
                <Link href={`/login?next=/paper/${slug}`} className="btn btn-ghost">Log in</Link>
              </div>
            </div>
          )}

          {user && !canRead && paper.access === 'premium' && (
            <div className={`${panel} p-6`}>
              <h2 className="text-lg font-semibold">This paper is part of RuleDesk Pass</h2>
              <p className="text-muted mt-1">
                {PAPER_TYPE_LABEL[paper.paper_type]} papers are included with the Pass.
              </p>
              <Link href="/pass" className="btn btn-primary mt-4">See plans</Link>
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

          {canRead && paper.paper_type === 'objective' && (
            <section className={panel}>
              <div className="p-6">
                <h2 className="font-serif text-2xl font-semibold">Practice test</h2>
                {questionCount > 0 ? (
                  <>
                    <p className="text-muted mt-2">
                      {questionCount} questions{paper.duration_min ? `, ${paper.duration_min} minutes` : ''}, exam
                      conditions. After you submit you see the right answer, the explanation and the
                      rule position for each question.
                    </p>
                    {user ? (
                      <Link href={`/paper/${slug}/practice`} className="btn btn-primary mt-5 !px-6 !py-3">
                        Start the test →
                      </Link>
                    ) : (
                      <div className="mt-5">
                        <div className="flex flex-wrap gap-2">
                          <Link href={`/signup?next=/paper/${slug}/practice`} className="btn btn-primary !px-6 !py-3">
                            Sign up free to start
                          </Link>
                          <Link href={`/login?next=/paper/${slug}/practice`} className="btn btn-ghost !py-3">
                            Log in
                          </Link>
                        </div>
                        <p className="text-sm text-muted mt-2">Free account. Your scores are saved.</p>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-muted mt-2">
                    The questions for this paper are still being checked and will appear here soon.
                  </p>
                )}
              </div>
              {paper.has_answer_key && (
                <p className="border-t border-line px-6 py-3 text-sm flex gap-2">
                  <span className="text-ok font-mono">✓</span>
                  Answers checked against the official key, with rule positions.
                </p>
              )}
            </section>
          )}

          {canRead && paper.paper_type === 'descriptive' && (
            <section className={panel}>
              <div className="p-6">
                <h2 className="font-serif text-2xl font-semibold">Model answers</h2>
                {answerCount > 0 ? (
                  <>
                    <p className="text-muted mt-2">
                      {answerCount} question{answerCount === 1 ? '' : 's'} with a written model answer,
                      the mark allocation and the rule position behind each one.
                    </p>
                    {user ? (
                      <Link href={`/paper/${slug}/answers`} className="btn btn-primary mt-5 !px-6 !py-3">
                        Read the model answers →
                      </Link>
                    ) : (
                      <div className="mt-5">
                        <div className="flex flex-wrap gap-2">
                          <Link href={`/signup?next=/paper/${slug}/answers`} className="btn btn-primary !px-6 !py-3">
                            Sign up free to read
                          </Link>
                          <Link href={`/login?next=/paper/${slug}/answers`} className="btn btn-ghost !py-3">
                            Log in
                          </Link>
                        </div>
                        <p className="text-sm text-muted mt-2">A free account is all you need.</p>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-muted mt-2">
                    The model answers for this paper are being written and will appear here soon.
                  </p>
                )}
              </div>
            </section>
          )}

          {canRead && paper.paper_type === 'skill_test' && (
            <section className={`${panel} p-6`}>
              <h2 className="font-serif text-2xl font-semibold">Skill test paper</h2>
              <p className="text-muted mt-2">
                This is a shorthand, typing or trade test paper. Use it to practise the format and the time limit.
              </p>
            </section>
          )}

          {canRead && (paper.drive_url || paper.source_url) && (
            <section className={`${panel} divide-y divide-line text-sm`}>
              {paper.drive_url && !paper.pdf_key && (
                <a href={paper.drive_url} target="_blank" rel="noreferrer"
                   className="flex justify-between gap-4 px-6 py-3.5 hover:bg-bg">
                  <span>Question paper (PDF)</span>
                  <span className="text-brand font-semibold">Open ↗</span>
                </a>
              )}
              {paper.source_url && (
                <a href={paper.source_url} target="_blank" rel="noreferrer"
                   className="flex justify-between gap-4 px-6 py-3.5 hover:bg-bg">
                  <span>Source: {orgName} official page</span>
                  <span className="text-brand font-semibold">Visit ↗</span>
                </a>
              )}
            </section>
          )}
        </div>

        {openAccess && (
          <aside className="border-l-2 border-buff pl-5 lg:sticky lg:top-24 text-sm">
            <p className="eyebrow">Trial run</p>
            <p className="mt-2 text-muted">
              Every paper, answer and rule position is free while RuleDesk is in its trial run.
              {!user && ' Practice tests and model answers need a free account.'}
            </p>
            <Link href={`/feedback?from=/paper/${slug}`} className="inline-block mt-3 text-brand font-semibold hover:underline">
              Spotted a wrong answer? Tell us →
            </Link>
          </aside>
        )}

        {!openAccess && !isPremium && (
          <aside className={`${panel} p-5 lg:sticky lg:top-24`}>
            <p className="eyebrow text-warn">RuleDesk Pass</p>
            <h2 className="font-semibold mt-2">Unlock every paper</h2>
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
            <Link href="/pass" className="btn btn-primary w-full mt-3">See plans</Link>
          </aside>
        )}
      </div>
    </div>
  );
}
