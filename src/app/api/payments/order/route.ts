import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { rpcFlag } from '@/lib/rpcFlag';
import { createOrder, isLiveKey, razorpayConfig } from '@/lib/razorpay';

/**
 * Creates a Razorpay order for one plan. The amount comes from public.plans,
 * never from the browser. Only signed-in users who can see the buy buttons
 * (admins, or everyone once payments_live is 'true') get an order.
 */
export async function POST(request: Request) {
  const cfg = razorpayConfig();
  if (!cfg) return NextResponse.json({ error: 'Payments are not set up yet.' }, { status: 503 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 });
  if (!(await rpcFlag(supabase, 'payments_visible'))) {
    return NextResponse.json({ error: 'Payments are not open yet.' }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const planCode = typeof body?.plan === 'string' ? body.plan : '';

  const { data: plan } = await supabase.from('plans')
    .select('code, name, price_paise, days')
    .eq('code', planCode).eq('is_active', true).gt('price_paise', 0).maybeSingle();
  if (!plan) return NextResponse.json({ error: 'That plan is not available.' }, { status: 400 });

  try {
    const order = await createOrder(cfg, {
      amount: plan.price_paise,
      receipt: `rd_${Date.now().toString(36)}_${user.id.slice(0, 8)}`,
      notes: { user_id: user.id, plan_code: plan.code },
    });

    const admin = createAdminClient();
    const { error } = await admin.from('payments').insert({
      user_id: user.id,
      plan_code: plan.code,
      amount_paise: plan.price_paise,
      currency: 'INR',
      razorpay_order_id: order.id,
      live_mode: isLiveKey(cfg.keyId),
    });
    if (error) throw new Error(error.message);

    const { data: profile } = await supabase.from('profiles')
      .select('full_name').eq('id', user.id).maybeSingle();

    return NextResponse.json({
      keyId: cfg.keyId,
      orderId: order.id,
      amount: plan.price_paise,
      currency: 'INR',
      description: plan.name,
      prefill: { email: user.email ?? '', name: profile?.full_name ?? '' },
    });
  } catch (e) {
    console.error('payments/order', e);
    return NextResponse.json({ error: 'Could not start the payment. Please try again.' }, { status: 502 });
  }
}
