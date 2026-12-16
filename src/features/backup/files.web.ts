/** Downloads the archive through the browser. */
export async function saveArchive(bytes: Uint8Array, name: string): Promise<void> {
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens the browser's file picker; null when cancelled. */
export function pickArchive(): Promise<Uint8Array | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,.json,application/zip,application/json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.arrayBuffer().then((b) => resolve(new Uint8Array(b)), reject);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/** Asks the browser not to clear site data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

/** Browsers may clear site data (Safari after 7 days without a visit). */
export const storageCanBeEvicted = true;
