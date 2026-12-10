'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type OrderResponse = {
  keyId: string; orderId: string; amount: number; currency: string;
  description: string; prefill: { email: string; name: string };
  error?: string;
};

type CheckoutSuccess = {
  razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string;
};

type RazorpayInstance = { open: () => void; on: (ev: string, cb: (r: unknown) => void) => void };
type RazorpayCtor = new (options: Record<string, unknown>) => RazorpayInstance;

const CHECKOUT_JS = 'https://checkout.razorpay.com/v1/checkout.js';

/** Loads Razorpay's checkout script once, on the first click. */
function loadCheckout(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = CHECKOUT_JS;
    s.async = true;
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error('no Razorpay')));
    s.onerror = () => reject(new Error('script failed'));
    document.body.appendChild(s);
  });
}

const date = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Buy button for one plan. The server creates the order (and decides the
 * amount), Razorpay Checkout takes the payment, and the server checks it and
 * starts the plan. Card and UPI details never reach RuleDesk.
 */
export default function PlanBuyButton({
  planCode, label, signedIn, primary,
}: { planCode: string; label: string; signedIn: boolean; primary: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'bad' | 'muted'; text: string } | null>(null);

  async function buy() {
    if (!signedIn) {
      router.push('/login?next=/plans');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/payments/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planCode }),
      });
      const order = (await res.json()) as OrderResponse;
      if (!res.ok) {
        setMessage({ tone: 'bad', text: order.error ?? 'Could not start the payment.' });
        setBusy(false);
        return;
      }

      const Razorpay = await loadCheckout();
      const rzp = new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: 'RuleDesk',
        description: order.description,
        prefill: order.prefill,
        theme: { color: '#2155d6' },
        handler: (r: CheckoutSuccess) => { void confirm(r); },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.on('payment.failed', () => {
        setMessage({ tone: 'bad', text: 'The payment did not go through. If any money was taken, Razorpay sends it back on its own. You can try again.' });
      });
      rzp.open();
    } catch {
      setMessage({ tone: 'bad', text: 'Could not open the payment window. Check your connection and try again.' });
      setBusy(false);
    }
  }

  async function confirm(r: CheckoutSuccess) {
    setMessage({ tone: 'muted', text: 'Payment received. Starting your plan…' });
    try {
      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(r),
      });
      const data = await res.json();
      if (data.ok) {
        setMessage({
          tone: 'ok',
          text: data.expiresAt
            ? `Your plan is active until ${date(data.expiresAt)}.`
            : 'Your plan is active.',
        });
        router.refresh();
      } else if (data.pending) {
        setMessage({
          tone: 'muted',
          text: `Payment received (ID ${r.razorpay_payment_id}). Your plan will start in a few minutes; reload this page to see it.`,
        });
      } else {
        setMessage({ tone: 'bad', text: `${data.error ?? 'Something went wrong.'} Payment ID: ${r.razorpay_payment_id}` });
      }
    } catch {
      setMessage({
        tone: 'muted',
        text: `Payment received (ID ${r.razorpay_payment_id}). Your plan will start in a few minutes; reload this page to see it.`,
      });
    } finally {
      setBusy(false);
    }
  }

  const tone = message?.tone === 'ok' ? 'text-ok' : message?.tone === 'bad' ? 'text-bad' : 'text-muted';

  return (
    <div className="mt-6">
      <button type="button" onClick={buy} disabled={busy}
        className={`btn w-full ${primary ? 'btn-primary' : 'btn-outline'} ${busy ? 'opacity-60 cursor-wait' : ''}`}>
        {busy ? 'Please wait…' : label}
      </button>
      {message && <p className={`text-sm mt-2 ${tone}`} role="status">{message.text}</p>}
    </div>
  );
}
