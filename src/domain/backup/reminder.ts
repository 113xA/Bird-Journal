/** Setting key holding the ISO time of the last backup export. */
export const LAST_EXPORT_KEY = 'backup.lastExport';

const DAY = 86_400_000;
export const REMIND_AFTER_DAYS = 30;

/**
 * True when there are sightings that no export covers yet: never exported,
 * or the last export is older than REMIND_AFTER_DAYS and something changed since.
 */
export function backupDue(
  lastExport: string | undefined,
  lastChange: string | undefined,
  now: Date,
): boolean {
  if (!lastChange) return false;
  if (!lastExport) return true;
  if (lastChange <= lastExport) return false;
  return now.getTime() - new Date(lastExport).getTime() > REMIND_AFTER_DAYS * DAY;
}
