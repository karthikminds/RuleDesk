import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';
import { PAPER_TYPE_LABEL, type Paper } from '@/lib/types';

type Hit = {
  question_id: string; paper_code: string; paper_slug: string;
  question: string; correct_text: string | null; explanation: string | null;
  topic_name: string | null; rule_citation: string | null; locked: boolean;
};

// The sample question on the home page rotates through these rule topics, one a day.
const SAMPLE_TERMS = ['FR 56', 'casual leave', 'noting', 'GFR', 'RTI', 'CCS conduct', 'LTC'];

const QUICK_POSTS = [
  'Junior Assistant', 'Stenographer', 'Junior Secretariat Assistant',
  'Assistant Registrar', 'Technical Assistant', 'Technician', 'Superintendent',
];

const n = (v: number | null | undefined) => (v ?? 0).toLocaleString('en-IN');

export default async function Home() {
  const supabase = await createClient();
  const day = Math.floor(Date.now() / 86_400_000);
  const term = SAMPLE_TERMS[day % SAMPLE_TERMS.length];

  const head = { count: 'exact' as const, head: true };
  const [
    { count: paperCount }, { count: orgCount }, { data: qTotal },
    { count: office }, { count: technical }, { count: descriptive }, { count: skill },
    { data: latest }, { data: orgs }, { data: sample }, openAccess,
  ] = await Promise.all([
    supabase.from('papers').select('id', head),
    supabase.from('organisations').select('id', head),
    supabase.from('papers').select('question_count').eq('paper_type', 'objective'),
    supabase.from('papers').select('id', head).eq('focus', 'office'),
    supabase.from('papers').select('id', head).eq('focus', 'technical'),
    supabase.from('papers').select('id', head).eq('paper_type', 'descriptive'),
    supabase.from('papers').select('id', head).eq('paper_type', 'skill_test'),
    supabase.from('papers')
      .select('id,code,slug,post,exam_year,exam_date_text,paper_type,question_count,organisations(name)')
      .order('created_at', { ascending: false }).limit(6),
    supabase.from('organisations').select('slug,name').order('name'),
    supabase.rpc('search_concepts', { p_query: term, p_limit: 5 }),
    isOpenAccess(supabase),
  ]);

  const questionCount = ((qTotal ?? []) as { question_count: number }[])
    .reduce((s, r) => s + (r.question_count ?? 0), 0);
  const hit = ((sample ?? []) as Hit[]).find((h) => h.rule_citation && !h.locked && h.correct_text);
  const recent = (latest ?? []) as unknown as Paper[];

  const lanes = [
    { label: 'Office and clerical posts', note: 'LDC, UDC, JSA, Junior Assistant, Stenographer, Superintendent',
      href: '/papers?focus=office', count: office },
    { label: 'Technical and domain posts', note: 'Technician, Technical Assistant, Scientific Assistant, JE',
      href: '/papers?focus=technical', count: technical },
    { label: 'Descriptive papers', note: 'Written questions with model answers and mark allocation',
      href: '/papers?type=descriptive', count: descriptive },
    { label: 'Skill and trade tests', note: 'Shorthand, typing and trade test papers',
      href: '/papers?type=skill_test', count: skill },
  ];

  return (
    <>
      {openAccess && (
        <div className="bg-buff border-b border-line text-sm">
          <div className="mx-auto max-w-6xl px-4 py-2 flex flex-wrap gap-x-3 gap-y-1">
            <span><strong>Trial run:</strong> every paper and answer is free. A free account lets you take tests and read model answers.</span>
            <Link href="/feedback" className="text-brand font-semibold underline underline-offset-2">
              Tell us what to fix
            </Link>
          </div>
        </div>
      )}

      <section className="mx-auto max-w-6xl px-4 pt-12 pb-14 grid gap-12 lg:grid-cols-[1.15fr_1fr] items-start">
        <div>
          <p className="eyebrow">Central government recruitment · previous-year papers</p>
          <h1 className="mt-4 text-[2.4rem] sm:text-5xl leading-[1.08]">
            Real exam papers, with the rule behind every answer.
          </h1>
          <p className="mt-5 text-lg text-muted max-w-xl">
            Papers from ministries, PSUs, IITs, NITs, CSIR labs and universities.
            Take them as timed tests, then read the FR, GFR, CCS or CSMOP
            provision each answer rests on.
          </p>

          <form action="/papers" className="mt-8 flex max-w-xl border border-ink/70 bg-surface rounded-md focus-within:ring-2 focus-within:ring-brand/30">
            <input
              name="q"
              type="search"
              placeholder="Post, institute or paper code"
              aria-label="Search papers"
              className="flex-1 min-w-0 px-4 py-3.5 bg-transparent outline-none"
            />
            <button className="px-5 font-semibold bg-ink text-white rounded-r-[5px]">Search</button>
          </form>

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <span className="text-muted">Popular:</span>
            {QUICK_POSTS.map((p) => (
              <Link key={p} href={`/papers?q=${encodeURIComponent(p)}`}
                className="text-brand underline decoration-line underline-offset-4 hover:decoration-brand">
                {p}
              </Link>
            ))}
          </div>

          <dl className="mt-10 grid grid-cols-3 max-w-md border-t border-line pt-5">
            {[['Papers', paperCount], ['Questions', questionCount], ['Organisations', orgCount]].map(([k, v]) => (
              <div key={k as string}>
                <dt className="eyebrow">{k}</dt>
                <dd className="font-mono text-2xl mt-1">{n(v as number)}</dd>
              </div>
            ))}
          </dl>
        </div>

        {hit && (
          <figure className="relative bg-surface border border-line rounded-md shadow-[0_1px_0_var(--line),0_12px_30px_-18px_rgba(24,32,44,.35)]">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <span className="eyebrow">A question from the bank</span>
              <Link href={`/paper/${hit.paper_slug}`} className="font-mono text-xs text-brand hover:underline">
                {hit.paper_code}
              </Link>
            </div>
            <div className="px-5 py-5">
              <p className="font-serif text-lg leading-snug">{hit.question}</p>
              <p className="mt-4 flex gap-2 text-sm">
                <span className="font-mono text-ok">✓</span>
                <span><span className="text-muted">Answer:</span> <strong>{hit.correct_text}</strong></span>
              </p>
            </div>
            <div className="border-t border-dashed border-line bg-buff/50 px-5 py-4 rounded-b-md">
              <p className="eyebrow">Rule position</p>
              <p className="mt-1 text-sm">{hit.rule_citation}</p>
            </div>
            <figcaption className="px-5 py-3 border-t border-line text-sm">
              <Link href={`/concepts?q=${encodeURIComponent(term)}`} className="text-brand font-semibold hover:underline">
                More questions on {term} →
              </Link>
            </figcaption>
          </figure>
        )}
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <h2 className="font-serif text-2xl font-semibold">Find papers for your post</h2>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {lanes.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="group grid grid-cols-[1fr_auto] sm:grid-cols-[18rem_1fr_auto] gap-x-6 gap-y-1 items-baseline py-4">
                  <span className="font-semibold group-hover:text-brand">{l.label}</span>
                  <span className="hidden sm:block text-sm text-muted">{l.note}</span>
                  <span className="font-mono text-sm text-muted group-hover:text-brand">
                    {n(l.count)} papers →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 grid gap-12 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-serif text-2xl font-semibold">Recently added</h2>
            <Link href="/papers" className="text-sm text-brand font-semibold hover:underline">All papers →</Link>
          </div>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {recent.map((p) => (
              <li key={p.id}>
                <Link href={`/paper/${p.slug}`} className="group flex gap-4 py-3.5">
                  <span className="font-mono text-xs text-muted pt-1 w-14 shrink-0">{p.code}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-medium group-hover:text-brand">{p.post}</span>
                    <span className="block text-sm text-muted">
                      {(p.organisations as { name?: string } | null | undefined)?.name} · {p.exam_date_text ?? p.exam_year}
                    </span>
                  </span>
                  <span className="text-sm text-muted shrink-0 pt-0.5">
                    {p.paper_type === 'objective'
                      ? `${p.question_count} Qs`
                      : PAPER_TYPE_LABEL[p.paper_type]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="font-serif text-2xl font-semibold">Practise by topic</h2>
          <p className="mt-2 text-muted">
            25 questions on one subject, drawn from every paper, against a 25-minute clock.
          </p>
          <ul className="mt-5 space-y-2 text-[0.95rem]">
            {[
              ['GFR 2017 & public procurement', 'gfr-procurement'],
              ['CCS rules: conduct, CCA, leave, pension', 'ccs-rules'],
              ['RTI Act & office procedure', 'rti-office-procedure'],
              ['Quantitative aptitude', 'quantitative-aptitude'],
              ['General English', 'english'],
            ].map(([label, slug]) => (
              <li key={slug}>
                <Link href={`/topic-tests/${slug}`} className="flex justify-between border border-line bg-surface rounded-md px-4 py-3 hover:border-brand">
                  <span>{label}</span><span aria-hidden className="text-muted">→</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/topic-tests" className="inline-block mt-3 text-sm text-brand font-semibold hover:underline">
            All 17 topics →
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-4">
        <h2 className="font-serif text-2xl font-semibold">Organisations</h2>
        <ul className="mt-5 columns-2 md:columns-3 lg:columns-4 gap-8 text-[0.925rem]">
          {(orgs ?? []).map((o) => (
            <li key={o.slug} className="break-inside-avoid py-1">
              <Link href={`/papers?org=${o.slug}`} className="hover:text-brand hover:underline underline-offset-4">
                {o.name}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-12">
        <div className="border border-line bg-surface rounded-md p-6 sm:p-8 grid gap-6 sm:grid-cols-[1fr_auto] items-center">
          <div>
            <h2 className="font-serif text-xl font-semibold">Have a question paper we don&rsquo;t?</h2>
            <p className="mt-1 text-muted">
              Upload a central government recruitment paper. Once it is checked, you get a week of full access.
            </p>
          </div>
          <Link href="/contribute" className="btn btn-primary">Upload a paper</Link>
        </div>
      </section>
    </>
  );
}
