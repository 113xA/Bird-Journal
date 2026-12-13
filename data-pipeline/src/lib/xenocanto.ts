/** xeno-canto API v3 helpers. Recordings stream from xeno-canto; nothing is bundled. */

export interface XcRecording {
  id: string;
  gen?: string;
  sp?: string;
  rec?: string;
  type?: string;
  url?: string;
  file?: string;
  lic?: string;
  q?: string;
  length?: string;
  cnt?: string;
  _meta?: unknown;
}

export interface XcResponse {
  numRecordings?: string;
  recordings?: XcRecording[];
}

export interface Voice {
  role: 'song' | 'call';
  id: string;
  fileUrl: string;
  pageUrl: string;
  recordist: string;
  license: string;
  licenseUrl: string;
  isNc: boolean;
  extra: { quality: string; length: string | null; country: string | null; type: string };
}

const https = (u: string) => (u.startsWith('//') ? `https:${u}` : u);

/** "//creativecommons.org/licenses/by-nc-sa/4.0/" -> "CC BY-NC-SA 4.0". */
export function licenseFromUrl(url: string): string | null {
  const m = url.match(/licenses\/([a-z-]+)\/(\d\.\d)/i);
  if (m) return `CC ${m[1]!.toUpperCase()} ${m[2]}`;
  if (/publicdomain\/zero/i.test(url)) return 'CC0';
  return null;
}

const QUALITY = ['A', 'B', 'C', 'D', 'E'];
const rank = (r: XcRecording) => {
  const q = QUALITY.indexOf(r.q ?? '');
  return q < 0 ? QUALITY.length : q;
};

function toVoice(r: XcRecording, role: Voice['role']): Voice | null {
  if (r._meta || !r.file || !r.url || !r.lic || !r.rec) return null; // restricted species: redacted
  const license = licenseFromUrl(r.lic);
  if (!license) return null;
  return {
    role,
    id: `xc:${r.id}`,
    fileUrl: https(r.file),
    pageUrl: https(r.url),
    recordist: r.rec,
    license,
    licenseUrl: https(r.lic),
    isNc: /\bNC\b/.test(license),
    extra: {
      quality: r.q ?? '',
      length: r.length ?? null,
      country: r.cnt ?? null,
      type: r.type ?? '',
    },
  };
}

/** Best-quality song and call; a recording tagged both counts as a song. Stable for equal quality. */
export function pickVoices(recordings: XcRecording[]): Voice[] {
  const sorted = [...recordings].sort((a, b) => rank(a) - rank(b));
  const out: Voice[] = [];
  for (const role of ['song', 'call'] as const) {
    const usedIds = new Set(out.map((v) => v.id));
    for (const r of sorted) {
      const types = (r.type ?? '').toLowerCase().split(/,\s*/);
      if (!types.includes(role) || usedIds.has(`xc:${r.id}`)) continue;
      const v = toVoice(r, role);
      if (v) {
        out.push(v);
        break;
      }
    }
  }
  return out;
}
