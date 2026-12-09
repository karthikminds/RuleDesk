import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';
import { rpcFlag } from '@/lib/rpcFlag';

export const metadata = { title: 'RuleDesk Pass' };

export default async function PassPage() {
  const supabase = await createClient();

  // The Plans tab replaces this page once it is visible.
  if (await rpcFlag(supabase, 'plans_visible')) redirect('/plans');

  if (await isOpenAccess(supabase)) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="text-2xl sm:text-3xl">Everything is free during the trial</h1>
        <p className="text-muted mt-3">
          While RuleDesk is in its trial run, every paper, answer, rule position
          and model answer is free. Practice tests and model answers need a free account.
        </p>
        <div className="mt-6 flex gap-2">
          <Link href="/papers" className="btn btn-primary">
            Browse papers
          </Link>
          <Link href="/feedback" className="btn btn-outline">
            Send feedback
          </Link>
        </div>
      </div>
    );
  }

  const { data: plans } = await supabase
    .from('plans').select('*').eq('is_active', true).order('sort_order');

  const rupees = (paise: number) =>
    '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-2xl sm:text-3xl">RuleDesk Pass</h1>
      <p className="text-muted mt-2 max-w-2xl">
        A free account opens three objective papers. The Pass opens the whole
        repository and adds the rule position and a similar worked example to
        every question.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="card p-6">
          <h2 className="font-bold text-lg">Free</h2>
          <p className="text-3xl font-extrabold mt-2">₹0</p>
          <ul className="mt-4 text-sm text-muted list-disc pl-5 space-y-1">
            <li>3 objective papers</li>
            <li>Practice tests and scoring</li>
            <li>Short explanations</li>
            <li>Concept search</li>
          </ul>
          <Link href="/papers" className="btn btn-outline w-full mt-5">
            Browse papers
          </Link>
        </div>

        {(plans ?? []).map((plan) => (
          <div key={plan.code} className="card border-2 !border-brand p-6">
            <h2 className="font-bold text-lg">{plan.name}</h2>
            <p className="text-3xl font-extrabold mt-2">
              {rupees(plan.price_paise)}
              <span className="text-base font-normal text-muted">
                {' '}/ {plan.days >= 365 ? 'year' : 'month'}
              </span>
            </p>
            <ul className="mt-4 text-sm text-muted list-disc pl-5 space-y-1">
              <li>Every paper, including descriptive and skill tests</li>
              <li>Rule position on every MCQ</li>
              <li>Similar worked examples</li>
              <li>Unlimited practice tests</li>
            </ul>
            <button
              disabled
              className="btn btn-primary w-full mt-5 opacity-60 cursor-not-allowed"
            >
              Payments not live yet
            </button>
          </div>
        ))}
      </div>

      <p className="text-sm text-muted mt-6">
        Prices are provisional while payment setup is in progress. Nothing can be
        purchased yet, and no payment details are collected.
      </p>
    </div>
  );
}
