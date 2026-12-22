import { releaseJournal } from '@/web/oneTab';

import { DRIVE_SCOPE } from './drive';

/**
 * Web sign-in for the Drive backup: OAuth implicit flow by full-page redirect.
 * A popup cannot report back here, because the page is cross-origin isolated (COOP).
 * The token lives in sessionStorage only and expires after about an hour.
 */

/** Public OAuth client ID (Google Cloud project bird-journal-517909); not a secret. */
const CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ??
  '121258920366-qomjqopshlv0agu8aqocmte3fgvpoofs.apps.googleusercontent.com';
const STATE_KEY = 'bj-oauth-state';
const TOKEN_KEY = 'bj-oauth-token';
export const OAUTH_PATH = '/oauth';

export const driveConfigured = CLIENT_ID.length > 0;

interface StoredToken {
  token: string;
  expiresAt: number;
}

/** Leaves the app for Google's consent page; it comes back to OAUTH_PATH. */
export async function signInToDrive(): Promise<void> {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const state = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem(STATE_KEY, state);
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: `${location.origin}${OAUTH_PATH}`,
    response_type: 'token',
    scope: DRIVE_SCOPE,
    include_granted_scopes: 'true',
    state,
  });
  releaseJournal();
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

/** Reads the redirect fragment. Returns false when it is missing, forged or an error. */
export function completeSignIn(hash: string, now = Date.now()): boolean {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const expected = sessionStorage.getItem(STATE_KEY);
  sessionStorage.removeItem(STATE_KEY);
  const token = p.get('access_token');
  if (!expected || p.get('state') !== expected || !token) return false;
  if (!(p.get('scope') ?? '').split(' ').includes(DRIVE_SCOPE)) return false;
  const seconds = Number(p.get('expires_in') ?? '3600');
  const stored: StoredToken = { token, expiresAt: now + (seconds - 60) * 1000 };
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify(stored));
  return true;
}

/** A usable access token, or null when the user must sign in again. */
export async function driveToken(now = Date.now()): Promise<string | null> {
  const raw = sessionStorage.getItem(TOKEN_KEY);
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as StoredToken;
    return t.expiresAt > now ? t.token : null;
  } catch {
    return null;
  }
}

export function signOutOfDrive(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}
