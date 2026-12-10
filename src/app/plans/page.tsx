import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isOpenAccess } from '@/lib/trial';
import { rpcFlag } from '@/lib/rpcFlag';
import Icon from '@/components/Icon';
import PlanBuyButton from '@/components/PlanBuyButton';
import { isLiveKey, razorpayConfig } from '@/lib/razorpay';

export const metadata = { title: 'Plans' };

type Plan = { code: string; name: string; price_paise: number; days: number };

const INCLUDED = [
  'Every question paper, including descriptive and skill tests',
  'Rule position and explanation on every MCQ',
  'Model answers for written papers',
  'Unlimited practice, topic-wise and mock tests',
  'Mistake notebook, revision and progress tracking',
];

const rupees = (v: number) => '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 0 });

/** ₹13, or ₹2.7 when under ₹10, so small amounts don't round away. */
const dayPrice = (v: number) =>
  '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: v >= 10 ? 0 : 1 });

/** "15 days", "30 days", "1 year". */
const length = (days: number) =>
  days >= 365 ? `${Math.round(days / 365)} year${days >= 730 ? 's' : ''}` : `${days} days`;

const date = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * The Plans tab. Prices come from public.plans. Hidden from visitors (admins
 * see a preview) until app_settings.plans_live is 'true'.
 *
 * Buy buttons (Razorpay) show only when the Razorpay secrets are set on the
 * Worker and payments_visible() is true: admins always, everyone else once
 * app_settings.payments_live is 'true'. Otherwise the buttons take no money.
 */
export default async function PlansPage() {
  const supabase = await createClient();
  if (!(await rpcFlag(supabase, 'plans_visible'))) notFound();

  const rzp = razorpayConfig();
  const [openAccess, { data }, canPay, { data: { user } }] = await Promise.all([
    isOpenAccess(supabase),
    supabase.from('plans').select('code, name, price_paise, days')
      .eq('is_active', true).gt('price_paise', 0).order('sort_order'),
    rzp ? rpcFlag(supabase, 'payments_visible') : Promise.resolve(false),
    supabase.auth.getUser(),
  ]);
  const plans = (data ?? []) as Plan[];
  const paymentsOn = Boolean(rzp && canPay);

  // Admin preview banner, and the signed-in user's current paid access.
  const [paymentsLive, { data: sub }] = await Promise.all([
    paymentsOn ? rpcFlag(supabase, 'payments_live') : Promise.resolve(false),
    user
      ? supabase.from('subscriptions').select('expires_at')
          .eq('user_id', user.id).eq('status', 'active')
          .gt('expires_at', new Date().toISOString())
          .order('expires_at', { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const accessUntil = (sub as { expires_at: string } | null)?.expires_at ?? null;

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

      {paymentsOn && !paymentsLive && (
        <div className="mt-6 rounded-xl border border-warn bg-warn-soft p-4 text-sm text-ink-2">
          <strong className="text-ink">Admin preview.</strong>{' '}
          Only admins see these buy buttons.{' '}
          {rzp && isLiveKey(rzp.keyId)
            ? 'Live keys are set: a payment here takes real money.'
            : 'Test mode: use Razorpay test cards or UPI; no real money moves.'}
        </div>
      )}

      {accessUntil && (
        <div className="mt-6 rounded-xl border border-brand-line bg-brand-soft p-4 text-sm text-ink-2">
          Your plan is active until <strong className="text-ink">{date(accessUntil)}</strong>.
          {paymentsOn && ' Buying another plan adds its days after that date.'}
        </div>
      )}

      {openAccess && (
        <div className="mt-6 rounded-xl border border-ok bg-ok-soft p-4 text-sm text-ink-2 flex gap-3 items-start">
          <span className="text-ok mt-0.5"><Icon name="check" size={20} /></span>
          <p>
            <strong className="text-ink">Everything is free during the trial run.</strong>{' '}
            You don’t need a plan right now. Paid plans start after the trial.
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
              {paymentsOn ? (
                <PlanBuyButton planCode={plan.code} signedIn={Boolean(user)} primary={isBest}
                  label={user ? `Buy ${length(plan.days)}` : 'Log in to buy'} />
              ) : (
                <button type="button" disabled
                  className={`btn w-full mt-6 cursor-not-allowed opacity-60 ${isBest ? 'btn-primary' : 'btn-outline'}`}>
                  {openAccess ? 'Free during the trial' : 'Payments open soon'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        <Link href="/papers" className="btn btn-primary">Start practising</Link>
        <Link href="/feedback" className="btn btn-ghost">Ask a question or send feedback</Link>
      </div>

      <p className="text-sm text-muted mt-6">
        {paymentsOn
          ? 'Payments are handled by Razorpay. RuleDesk never sees your card, UPI or bank details. A plan is a one-time payment and does not renew on its own.'
          : 'Payments aren’t open yet, so nothing can be bought on this page and no payment details are collected.'}
      </p>
    </div>
  );
}
