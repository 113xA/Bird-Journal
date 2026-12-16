/**
 * Parses "YYYY-MM-DD" (or digits only "YYYYMMDD") and "HH:MM" (or "HHMM"/"HMM") as local
 * time; null when invalid. Digits-only forms suit numeric keyboards without "-" or ":".
 */
export function parseLocal(date: string, time: string): Date | null {
  const ds = date.trim();
  const ts = time.trim();
  const d = ds.match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? ds.match(/^(\d{4})(\d{2})(\d{2})$/);
  const t = ts.match(/^(\d{1,2}):(\d{2})$/) ?? ts.match(/^(\d{1,2})(\d{2})$/);
  if (!d || !t) return null;
  const [y, mo, da, h, mi] = [d[1], d[2], d[3], t[1], t[2]].map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const out = new Date(y, mo - 1, da, h, mi);
  const valid =
    out.getFullYear() === y &&
    out.getMonth() === mo - 1 &&
    out.getDate() === da &&
    h < 24 &&
    mi < 60;
  return valid ? out : null;
}

export const dateField = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const timeField = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
