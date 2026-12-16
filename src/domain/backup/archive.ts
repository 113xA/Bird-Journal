import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import { type ParseResult, type Snapshot, parseSnapshot } from './snapshot';

const ENTRY = 'journal.json';

/** ZIP with one `journal.json`; room for photos later. */
export function packArchive(s: Snapshot): Uint8Array {
  return zipSync({ [ENTRY]: strToU8(JSON.stringify(s)) }, { level: 6 });
}

/** Accepts our ZIP or a bare `journal.json`. */
export function unpackArchive(bytes: Uint8Array): ParseResult {
  try {
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
    const text = isZip ? zipEntry(bytes) : strFromU8(bytes);
    if (text === null) return { ok: false, error: 'format' };
    return parseSnapshot(JSON.parse(text) as unknown);
  } catch {
    return { ok: false, error: 'format' };
  }
}

function zipEntry(bytes: Uint8Array): string | null {
  const files = unzipSync(bytes, { filter: (f) => f.name === ENTRY });
  const entry = files[ENTRY];
  return entry ? strFromU8(entry) : null;
}
