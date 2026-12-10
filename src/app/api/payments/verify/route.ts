import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { checkoutSignatureOk, razorpayConfig } from '@/lib/razorpay';
import { finishPayment } from '@/lib/payments';

/**
 * Called by the checkout handler after a successful payment. Checks the
 * signature, then confirms the payment with Razorpay and starts the plan.
 * The webhook does the same work, so a closed tab never loses a payment.
 */
export async function POST(request: Request) {
  const cfg = razorpayConfig();
  if (!cfg) return NextResponse.json({ error: 'Payments are not set up yet.' }, { status: 503 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const orderId = String(body?.razorpay_order_id ?? '');
  const paymentId = String(body?.razorpay_payment_id ?? '');
  const signature = String(body?.razorpay_signature ?? '');
  if (!orderId || !paymentId || !signature) {
    return NextResponse.json({ error: 'Payment details are missing.' }, { status: 400 });
  }
  if (!(await checkoutSignatureOk(cfg, orderId, paymentId, signature))) {
    return NextResponse.json({ error: 'This payment could not be verified.' }, { status: 400 });
  }

  // The order must belong to the person asking (RLS shows only their own).
  const { data: row } = await supabase.from('payments')
    .select('id').eq('razorpay_order_id', orderId).maybeSingle();
  if (!row) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  try {
    const res = await finishPayment(cfg, orderId, paymentId);
    if (res.ok) return NextResponse.json({ ok: true, expiresAt: res.expiresAt });
    if (res.pending) return NextResponse.json({ ok: false, pending: true });
    console.error('payments/verify', orderId, res.reason);
    return NextResponse.json({ error: 'The payment went through but the plan did not start. We will fix it; please write to us with your payment ID.' }, { status: 409 });
  } catch (e) {
    console.error('payments/verify', e);
    return NextResponse.json({ ok: false, pending: true });
  }
}
