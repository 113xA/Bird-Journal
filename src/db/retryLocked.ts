/**
 * Web only in practice: an OPFS file can have one sync access handle at a time. Right after a
 * full-page navigation (the Google sign-in redirect), or while another tab hands the journal over
 * (`src/web/oneTab.web.ts`), the previous page's SQLite worker may still hold it for a moment, so opening fails with "Access Handles cannot be created...".
 * Safari reports the same lock as an InvalidStateError, "The object is in an invalid state."
 * Waiting and trying again is enough.
 */
const LOCKED =
  /access handles? cannot be created|NoModificationAllowedError|InvalidStateError|object is in an invalid state/i;

export function isLockedError(e: unknown): boolean {
  return LOCKED.test(e instanceof Error ? `${e.name} ${e.message}` : String(e));
}

export async function retryWhileLocked<T>(
  open: () => Promise<T>,
  { tries = 12, delayMs = 150, sleep = defaultSleep } = {},
): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await open();
    } catch (e) {
      if (i >= tries || !isLockedError(e)) throw e;
      await sleep(delayMs * i);
    }
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
