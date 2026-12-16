import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

/** Writes the archive to the cache and opens the share sheet (Drive, Files, mail…). */
export async function saveArchive(bytes: Uint8Array, name: string): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  await shareAsync(file.uri, { mimeType: 'application/zip', dialogTitle: name });
}

/** Lets the user pick a backup; null when cancelled. */
export async function pickArchive(): Promise<Uint8Array | null> {
  const res = await getDocumentAsync({
    type: ['application/zip', 'application/json', 'application/octet-stream'],
    copyToCacheDirectory: true,
  });
  const asset = res.canceled ? undefined : res.assets[0];
  if (!asset) return null;
  return new File(asset.uri).bytes();
}

/** Native storage is not evicted; nothing to ask for. */
export async function requestPersistentStorage(): Promise<boolean> {
  return true;
}

export const storageCanBeEvicted = false;
