/**
 * Server-only access tokens for Google's APIs, made with the site's service
 * account (Worker secret GOOGLE_SERVICE_ACCOUNT_KEY, the same one the paper
 * viewer uses for Drive). A token only works where Google has given that
 * account access, such as a Viewer seat in Analytics or Search Console.
 * Never import this into a client component.
 */

type ServiceAccount = { client_email: string; private_key: string };

const tokens = new Map<string, { token: string; expires: number }>();

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw) as Partial<ServiceAccount>;
    if (!sa.client_email || !sa.private_key) return null;
    return { client_email: sa.client_email, private_key: sa.private_key };
  } catch {
    return null;
  }
}

/** The service account's email address, shown in admin so it can be given access. */
export function serviceAccountEmail(): string | null {
  return serviceAccount()?.client_email ?? null;
}

function base64url(bytes: Uint8Array | string): string {
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  const bin = Array.from(data, (b) => String.fromCharCode(b)).join('');
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToDer(pem: string): ArrayBuffer {
  const body = pem
    .replace(/-----BEGIN [^-]+-----/, '')
    .replace(/-----END [^-]+-----/, '')
    .replace(/\s+/g, '');
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** A short-lived token for the given scope, or null when no key is set. */
export async function googleToken(scope: string): Promise<string | null> {
  const sa = serviceAccount();
  if (!sa) return null;
  const now = Math.floor(Date.now() / 1000);
  const hit = tokens.get(scope);
  if (hit && hit.expires - 60 > now) return hit.token;

  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(JSON.stringify({
    iss: sa.client_email,
    scope,
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`)),
  );
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${base64url(signature)}`,
    }),
  });
  if (!res.ok) throw new Error(`Google token request failed (${res.status})`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  tokens.set(scope, { token: json.access_token, expires: now + (json.expires_in ?? 3600) });
  return json.access_token;
}

export type GoogleProblem = {
  /** not_setup: no key; api_off: API not turned on in Google Cloud; no_access: account not added; error: anything else */
  kind: 'not_setup' | 'api_off' | 'no_access' | 'error';
  detail: string;
};

/** Turns a failed Google API answer into a plain reason for the admin page. */
export async function problemFrom(res: Response): Promise<GoogleProblem> {
  let message = '';
  try {
    const body = (await res.json()) as { error?: { message?: string; status?: string } };
    message = body.error?.message ?? '';
  } catch {
    // not JSON
  }
  const m = message.toLowerCase();
  if (res.status === 403 && (m.includes('has not been used') || m.includes('is disabled') || m.includes('service_disabled'))) {
    return { kind: 'api_off', detail: message.slice(0, 300) };
  }
  if (res.status === 403 || res.status === 401) {
    return { kind: 'no_access', detail: message.slice(0, 300) };
  }
  return { kind: 'error', detail: `${res.status} ${message}`.slice(0, 300) };
}
