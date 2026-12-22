const LOCK = 'bj-journal';
const PARKED = 'bj-parked';

/** Every worker of this page. expo-sqlite has no way to close its own, and it holds the journal file. */
const workers = new Set<Worker>();
globalThis.Worker = class extends Worker {
  constructor(url: string | URL, options?: WorkerOptions) {
    super(url, options);
    workers.add(this);
  }
  override terminate() {
    workers.delete(this);
    super.terminate();
  }
};

/**
 * This page was reloaded because the app was opened in another tab. It leaves the journal alone
 * until asked. Read once, so a reload by hand opens the app as usual. Only a reload counts: coming
 * back from the Google sign-in is a new visit in the same tab, so a leftover mark is ignored.
 */
export const parked = sessionStorage.getItem(PARKED) != null && wasReloaded();
sessionStorage.removeItem(PARKED);

function wasReloaded(): boolean {
  const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return nav?.type === 'reload';
}

/** Losing the lock because this page is going away is not another tab taking it. */
let leaving = false;
addEventListener('pagehide', releaseJournal);
addEventListener('pageshow', (e) => {
  // Restored from the back/forward cache: the journal may have changed hands meanwhile.
  if (e.persisted) location.reload();
});

// The other tab was closed: nothing holds the journal any more, so open here by itself.
if (parked && 'locks' in navigator) {
  void navigator.locks.request(LOCK, () => location.reload());
}

let mine: Promise<void> | null = null;

/**
 * The browser lets one tab at a time open the journal file, so the newest tab gets it. The tab that
 * had it reloads: only leaving the page closes the file for sure.
 */
export function takeOver(): Promise<void> {
  if (!('locks' in navigator)) return Promise.resolve();
  mine ??= new Promise<void>((resolve) => {
    navigator.locks
      .request(LOCK, { steal: true }, () => {
        resolve();
        return new Promise<never>(() => {}); // held until the page goes away or a newer tab steals it
      })
      .catch(() => {
        if (leaving) return;
        sessionStorage.setItem(PARKED, '1');
        location.reload();
      });
  });
  return mine;
}

/**
 * Lets go of the journal file before leaving the page. Safari can keep a page we left in memory,
 * with its SQLite worker still holding the file, and the app then cannot open on the way back.
 * The page is of no use afterwards: `pageshow` reloads it if it is restored.
 */
export function releaseJournal(): void {
  leaving = true;
  for (const w of [...workers]) w.terminate();
}

/**
 * Nobody answers for the journal any more. A synchronous read would hold up the page for 15 seconds
 * waiting, and with it the way to the next page.
 */
export const journalReleased = (): boolean => leaving;
