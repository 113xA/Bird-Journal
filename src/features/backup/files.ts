import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

/** Writes a file to the cache and opens the share sheet (Drive, Files, mail…). */
export async function saveFile(bytes: Uint8Array, name: string, mimeType: string): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  await shareAsync(file.uri, { mimeType, dialogTitle: name });
}

export const saveArchive = (bytes: Uint8Array, name: string) =>
  saveFile(bytes, name, 'application/zip');

export interface PickedFile {
  name: string;
  bytes: Uint8Array;
}

/** Lets the user pick a text table; null when cancelled. Any type: Android often mislabels CSV. */
export async function pickTable(): Promise<PickedFile | null> {
  const res = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  const asset = res.canceled ? undefined : res.assets[0];
  return asset ? { name: asset.name, bytes: await new File(asset.uri).bytes() } : null;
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
