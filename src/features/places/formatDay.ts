/** "12 mai 2026" from a local ISO 8601 timestamp, without shifting it to the device's zone. */
export function formatDay(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(`${iso.slice(0, 10)}T12:00:00`),
  );
}
