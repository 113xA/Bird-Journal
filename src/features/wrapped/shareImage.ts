import * as Sharing from 'expo-sharing';
import type { ComponentRef } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

/** Card size in pixels: 4:5, the common portrait size for social posts. */
export const CARD = { width: 1080, height: 1350 } as const;

/** Renders the card view to a PNG and opens the share sheet. */
export async function shareCard(
  view: ComponentRef<typeof View> | null,
  fileName: string,
): Promise<void> {
  const uri = await captureRef(view, { format: 'png', result: 'tmpfile', fileName, ...CARD });
  await Sharing.shareAsync(uri, {
    mimeType: 'image/png',
    dialogTitle: fileName,
    UTI: 'public.png',
  });
}

/** Nothing to load ahead of time on native. */
export function warmUpShare(): void {}
