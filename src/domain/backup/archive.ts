import { strFromU8, strToU8, unzipSync, type Zippable, zipSync } from 'fflate';

import { type ParseResult, type Snapshot, parseSnapshot } from './snapshot';

const ENTRY = 'journal.json';
const DATA_URI = /^data:image\/jpeg;base64,(.+)$/;

/** ZIP with `journal.json` and one `photos/<id>.jpg` per photo. */
export function packArchive(s: Snapshot): Uint8Array {
  const files: Zippable = {};
  const photo = s.tables.photo.map((p) => {
    const base64 = DATA_URI.exec(String(p.uri))?.[1];
    if (!base64) return p;
    const name = `photos/${String(p.id)}.jpg`;
    // A JPEG does not get smaller: trying would only hold up the page.
    files[name] = [Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), { level: 0 }];
    return { ...p, uri: name };
  });
  files[ENTRY] = strToU8(JSON.stringify({ ...s, tables: { ...s.tables, photo } }));
  return zipSync(files, { level: 6 });
}

/** Accepts our ZIP or a bare `journal.json`. */
export function unpackArchive(bytes: Uint8Array): ParseResult {
  try {
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
    const files: Record<string, Uint8Array> = isZip ? unzipSync(bytes) : { [ENTRY]: bytes };
    const entry = files[ENTRY];
    if (!entry) return { ok: false, error: 'format' };
    const parsed = parseSnapshot(JSON.parse(strFromU8(entry)) as unknown);
    if (!parsed.ok) return parsed;
    const { snapshot } = parsed;
    const photo = snapshot.tables.photo.flatMap((p) => {
      const uri = String(p.uri);
      if (!uri.startsWith('photos/')) return [p];
      const file = files[uri];
      // Without its picture a photo row would show an empty frame.
      return file ? [{ ...p, uri: `data:image/jpeg;base64,${btoa(strFromU8(file, true))}` }] : [];
    });
    return { ok: true, snapshot: { ...snapshot, tables: { ...snapshot.tables, photo } } };
  } catch {
    return { ok: false, error: 'format' };
  }
}
