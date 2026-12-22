import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

import { DRIVE_SCOPE } from './drive';

/**
 * Android sign-in for the Drive backup, with the phone's own account picker. Google recognises the
 * app by its package name and signing key, which the owner registers as an Android OAuth client in
 * the same Google Cloud project as the web client. Its ID is not needed here.
 * The library's Expo plugin is left out on purpose: it is for Firebase and iOS.
 */
export const driveConfigured = Platform.OS === 'android';
export const OAUTH_PATH = '/oauth';

if (driveConfigured) GoogleSignin.configure({ scopes: [DRIVE_SCOPE] });

/** A token lasts an hour. */
const TOKEN_MS = 50 * 60_000;
let held: { token: string; at: number } | null = null;
let asking: Promise<string | null> | null = null;
/** The user refused when Google asked again. */
let lost = false;

export const driveLinked = (): boolean => driveConfigured && GoogleSignin.hasPreviousSignIn();
export const driveLost = (): boolean => lost;

/** Asks for the account. False when the user closed the question. */
export async function signInToDrive(): Promise<boolean> {
  await GoogleSignin.hasPlayServices();
  const answer = await GoogleSignin.signIn();
  if (answer.type !== 'success') return false;
  if (!answer.data.scopes.includes(DRIVE_SCOPE)) {
    await GoogleSignin.signOut();
    throw new Error('Drive access was not given');
  }
  held = null;
  lost = false;
  return true;
}

/** A usable access token, or null when the user must sign in. Rejects without a connection. */
export async function driveToken(now = Date.now()): Promise<string | null> {
  if (lost || !driveLinked()) return null;
  if (held && now - held.at < TOKEN_MS) return held.token;
  asking ??= freshToken().finally(() => {
    asking = null;
  });
  return asking;
}

async function freshToken(): Promise<string | null> {
  try {
    // The phone keeps tokens, also some that have run out: the kept one is dropped first.
    await GoogleSignin.clearCachedAccessToken((await GoogleSignin.getTokens()).accessToken);
    const { accessToken } = await GoogleSignin.getTokens();
    held = { token: accessToken, at: Date.now() };
    return accessToken;
  } catch (e) {
    if (!(e instanceof Error) || !e.message.includes('user-rejected')) throw e;
    lost = true; // or Google's question would come back every minute
    return null;
  }
}

export function signOutOfDrive(): void {
  held = null;
}

/** Stops saving to Drive. The copy that is there stays. */
export function unlinkDrive(): void {
  held = null;
  lost = false;
  GoogleSignin.signOut().catch((e: unknown) => console.warn('Signing out of Google failed', e));
}

// Only the web leaves the app to sign in, and renews its session that way.
export const completeSignIn = (_hash: string): boolean => false;
export async function renewDrive(): Promise<void> {}
export async function rememberAccount(_token: string): Promise<void> {}
export const renewedFrom = (): string | null => null;
