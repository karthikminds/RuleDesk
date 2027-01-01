import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { anonClient, publicCached } from '@/lib/publicCache';
import { currentUser } from '@/lib/currentUser';
import { navFlags, hasSessionCookie } from '@/lib/navFlags';
import { chapterInfo, isChapterCode, type ChapterInfo } from '@/lib/chapters';
import { PAPER_TYPE_LABEL, FOCUS_LABEL, type Paper } from '@/lib/types';
import Icon from '@/components/Icon';
import ShareButtons from '@/components/ShareButtons';
import OpenGate from './OpenGate';
import { driveConfigured } from '@/lib/drive';
import { paperShareDescription, paperShareText } from '@/lib/paperShare';

type Sibling = { slug: string; title: string; post: string; exam_date_text: string | null; exam_year: number };
type PaperPublic = {
  paper: Paper;
  questionCount: number;
  answerCount: number;
  /** Set for a chapter: how many questions are its own and how many came in exams. */
  chapter: ChapterInfo | null;
  siblings: Sibling[];
  quotaTotal: number;
};

/**
 * Free papers an account can open once open access ends. Visitors can't read
 * app_settings, so asking for it here only brought a refused request on every
 * visit and this same number. Keep it equal to app_settings.free_paper_quota,
 * which the database itself goes by.
 */
const FREE_PAPER_QUOTA = 3;

/**
 * Everything on this page that is the same for every visitor, read in one
 * round: the paper, its question or answer count, other papers from the same
 * organisation. Only the paper row has to come first
 * (the rest needs its id), so that is two short steps instead of four.
 */
async function loadPaper(db: SupabaseClient, slug: string): Promise<PaperPublic | null> {
  const { data: paperRow, error } = await db
    .from('papers')
    // Never select('*') here: drive_url is not readable by visitors. The paper
    // file is served by /paper/<slug>/file to the in-site viewer instead.
    .select('id,code,slug,org_id,title,post,exam_year,exam_date_text,paper_type,focus,access,language,has_answer_key,has_pdf,has_answer_pdf,source_url,duration_min,question_count,status,organisations(slug,name,ministry,category)')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!paperRow) return null;
  const paper = paperRow as unknown as Paper;

  // Only the number is needed here. Never select('*') on questions: `correct`,
  // `rule_code` and `similar_example` are not granted to signed-in users, and
  // asking for them makes Postgres refuse the whole query. A descriptive paper
  // answers in prose, so count its written answers instead; the same rule
  // applies there.
  const [qc, ac, sib, chapter] = await Promise.all([
    paper.paper_type === 'objective'
      ? db.from('questions').select('id', { count: 'exact', head: true }).eq('paper_id', paper.id)
      : Promise.resolve({ count: 0, error: null }),
    paper.paper_type === 'descriptive'
      ? db.from('descriptive_questions').select('id', { count: 'exact', head: true }).eq('paper_id', paper.id)
      : Promise.resolve({ count: 0, error: null }),
    db.from('papers')
      .select('slug,title,post,exam_date_text,exam_year')
      .eq('org_id', paper.org_id)
      .neq('id', paper.id)
      .eq('status', 'published')
      .order('exam_year', { ascending: false })
      .limit(4),
    isChapterCode(paper.code) ? chapterInfo(db, paper.slug) : Promise.resolve(null),
  ]);
  if (qc.error || ac.error || sib.error) throw new Error('paper details not read');
  return {
    paper,
    questionCount: chapter ? chapter.own + chapter.exam : qc.count ?? 0,
    answerCount: ac.count ?? 0,
    chapter,
    siblings: (sib.data ?? []) as Sibling[],
    quotaTotal: FREE_PAPER_QUOTA,
  };
}

/**
 * The public part, kept for a minute like the other public pages
 * (src/lib/publicCache.ts). A paper a signed-out visitor can't see (a draft,
 * for the admin) is read live with the visitor's own session.
 */
const paperData = cache(async (slug: string): Promise<PaperPublic | null> => {
  let found: PaperPublic | null = null;
  let read = false;
  try {
    found = await publicCached(`paper:${slug}`, () => loadPaper(anonClient(), slug));
    read = true;
  } catch {
    found = null;
  }
  if (found) return found;
  const signedIn = await hasSessionCookie();
  // A signed-out visitor sees what the copy says: no such paper.
  if (read && !signedIn) return null;
  try {
    return await loadPaper(signedIn ? await createClient() : anonClient(), slug);
  } catch {
    return null;
  }
});

