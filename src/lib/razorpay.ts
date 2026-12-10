/**
 * Server-only helpers for Razorpay. Never import this into a client component:
 * it reads the key secret.
 *
 * Worker secrets it needs (Cloudflare > Workers > ruledesk > Settings >
 * Variables and Secrets):
 *   RAZORPAY_KEY_ID           rzp_test_... while testing, rzp_live_... after
 *   RAZORPAY_KEY_SECRET
 *   RAZORPAY_WEBHOOK_SECRET   the secret typed when the webhook was created
 *   SUPABASE_SERVICE_ROLE_KEY lets the webhook start a plan with no user signed in
 */

const API = 'https://api.razorpay.com/v1';

export type RazorpayConfig = { keyId: string; keySecret: string };

/** The keys, or null while any of the four secrets is missing. */
export function razorpayConfig(): RazorpayConfig | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return null;
  if (!process.env.RAZORPAY_WEBHOOK_SECRET?.trim()) return null;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return null;
  return { keyId, keySecret };
}

export const isLiveKey = (keyId: string) => keyId.startsWith('rzp_live_');

function authHeader(cfg: RazorpayConfig) {
  return 'Basic ' + btoa(`${cfg.keyId}:${cfg.keySecret}`);
}

async function call<T>(cfg: RazorpayConfig, path: string, init?: { method?: string; body?: unknown }) {
  const res = await fetch(API + path, {
    method: init?.method ?? 'GET',
    headers: {
      Authorization: authHeader(cfg),
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: { description?: string } })?.error?.description;
    throw new Error(`Razorpay ${res.status}: ${msg ?? 'request failed'}`);
  }
  return data as T;
}

export type RazorpayOrder = { id: string; amount: number; currency: string; status: string };
export type RazorpayPayment = {
  id: string; order_id: string; amount: number; currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
};

export function createOrder(
  cfg: RazorpayConfig,
  input: { amount: number; receipt: string; notes: Record<string, string> },
) {
  return call<RazorpayOrder>(cfg, '/orders', {
    method: 'POST',
    body: { amount: input.amount, currency: 'INR', receipt: input.receipt, notes: input.notes },
  });
}

export function fetchPayment(cfg: RazorpayConfig, paymentId: string) {
  return call<RazorpayPayment>(cfg, `/payments/${encodeURIComponent(paymentId)}`);
}

/** Captures an authorised payment, for accounts where auto-capture is off. */
export function capturePayment(cfg: RazorpayConfig, paymentId: string, amount: number) {
  return call<RazorpayPayment>(cfg, `/payments/${encodeURIComponent(paymentId)}/capture`, {
    method: 'POST',
    body: { amount, currency: 'INR' },
  });
}

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Compares two strings in time that doesn't depend on where they differ. */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The signature Checkout returns: HMAC(order_id|payment_id, key secret). */
export async function checkoutSignatureOk(
  cfg: RazorpayConfig, orderId: string, paymentId: string, signature: string,
) {
  const expected = await hmacHex(cfg.keySecret, `${orderId}|${paymentId}`);
  return safeEqual(expected, signature.toLowerCase());
}

/** The X-Razorpay-Signature header on a webhook: HMAC(raw body, webhook secret). */
export async function webhookSignatureOk(rawBody: string, signature: string | null) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret || !signature) return false;
  const expected = await hmacHex(secret, rawBody);
  return safeEqual(expected, signature.toLowerCase());
}
