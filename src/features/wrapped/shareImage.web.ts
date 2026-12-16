import type { ComponentRef } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export const CARD = { width: 1080, height: 1350 } as const;

/**
 * Renders the card to a PNG. Shares it as a file where the browser can (iOS Safari, Android
 * Chrome); otherwise downloads it.
 */
export async function shareCard(
  view: ComponentRef<typeof View> | null,
  fileName: string,
): Promise<void> {
  const dataUrl = await captureRef(view, { format: 'png', result: 'data-uri', ...CARD });
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], `${fileName}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      // The user closed the share sheet: nothing to do.
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Loads the capture library before the user taps Share: Safari only opens the share sheet
 * shortly after a tap, so a slow first load would lose it.
 */
export function warmUpShare(): void {
  void import('html2canvas-pro').catch(() => undefined);
}
