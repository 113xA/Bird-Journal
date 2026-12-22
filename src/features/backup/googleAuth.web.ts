import { releaseJournal } from '@/web/oneTab';

import { DRIVE_SCOPE } from './drive';

/**
 * Web sign-in for the Drive backup: OAuth implicit flow by full-page redirect.
 * A popup cannot report back here, because the page is cross-origin isolated (COOP).
 * A token lasts about an hour. After that Google gives a new one without asking, also by redirect,
 * so the app fetches it while it opens. The token reaches the app's own backup folder and no more.
 */

/** Public OAuth client ID (Google Cloud project bird-journal-517909); not a secret. */
const CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ??
  '121258920366-qomjqopshlv0agu8aqocmte3fgvpoofs.apps.googleusercontent.com';
const STATE_KEY = 'bj-oauth-state';
const TOKEN_KEY = 'bj-oauth-token';
const LINK_KEY = 'bj-drive';
const BACK_KEY = 'bj-oauth-back';
const TRIED_KEY = 'bj-oauth-tried';
/** Google is not asked again sooner than this when a renewal did not work. */
const RETRY_MS = 10 * 60_000;
export const OAUTH_PATH = '/oauth';

export const driveConfigured = CLIENT_ID.length > 0;

interface StoredToken {
  token: string;
  expiresAt: number;
}

/** Kept once the user has connected Drive. */
interface Link {
  /** Tells Google which account to renew. */
  email: string | null;
  /** Google wants the user to sign in again. */
  lost: boolean;
}
function readLink(): Link | null {
  try {
    return JSON.parse(localStorage.getItem(LINK_KEY) ?? 'null') as Link | null;
  } catch {
    return null;
  }
}
const writeLink = (link: Link) => localStorage.setItem(LINK_KEY, JSON.stringify(link));

/** The user has connected Drive: the journal is saved there by itself. */
export const driveLinked = (): boolean => readLink() != null;

/** Google wants the user to sign in again before anything more is saved. */
export const driveLost = (): boolean => readLink()?.lost ?? false;

/** Stops saving to Drive. The copy that is there stays. */
export function unlinkDrive(): void {
  localStorage.removeItem(LINK_KEY);
  signOutOfDrive();
}

/** Leaves the app for Google; it comes back to OAUTH_PATH. */
function leave(extra: Record<string, string>): void {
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
    ...extra,
  });
  releaseJournal();
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

/** Goes to Google's consent page. False: it is not done yet when this returns. */
export async function signInToDrive(): Promise<boolean> {
  sessionStorage.removeItem(BACK_KEY);
  leave({});
  return false;
}

/** Whether Google answers: leaving without a connection would end on the browser's error page. */
async function reachable(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    await fetch('https://www.googleapis.com/discovery/v1/apis/drive/v3/rest?fields=id', {
      signal: AbortSignal.timeout(2500),
      cache: 'no-store',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Gets a new token without asking the user, when Drive is connected and the last token has run out.
 * The page leaves and comes back to where it was; it then never resolves. Not from a form, whose
 * contents would be lost.
 */
export async function renewDrive(): Promise<void> {
  const link = readLink();
  if (!link || link.lost || inUse()) return;
  if (await driveToken()) return;
  if (Date.now() - Number(sessionStorage.getItem(TRIED_KEY) ?? 0) < RETRY_MS) return;
  if (!(await reachable()) || inUse()) return;
  sessionStorage.setItem(TRIED_KEY, String(Date.now()));
  sessionStorage.setItem(BACK_KEY, location.pathname + location.search);
  leave({ prompt: 'none', ...(link.email ? { login_hint: link.email } : {}) });
  await new Promise<never>(() => {});
}
const RENEW_FROM: ReadonlySet<string> = new Set(['/', '/journal', '/map', '/stats', '/settings']);

/** Something is being filled in, and leaving the page would lose it. */
const inUse = (): boolean =>
  !RENEW_FROM.has(location.pathname) ||
  document.querySelector('.sky-page.over, input:focus, textarea:focus') != null;

/** The page a silent renewal started from; null after a sign-in by the user. */
export function renewedFrom(): string | null {
  const back = sessionStorage.getItem(BACK_KEY);
  sessionStorage.removeItem(BACK_KEY);
  return back;
}

/** Notes whose Drive it is, for the next renewal. Without it Google may have to ask. */
export async function rememberAccount(token: string): Promise<void> {
  const link = readLink();
  if (!link || link.email) return;
  try {
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const { user } = (await res.json()) as { user?: { emailAddress?: string } };
    // The user may have stopped it meanwhile.
    if (user?.emailAddress && readLink()) writeLink({ ...link, email: user.emailAddress });
  } catch {
    // Only a hint.
  }
}

/** Reads the redirect fragment. Returns false when it is missing, forged or an error. */
export function completeSignIn(hash: string, now = Date.now()): boolean {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const expected = sessionStorage.getItem(STATE_KEY);
  sessionStorage.removeItem(STATE_KEY);
  const token = p.get('access_token');
  const link = readLink();
  // Google cannot renew by itself any more: do not ask again until the user connects.
  if (link && expected && p.get('state') === expected && p.has('error'))
    writeLink({ ...link, lost: true });
  if (!expected || p.get('state') !== expected || !token) return false;
  if (!(p.get('scope') ?? '').split(' ').includes(DRIVE_SCOPE)) return false;
  const seconds = Number(p.get('expires_in') ?? '3600');
  const stored: StoredToken = { token, expiresAt: now + (seconds - 60) * 1000 };
  localStorage.setItem(TOKEN_KEY, JSON.stringify(stored));
  // Connecting by hand may be with another account.
  const renewed = sessionStorage.getItem(BACK_KEY) != null;
  writeLink({ email: renewed ? (link?.email ?? null) : null, lost: false });
  return true;
}

/** A usable access token, or null when the user must sign in again. */
export async function driveToken(now = Date.now()): Promise<string | null> {
  const raw = localStorage.getItem(TOKEN_KEY);
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as StoredToken;
    return t.expiresAt > now ? t.token : null;
  } catch {
    return null;
  }
}

export function signOutOfDrive(): void {
  localStorage.removeItem(TOKEN_KEY);
}
