/**
 * Native Drive sign-in is not wired yet: it needs the owner's Android OAuth client
 * (see DECISIONS.md, "Backup"). Until then the Drive section stays hidden on native.
 */

export const OAUTH_PATH = '/oauth';
export const driveConfigured = false;

export async function signInToDrive(): Promise<void> {
  throw new Error('Drive sign-in is not configured on this platform');
}

export function completeSignIn(_hash: string): boolean {
  return false;
}

export async function driveToken(): Promise<string | null> {
  return null;
}

export function signOutOfDrive(): void {}
