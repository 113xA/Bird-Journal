const LOCK = 'bj-journal';
const PARKED = 'bj-parked';

/**
 * This page was reloaded because the app was opened in another tab. It leaves the journal alone
 * until asked. Read once, so a reload by hand opens the app as usual.
 */
export const parked = sessionStorage.getItem(PARKED) != null;
sessionStorage.removeItem(PARKED);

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
        sessionStorage.setItem(PARKED, '1');
        location.reload();
      });
  });
  return mine;
}
