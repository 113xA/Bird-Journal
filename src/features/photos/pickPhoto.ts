import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from 'expo-image-picker';

export interface PhotoDraft {
  /** Set once the photo is stored. */
  id?: string;
  uri: string;
  width: number;
  height: number;
}

/** Longest side kept. Enough for a phone screen, small enough for the journal and its backup. */
const MAX_SIDE = 1280;

/**
 * Takes or picks one photo and returns a small JPEG as a data URI; null when cancelled.
 * Re-encoding also drops the original's metadata, position included.
 */
export async function pickPhoto(
  source: 'camera' | 'library',
): Promise<PhotoDraft | 'denied' | null> {
  if (source === 'camera' && !(await requestCameraPermissionsAsync()).granted) return 'denied';
  const launch = source === 'camera' ? launchCameraAsync : launchImageLibraryAsync;
  const res = await launch({ mediaTypes: ['images'], quality: 1 });
  const asset = res.canceled ? undefined : res.assets[0];
  if (!asset) return null;
  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > MAX_SIDE)
    context.resize(asset.width >= asset.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const image = await context.renderAsync();
  const out = await image.saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
  if (!out.base64) throw new Error('The photo could not be read');
  const base64 = out.base64.replace(/^data:[^,]*,/, '');
  return { uri: `data:image/jpeg;base64,${base64}`, width: out.width, height: out.height };
}
