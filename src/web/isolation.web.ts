const RELOAD_FLAG = 'bj-isolation-reload';

/**
 * Registers the service worker and, if the page is not yet cross-origin isolated,
 * reloads once under its control (it adds the COOP/COEP headers). Never loops.
 */
export async function ensureIsolated(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  let reg: ServiceWorkerRegistration;
  try {
    reg = await navigator.serviceWorker.register('/sw.js');
  } catch (e) {
    // Some embedded browsers refuse service workers. The host's own headers may still isolate
    // the page (Vercel sends them): then the app runs, only without the offline cache.
    if (self.crossOriginIsolated) {
      console.warn('Service worker unavailable; running without the offline cache.', e);
      return;
    }
    throw e;
  }
  if (self.crossOriginIsolated) {
    sessionStorage.removeItem(RELOAD_FLAG);
    return;
  }
  if (sessionStorage.getItem(RELOAD_FLAG)) return; // already tried: let the caller report the error
  sessionStorage.setItem(RELOAD_FLAG, '1');
  await navigator.serviceWorker.ready;
  // An older active worker may not isolate this browser: reload under the newest one.
  await reg.update().catch(() => undefined);
  const next = reg.installing ?? reg.waiting;
  if (next) {
    await new Promise<void>((resolve) => {
      const settled = () => {
        if (next.state === 'activated' || next.state === 'redundant') resolve();
      };
      next.addEventListener('statechange', settled);
      settled();
    });
  }
  location.reload();
  await new Promise<never>(() => {}); // the page is going away
}
