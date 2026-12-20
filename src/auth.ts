import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Env, SessionUser } from './types';

const COOKIE_NAME = 'elorae_session';

async function hmacSign(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function hashPhrase(phrase: string): Promise<string> {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(phrase.trim().toLowerCase()));
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function createSessionCookie(c: Context<{ Bindings: Env }>, user: SessionUser): Promise<void> {
  const secret = c.env.SESSION_SECRET || 'elorae-dev-preview-secret';
  const payload = btoa(JSON.stringify({ ...user, iat: Date.now() }));
  const sig = await hmacSign(payload, secret);
  setCookie(c, COOKIE_NAME, `${payload}.${sig}`, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30 // 30 days
  });
}

export function clearSessionCookie(c: Context<{ Bindings: Env }>): void {
  deleteCookie(c, COOKIE_NAME, { path: '/' });
}

export async function getSessionUser(c: Context<{ Bindings: Env }>): Promise<SessionUser | null> {
  const raw = getCookie(c, COOKIE_NAME);
  if (!raw || !raw.includes('.')) return null;
  const [payload, sig] = raw.split('.');
  const secret = c.env.SESSION_SECRET || 'elorae-dev-preview-secret';
  const expected = await hmacSign(payload, secret);
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(atob(payload)) as SessionUser;
    if (!parsed.username || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function canView(
  user: SessionUser | null,
  visibility: string,
  owner: string,
  allowedPlayersJson = '[]'
): boolean {
  if (visibility === 'public') return true;
  if (!user || user.role === 'guest') return false;
  if (user.role === 'admin') return true;
  if (owner && user.username === owner) return true;
  try {
    const allowed = JSON.parse(allowedPlayersJson) as string[];
    if (Array.isArray(allowed) && allowed.includes(user.username)) return true;
  } catch {}
  return false;
}
