import { createAdminClient } from '@/lib/supabase/server';
import { capturePayment, fetchPayment, type RazorpayConfig } from '@/lib/razorpay';

export type FinishResult =
  | { ok: true; expiresAt: string | null }
  | { ok: false; pending?: boolean; reason: string };

/**
 * Asks Razorpay for the payment itself (never trusts what the browser sent
 * about it), captures it if it is only authorised, and then starts the plan.
 * razorpay_mark_paid checks the amount against the order we stored and does
 * nothing if the order was already paid, so this is safe to run twice.
 */
export async function finishPayment(
  cfg: RazorpayConfig, orderId: string, paymentId: string,
): Promise<FinishResult> {
  let payment = await fetchPayment(cfg, paymentId);
  if (payment.order_id !== orderId) return { ok: false, reason: 'order_mismatch' };

  if (payment.status === 'authorized') {
    const admin = createAdminClient();
    const { data: row } = await admin.from('payments')
      .select('amount_paise').eq('razorpay_order_id', orderId).maybeSingle();
    if (!row || row.amount_paise !== payment.amount) {
      return { ok: false, reason: 'amount_mismatch' };
    }
    payment = await capturePayment(cfg, paymentId, payment.amount);
  }

  if (payment.status !== 'captured') {
    return { ok: false, pending: payment.status === 'created', reason: `status_${payment.status}` };
  }
  return markPaid(orderId, paymentId, payment.amount, payment.currency);
}

/** Starts the plan for an order Razorpay has confirmed as captured. */
export async function markPaid(
  orderId: string, paymentId: string, amount: number, currency: string,
): Promise<FinishResult> {
  if (currency !== 'INR') return { ok: false, reason: 'currency_mismatch' };
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('razorpay_mark_paid', {
    p_order_id: orderId, p_payment_id: paymentId, p_amount: amount,
  });
  if (error) throw new Error(error.message);
  const res = data as { ok: boolean; reason?: string; expires_at?: string | null };
  return res.ok
    ? { ok: true, expiresAt: res.expires_at ?? null }
    : { ok: false, reason: res.reason ?? 'not_activated' };
}
