import { dateField, timeField } from '@/features/observe/time';

/**
 * The sighting's own wall-clock time, whatever zone the device is in now. Noon for a bare date.
 * Undated ('') gives an invalid Date: callers must not show it.
 */
export const wallClock = (observedAt: string): Date => {
  const time = observedAt.slice(11, 16);
  return new Date(`${observedAt.slice(0, 10)}T${time || '12:00'}:00`);
};

/**
 * `observedAt` after an edit to `when`. Unchanged date and time keep the stored value, seconds
 * and missing time included; a change keeps the zone the sighting was made in. A bare date moved
 * to another day stays a bare date.
 */
export function editedAt(observedAt: string, when: Date): string {
  if (observedAt === '') return `${dateField(when)}T${timeField(when)}:00`; // undated: a date is picked
  if (when.getTime() === wallClock(observedAt).getTime()) return observedAt;
  if (observedAt.length === 10 && timeField(when) === '12:00') return dateField(when);
  const zone = observedAt.slice(11).match(/(Z|[+-]\d{2}:\d{2})$/)?.[0] ?? '';
  return `${dateField(when)}T${timeField(when)}:00${zone}`;
}
