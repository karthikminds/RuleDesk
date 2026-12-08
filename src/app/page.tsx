import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';

export default async function Home() {
  const supabase = await createClient();

  const [{ count: paperCount }, { data: orgs }, openAccess] = await Promise.all([
    supabase.from('papers').select('*', { count: 'exact', head: true }),
    supabase.from('organisations').select('slug,name,category').order('name').limit(8),
    isOpenAccess(supabase),
  ]);

  const tiles = [
    { label: 'Office and clerical posts', href: '/papers?focus=office',
      note: 'LDC, UDC, Junior Assistant, Stenographer' },
    { label: 'Technical and domain posts', href: '/papers?focus=technical',
      note: 'Technician, Technical Assistant, Scientific Assistant' },
    { label: 'Descriptive papers', href: '/papers?type=descriptive',
      note: 'Written answers and model responses' },
    { label: 'Skill and trade tests', href: '/papers?type=skill_test',
      note: 'Shorthand, typing, trade tests' },
  ];

  return (
    <>
      <section className="mx-auto max-w-4xl px-4 pt-14 pb-10 text-center">
        <span className="inline-block rounded-full bg-brand-soft text-brand border border-line px-4 py-1.5 text-sm font-semibold">
          {openAccess
            ? 'Free for everyone during the trial run'
            : 'Free to start, RuleDesk Pass for the full repository'}
        </span>
        <h1 className="mt-5 text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
          Previous-year papers for central govt exams,
          <span className="text-brand"> with the rule behind every answer</span>
        </h1>
        <p className="mt-4 text-lg text-muted max-w-2xl mx-auto">
          Objective, descriptive and skill-test papers from ministries, autonomous
          bodies and central institutes. Practise in exam mode, then see the rule
          position each answer rests on.
        </p>

        <form action="/papers" className="mt-7 flex gap-2 max-w-xl mx-auto">
          <input
            name="q"
            type="search"
            placeholder="Search by exam, post, institute or concept"
            aria-label="Search papers"
            className="flex-1 rounded-full border border-line px-5 py-3 bg-surface"
          />
          <button className="rounded-full bg-brand text-white font-semibold px-6">
            Search
          </button>
        </form>

        <p className="mt-4 text-sm text-muted">
          {paperCount ?? 0} papers catalogued so far
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-6">
        <h2 className="text-xl font-bold">Browse by category</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="bg-surface border border-line rounded-2xl p-5 hover:border-brand transition-colors"
            >
              <span className="font-semibold block">{t.label}</span>
              <span className="text-sm text-muted">{t.note}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-6">
        <div className="flex items-end gap-4">
          <div>
            <h2 className="text-xl font-bold">Organisations</h2>
            <p className="text-sm text-muted">
              Pick an organisation to see its recruitment papers.
            </p>
          </div>
          <Link href="/papers" className="ml-auto text-sm font-semibold text-brand">
            View all papers →
          </Link>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(orgs ?? []).map((o) => (
            <Link
              key={o.slug}
              href={`/papers?org=${o.slug}`}
              className="bg-surface border border-line rounded-2xl p-5 hover:border-brand transition-colors"
            >
              <span className="font-semibold block">{o.name}</span>
              <span className="text-sm text-muted">{o.category}</span>
            </Link>
          ))}
        </div>
      </section>

      {openAccess ? (
      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="rounded-3xl border border-line bg-brand-soft/60 p-8 flex flex-wrap gap-8 items-center">
          <div className="flex-1 min-w-[260px]">
            <h2 className="text-2xl font-bold">Everything is free during the trial</h2>
            <p className="text-muted mt-2">
              Every paper, answer, rule position and model answer is free. Sign
              up free to take practice tests and read model answers. Tell us what works and what to fix.
            </p>
            <Link
              href="/feedback"
              className="inline-block mt-4 rounded-xl bg-brand text-white font-semibold px-5 py-2.5"
            >
              Send feedback
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 flex-1 min-w-[260px] text-sm font-semibold">
            {['Rule position on every MCQ', 'Practice tests with scoring',
              'Descriptive model answers', 'Concept search'].map((f) => (
              <li key={f} className="bg-surface border border-line rounded-xl p-4">
                {f}
              </li>
            ))}
          </ul>
        </div>
      </section>
      ) : (
      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="rounded-3xl border border-line bg-brand-soft/60 p-8 flex flex-wrap gap-8 items-center">
          <div className="flex-1 min-w-[260px]">
            <h2 className="text-2xl font-bold">RuleDesk Pass</h2>
            <p className="text-muted mt-2">
              Open every paper, and see the rule position and a similar worked
              example on each question.
            </p>
            <Link
              href="/pass"
              className="inline-block mt-4 rounded-xl bg-brand text-white font-semibold px-5 py-2.5"
            >
              See what is included
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 flex-1 min-w-[260px] text-sm font-semibold">
            {['Rule position on every MCQ', 'Similar worked examples',
              'Descriptive papers', 'Skill and trade tests'].map((f) => (
              <li key={f} className="bg-surface border border-line rounded-xl p-4">
                {f}
              </li>
            ))}
          </ul>
        </div>
      </section>
      )}
    </>
  );
}
