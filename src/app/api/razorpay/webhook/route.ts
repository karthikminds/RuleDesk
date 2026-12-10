import { NextResponse } from 'next/server';
import { webhookSignatureOk } from '@/lib/razorpay';
import { markPaid } from '@/lib/payments';
import { createAdminClient } from '@/lib/supabase/server';

type PaymentEntity = {
  id: string; order_id: string | null; amount: number; currency: string; status: string;
  error_description?: string | null;
};

/**
 * Razorpay webhook. Set it up in the Razorpay Dashboard with the URL
 * https://ruledesk.in/api/razorpay/webhook and the events payment.captured,
 * order.paid and payment.failed. The body's signature is checked with
 * RAZORPAY_WEBHOOK_SECRET before anything is read from it.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!(await webhookSignatureOk(raw, request.headers.get('x-razorpay-signature')))) {
    return NextResponse.json({ error: 'bad signature' }, { status: 400 });
  }

  let event: { event?: string; payload?: { payment?: { entity?: PaymentEntity } } };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'bad body' }, { status: 400 });
  }

  const payment = event.payload?.payment?.entity;
  if (!payment?.order_id) return NextResponse.json({ ok: true, ignored: true });

  try {
    if ((event.event === 'payment.captured' || event.event === 'order.paid')
        && payment.status === 'captured') {
      const res = await markPaid(payment.order_id, payment.id, payment.amount, payment.currency);
      if (!res.ok && res.reason !== 'unknown_order') console.error('webhook', payment.order_id, res.reason);
      return NextResponse.json({ ok: true });
    }
    if (event.event === 'payment.failed') {
      await createAdminClient().rpc('razorpay_mark_failed', {
        p_order_id: payment.order_id,
        p_reason: payment.error_description ?? 'payment failed',
      });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    // A 5xx makes Razorpay retry later.
    console.error('webhook', e);
    return NextResponse.json({ error: 'try again' }, { status: 500 });
  }
}
