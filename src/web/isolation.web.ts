const RELOAD_FLAG = 'bj-isolation-reload';

/**
 * Registers the service worker and, if the page is not yet cross-origin isolated,
 * reloads once under its control (it adds the COOP/COEP headers). Never loops.
 */
export async function ensureIsolated(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  await navigator.serviceWorker.register('/sw.js');
  if (self.crossOriginIsolated) {
    sessionStorage.removeItem(RELOAD_FLAG);
    return;
  }
  if (sessionStorage.getItem(RELOAD_FLAG)) return; // already tried: let the caller report the error
  sessionStorage.setItem(RELOAD_FLAG, '1');
  await navigator.serviceWorker.ready;
  location.reload();
  await new Promise<never>(() => {}); // the page is going away
}
