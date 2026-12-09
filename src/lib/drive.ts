/**
 * Server-only reader for the question paper PDFs kept in Google Drive.
 *
 * The Drive files stay private. A Google Cloud service account that has been
 * given Viewer access to the "Question Papers" folder reads them for the site,
 * so the file never needs a public link and no Drive address reaches the
 * visitor's browser.
 *
 * Setup: GOOGLE_SERVICE_ACCOUNT_KEY is a Worker secret holding the service
 * account's JSON key (the whole file, as downloaded from Google Cloud).
 * Never import this into a client component.
 */

type ServiceAccount = { client_email: string; private_key: string };

let cached: { token: string; expires: number } | null = null;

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

/** True when the Worker has the service account key it needs. */
export function driveConfigured(): boolean {
  return serviceAccount() !== null;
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

/** A short-lived read-only Drive token for the service account. */
async function accessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.expires - 60 > now) return cached.token;

  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/drive.readonly',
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
  const assertion = `${header}.${claims}.${base64url(signature)}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!res.ok) throw new Error(`Google token request failed (${res.status})`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: json.access_token, expires: now + (json.expires_in ?? 3600) };
  return json.access_token;
}

/**
 * Opens a Drive file's contents. Returns null when the site isn't set up yet
 * or Drive refuses (for example the folder isn't shared with the service
 * account), so the caller can show a plain message.
 */
export async function openDriveFile(fileId: string): Promise<Response | null> {
  if (!/^[A-Za-z0-9_-]{10,}$/.test(fileId)) return null;
  const sa = serviceAccount();
  if (!sa) return null;

  const token = await accessToken(sa);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok || !res.body) {
    if (res.status === 401) cached = null;
    console.error(`Drive download failed for ${fileId}: ${res.status}`);
    return null;
  }
  return res;
}
