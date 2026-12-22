import type { PickedFile } from './files';

/** Opened from the home screen of an iPhone or iPad. */
const onHomeScreen = () => (navigator as Navigator & { standalone?: boolean }).standalone === true;

/**
 * Downloads a file through the browser. An app on the iOS home screen has no downloads: there the
 * share sheet saves it, and closing that sheet is an error, so nothing is taken for saved.
 */
export async function saveFile(bytes: Uint8Array, name: string, mimeType: string): Promise<void> {
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mimeType });
  const file = new File([blob], name, { type: mimeType });
  if (onHomeScreen() && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (e) {
      // Too long after the tap for the sheet: the download is what is left.
      if (!(e instanceof DOMException && e.name === 'NotAllowedError')) throw e;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const saveArchive = (bytes: Uint8Array, name: string) =>
  saveFile(bytes, name, 'application/zip');

/** Opens the browser's file picker; null when cancelled. */
function pick(accept: string): Promise<PickedFile | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file
        .arrayBuffer()
        .then((b) => resolve({ name: file.name, bytes: new Uint8Array(b) }), reject);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export const pickArchive = async (): Promise<Uint8Array | null> =>
  (await pick('.zip,.json,application/zip,application/json'))?.bytes ?? null;

export const pickTable = () => pick('.csv,.txt,.tsv,text/csv,text/plain');

/** Asks the browser not to clear site data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

/** Browsers may clear site data (Safari after 7 days without a visit). */
export const storageCanBeEvicted = true;
