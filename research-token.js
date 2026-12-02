// Lab 6 research room · signed access tokens (Web Crypto, works in middleware and API).
// Token = base64url(JSON {e: email, x: expiry ms}) + "." + base64url(HMAC-SHA256). Secret: researchSecret().
const enc = new TextEncoder();
const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const RESEARCH_COOKIE = 'lab6_research';
export const RESEARCH_PATH = '/6/research';
export const RESEARCH_DAYS = 30;

// RESEARCH_SECRET if set; otherwise derived from the existing REDIS_PRIVACY_SEED (never a public constant).
export function researchSecret() {
  if ((process.env.RESEARCH_SECRET || '').length >= 32) return process.env.RESEARCH_SECRET;
  const seed = process.env.REDIS_PRIVACY_SEED || '';
  return seed.length >= 16 ? 'lab6-research:' + seed : '';
}

async function key() {
  const secret = researchSecret();
  if (!secret) throw new Error('research secret missing');
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signResearch(email, days = RESEARCH_DAYS) {
  const body = b64u(enc.encode(JSON.stringify({ e: String(email).toLowerCase(), x: Date.now() + days * 864e5 })));
  return body + '.' + b64u(new Uint8Array(await crypto.subtle.sign('HMAC', await key(), enc.encode(body))));
}

// Returns the email for a valid, unexpired token, else null.
export async function verifyResearch(token) {
  try {
    const [body, sig] = String(token || '').split('.');
    if (!body || !sig || token.length > 600) return null;
    if (!await crypto.subtle.verify('HMAC', await key(), unb64u(sig), enc.encode(body))) return null;
    const { e, x } = JSON.parse(new TextDecoder().decode(unb64u(body)));
    return typeof e === 'string' && Number(x) > Date.now() ? e : null;
  } catch { return null; }
}

export const researchCookie = token => `${RESEARCH_COOKIE}=${token}; Path=${RESEARCH_PATH}; Max-Age=${RESEARCH_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
