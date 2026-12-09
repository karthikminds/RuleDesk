import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';
import { rpcFlag } from '@/lib/rpcFlag';
import Icon from '@/components/Icon';

export const metadata = { title: 'Plans' };

type Plan = { code: string; name: string; price_paise: number; days: number };

const INCLUDED = [
  'Every question paper, including descriptive and skill tests',
  'Rule position and explanation on every MCQ',
  'Model answers for written papers',
  'Unlimited practice, topic-wise and custom tests',
  'Mistake notebook, revision and progress tracking',
];

const rupees = (v: number) => '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 0 });

/** ₹13, or ₹2.7 when under ₹10, so small amounts don't round away. */
const dayPrice = (v: number) =>
  '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: v >= 10 ? 0 : 1 });

/** "15 days", "30 days", "1 year". */
const length = (days: number) =>
  days >= 365 ? `${Math.round(days / 365)} year${days >= 730 ? 's' : ''}` : `${days} days`;

/**
 * The Plans tab. Prices come from public.plans. Payments are not connected
 * yet, so the buttons don't take money: during the trial everything is free,
 * and after it the buttons say payments are coming. Hidden from visitors
 * (admins see a preview) until app_settings.plans_live is 'true'.
 */
export default async function PlansPage() {
  const supabase = await createClient();
  if (!(await rpcFlag(supabase, 'plans_visible'))) notFound();

  const [openAccess, { data }] = await Promise.all([
    isOpenAccess(supabase),
    supabase.from('plans').select('code, name, price_paise, days')
      .eq('is_active', true).gt('price_paise', 0).order('sort_order'),
  ]);
  const plans = (data ?? []) as Plan[];

  // The plan with the lowest price per day is marked as the best value.
  const perDay = (p: Plan) => p.price_paise / 100 / p.days;
  const best = plans.length > 1
    ? plans.reduce((a, b) => (perDay(b) < perDay(a) ? b : a)).code
    : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl sm:text-3xl">Plans</h1>
      <p className="text-muted mt-2 max-w-2xl">
        One plan opens all of RuleDesk for as long as you choose. Pick the length
        that matches your exam date.
      </p>

      {openAccess && (
        <div className="mt-6 rounded-xl border border-ok bg-ok-soft p-4 text-sm text-ink-2 flex gap-3 items-start">
          <span className="text-ok mt-0.5"><Icon name="check" size={20} /></span>
          <p>
            <strong className="text-ink">Everything is free during the trial run.</strong>{' '}
            You don’t need a plan right now. Paid plans start after the trial, and
            we’ll announce it on the site before they do.
          </p>
        </div>
      )}

      <div className="mt-8 grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => {
          const isBest = plan.code === best;
          return (
            <div key={plan.code}
              className={`card relative flex flex-col p-6 ${isBest ? 'border-2 !border-brand' : ''}`}>
              {isBest && (
                <span className="absolute -top-3 left-6 rounded-full bg-brand px-3 py-0.5 text-xs font-semibold text-white">
                  Best value
                </span>
              )}
              <h2 className="font-bold text-lg">{length(plan.days)}</h2>
              <p className="text-3xl font-extrabold mt-2">{rupees(plan.price_paise / 100)}</p>
              <p className="text-sm text-muted mt-1">
                About {dayPrice(perDay(plan))} a day
              </p>
              <ul className="mt-5 text-sm text-ink-2 space-y-2 flex-1">
                {INCLUDED.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="text-ok shrink-0 mt-0.5"><Icon name="check" size={16} /></span>
                    {item}
                  </li>
                ))}
              </ul>
              <button type="button" disabled
                className={`btn w-full mt-6 cursor-not-allowed opacity-60 ${isBest ? 'btn-primary' : 'btn-outline'}`}>
                {openAccess ? 'Free during the trial' : 'Payments open soon'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        <Link href="/papers" className="btn btn-primary">Start practising</Link>
        <Link href="/feedback" className="btn btn-ghost">Ask a question or send feedback</Link>
      </div>

      <p className="text-sm text-muted mt-6">
        Payments aren’t open yet, so nothing can be bought on this page and no
        payment details are collected.
      </p>
    </div>
  );
}