/** What the share words need from a paper. */
const shared = ({ paper, questionCount, answerCount }: PaperPublic) => ({
  title: paper.title || paper.post,
  paper_type: paper.paper_type,
  count: paper.paper_type === 'objective' ? questionCount : answerCount,
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await paperData(slug);
  if (!data) return { title: 'Paper', alternates: { canonical: `/paper/${slug}` } };
  const { paper } = data;
  const title = paper.title || paper.post;
  // Chapter sets are not from one exam, so they carry no exam date.
  const isChapter = isChapterCode(paper.code);
  const description = paperShareDescription(
    shared(data), isChapter ? null : paper.exam_date_text ?? String(paper.exam_year));
  // openGraph is what WhatsApp and Telegram show under a shared link.
  return {
    title,
    description,
    alternates: { canonical: `/paper/${slug}` },
    openGraph: {
      type: 'website', siteName: 'RuleDesk.in', locale: 'en_IN', url: `/paper/${slug}`, title, description,
      images: [{ url: '/icons/icon-512.png', width: 512, height: 512, alt: 'RuleDesk' }],
    },
    twitter: { card: 'summary', title, description, images: ['/icons/icon-512.png'] },
  };
}

export default async function PaperPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [data, user, flags] = await Promise.all([paperData(slug), currentUser(), navFlags()]);
  if (!data) notFound();
  const { paper, siblings, quotaTotal, chapter } = data;
  // Chapter practice papers are listed on the Concepts page, not in the papers library.
  const isChapter = isChapterCode(paper.code);
  const openAccess = flags.openAccess;

  // What only this visitor has: papers already opened, a Pass, papers used.
  // A signed-out visitor has none of these, so nothing is asked.
  let hasOpened = false;
  let isPremium = false;
  let usedCount = 0;
  if (user) {
    const supabase = await createClient();
    const [{ data: opened }, { data: premium }, { count }] = await Promise.all([
      supabase.from('paper_views').select('paper_id').eq('paper_id', paper.id).maybeSingle(),
      supabase.rpc('is_premium'),
      supabase.from('paper_views').select('paper_id', { count: 'exact', head: true }),
    ]);
    hasOpened = Boolean(opened);
    isPremium = Boolean(premium);
    usedCount = count ?? 0;
  }

  // During the trial run every published paper is open to every visitor.
  const canRead = openAccess || isPremium || hasOpened || paper.access === 'free_sample';
  const quotaLeft = Math.max(0, quotaTotal - usedCount);
  const questionCount = canRead && paper.paper_type === 'objective' ? data.questionCount : 0;
  const answerCount = paper.paper_type === 'descriptive' ? data.answerCount : 0;

  const orgName = paper.organisations?.name;
  // The View button shows only once the site can read the Drive files.
  const showPaper = Boolean(paper.has_pdf) && driveConfigured();
  // The answer / solution paper sits right below the question paper.
  const showAnswerPaper = Boolean(paper.has_answer_pdf) && driveConfigured();

  const count = paper.paper_type === 'objective' ? questionCount : answerCount;
  const facts: [string, string][] = [
    ['Paper type', PAPER_TYPE_LABEL[paper.paper_type]],
    ...(count > 0 ? [['Questions', String(count)] as [string, string]] : []),
    ...(paper.duration_min && !isChapter ? [['Duration', `${paper.duration_min} min`] as [string, string]] : []),
    ['Exam', paper.exam_date_text ?? String(paper.exam_year)],
    ['Posts', FOCUS_LABEL[paper.focus]],
  ];
  const big = 'btn btn-primary !px-6 !py-3';
  const tick = (text: string) => (
    <li key={text} className="flex items-start gap-2">
      <span className="mt-0.5 grid place-items-center size-[18px] rounded-full bg-ok-soft text-ok shrink-0"><Icon name="check" size={12} /></span>
      {text}
    </li>
  );

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-6xl px-4 pt-5 pb-6">
          <nav className="text-sm text-muted flex flex-wrap gap-2" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">Home</Link><span aria-hidden>›</span>
            {isChapter ? (
              <Link href="/concepts" className="hover:text-brand">Concepts</Link>
            ) : (<>
            <Link href="/papers" className="hover:text-brand">Papers</Link><span aria-hidden>›</span>
            {paper.organisations?.slug ? (
              <Link href={`/papers?org=${paper.organisations.slug}`} className="hover:text-brand">{orgName}</Link>
            ) : <span>{orgName}</span>}
            </>)}
            <span aria-hidden>›</span><span className="text-brand">{paper.code}</span>
          </nav>

          <header className="mt-4 flex items-start gap-4">
            <span className="hidden sm:grid place-items-center size-14 rounded-xl bg-surface border border-line text-brand shrink-0">
              <Icon name="building" size={26} />
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl leading-tight">{paper.title || paper.post}</h1>
              <p className="mt-1 text-muted text-sm sm:text-base">
                {orgName}
                {paper.organisations?.ministry && <> · {paper.organisations.ministry}</>}
                {' · '}<span className="code">{paper.code}</span>
              </p>
              {/* A draft or hidden paper opens for the admin only, so there is no link to share. */}
              {paper.status === 'published' && (
                <div className="mt-3">
                  <ShareButtons title={paper.title || paper.post} text={paperShareText(shared(data))} path={`/paper/${slug}`} />
                </div>
              )}
            </div>
          </header>

          <dl className="card mt-5 grid grid-cols-2 sm:flex sm:flex-wrap">
            {facts.map(([k, v], i) => (
              <div key={k} className={`px-4 py-3 sm:flex-1 border-line ${i % 2 ? 'border-l' : ''} ${i >= 2 ? 'border-t sm:border-t-0' : ''} sm:border-l sm:first:border-l-0`}>
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-0.5 font-semibold text-[0.95rem]">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 pt-6 grid gap-5 lg:grid-cols-[1fr_300px] items-start">
        <div className="space-y-4">
          {!user && !openAccess && (
            <div className="card p-6">
              <h2 className="text-lg">Log in to open this paper</h2>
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
            <div className="card p-6">
              <h2 className="text-lg">This paper is part of RuleDesk Pass</h2>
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
            <section className="card p-5 sm:p-6">
              <h2 className="text-xl">Practice test</h2>
              {questionCount > 0 ? (
                <>
                  <p className="text-muted mt-1.5">
                    Take {isChapter ? 'a test on this chapter' : 'the full paper'} in Practice mode, with the answer and explanation as soon as
                    you pick an option, or in Exam mode, timed, with your score and the answers when you submit.
                  </p>
                  <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 text-sm text-ink-2">
                    {isChapter
                      ? tick(chapter && chapter.exam > 0
                        ? `${chapter.exam.toLocaleString('en-IN')} questions that came in real exams and ${chapter.own.toLocaleString('en-IN')} practice questions`
                        : `${questionCount} practice questions`)
                      : tick(`${questionCount} questions from the actual paper${paper.duration_min ? `, ${paper.duration_min} minutes` : ''}`)}
                    {isChapter && questionCount > 25 && tick('Pick how many questions to take; new ones come first')}
                    {paper.has_answer_key && tick('Answers checked against the official key')}
                    {tick('Rule position with the answers')}
                    {tick('Question palette and mark for review')}
                  </ul>
                  {user ? (
                    <Link href={`/paper/${slug}/practice`} className={`${big} mt-5`}>Start the test</Link>
                  ) : (
                    <div className="mt-5">
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/signup?next=/paper/${slug}/practice`} className={big}>Sign up free to start</Link>
                        <Link href={`/login?next=/paper/${slug}/practice`} className="btn btn-ghost !py-3">Log in</Link>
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
            </section>
          )}

          {canRead && paper.paper_type === 'descriptive' && (
            <section className="card p-5 sm:p-6">
              <h2 className="text-xl">Model answers</h2>
              {answerCount > 0 ? (
                <>
                  <p className="text-muted mt-1.5">
                    {answerCount} question{answerCount === 1 ? '' : 's'} with a written model answer,
                    the mark allocation and the rule position behind each one.
                  </p>
                  {user ? (
                    <Link href={`/paper/${slug}/answers`} className={`${big} mt-5`}>Read the model answers</Link>
                  ) : (
                    <div className="mt-5">
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/signup?next=/paper/${slug}/answers`} className={big}>Sign up free to read</Link>
                        <Link href={`/login?next=/paper/${slug}/answers`} className="btn btn-ghost !py-3">Log in</Link>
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
            </section>
          )}

          {canRead && paper.paper_type === 'skill_test' && (
            <section className="card p-5 sm:p-6">
              <h2 className="text-xl">Skill test paper</h2>
              <p className="text-muted mt-1.5">
                This is a shorthand, typing or trade test paper. Use it to practise the format and the time limit.
              </p>
            </section>
          )}

          {canRead && (showPaper || showAnswerPaper || paper.source_url) && (
            <section className="card divide-y divide-line text-sm">
              {showPaper && (
                <Link href={user ? `/paper/${slug}/view` : `/login?next=/paper/${slug}/view`}
                   className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-bg first:rounded-t-xl last:rounded-b-xl">
                  <span className="flex items-center gap-2.5"><Icon name="doc" className="text-brand" />Reference question paper</span>
                  <span className="text-brand font-semibold">{user ? 'View →' : 'Log in to view →'}</span>
                </Link>
              )}
              {showAnswerPaper && (
                <Link href={user ? `/paper/${slug}/answer-paper` : `/login?next=/paper/${slug}/answer-paper`}
                   className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-bg first:rounded-t-xl last:rounded-b-xl">
                  <span className="flex items-center gap-2.5"><Icon name="check" className="text-brand" />Reference answer / solution paper</span>
                  <span className="text-brand font-semibold">{user ? 'View →' : 'Log in to view →'}</span>
                </Link>
              )}
              {paper.source_url && (
                <a href={paper.source_url} target="_blank" rel="noreferrer"
                   className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-bg first:rounded-t-xl last:rounded-b-xl">
                  <span className="flex items-center gap-2.5"><Icon name="building" className="text-brand" />Source: {orgName} official page</span>
                  <span className="text-brand font-semibold">Visit ↗</span>
                </a>
              )}
            </section>
          )}

          {openAccess && (
            <section className="card p-5">
              <h2 className="text-base">Spotted a wrong answer?</h2>
              <p className="mt-1 text-sm text-muted">
                Tell us the question number and we&rsquo;ll check it against the rule.{' '}
                <Link href={`/feedback?from=/paper/${slug}`} className="text-brand font-semibold hover:underline">Send feedback →</Link>
              </p>
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          {/* Guests already get Sign up and Log in in the main card, so the side panel doesn't repeat them. */}
          {!openAccess && !isPremium && (
            <div className="card p-5">
              <span className="tag tag-brand">RuleDesk Pass</span>
              <h2 className="text-base mt-2">Unlock every paper</h2>
              <ul className="mt-3 text-sm text-ink-2 space-y-2">
                {['Descriptive and skill-test papers', 'Rule position on every MCQ', 'Similar worked examples', 'No limit on papers opened'].map(tick)}
              </ul>
              {user && (
                <p className="mt-3 text-sm">
                  <strong>{quotaLeft}</strong> of {quotaTotal} free papers left
                </p>
              )}
              <Link href="/pass" className="btn btn-primary w-full mt-4">See plans</Link>
            </div>
          )}

          {siblings.length > 0 && (
            <div className="card p-5">
              <h2 className="text-base">More from {orgName}</h2>
              <ul className="mt-2 divide-y divide-line">
                {siblings.map((sp) => (
                  <li key={sp.slug}>
                    <Link href={`/paper/${sp.slug}`} className="block py-2.5 text-sm hover:text-brand">
                      <span className="font-medium">{sp.title || sp.post}</span>
                      <span className="block text-xs text-muted">{sp.exam_date_text ?? sp.exam_year}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {isChapter ? (
                <Link href="/concepts" className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">
                  All chapters by concept →
                </Link>
              ) : paper.organisations?.slug && (
                <Link href={`/papers?org=${paper.organisations.slug}`} className="mt-2 inline-block text-sm font-semibold text-brand hover:underline">
                  All {orgName} papers →
                </Link>
              )}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
