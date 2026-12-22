import { createAudioPlayer } from 'expo-audio';
import type { SQLiteDatabase } from 'expo-sqlite';

import { loadProfile } from '@/db/reference/profile';
import type { Media, TaxonSummary } from '@/db/reference/types';

const SECONDS = 7;
const FADE_MS = 1200;
let stop: (() => void) | null = null;

/** The recording to play for a bird: its call, else its song. */
export const pickCall = (media: Media[]): Media | null => {
  const voices = media.filter((m) => m.kind === 'audio');
  return voices.find((m) => m.role === 'call') ?? voices[0] ?? null;
};

const NIGHT = ['Strigiformes', 'Caprimulgiformes'];
/** Who may be heard now: by night only owls and nightjars. */
export const awake = <T extends Pick<TaxonSummary, 'orderSci'>>(birds: T[], dark: boolean): T[] =>
  birds.filter((b) => NIGHT.includes(b.orderSci ?? '') === dark);

/** Ends the call that is playing, if there is one. */
export const stopCall = (): void => stop?.();

/**
 * Plays the start of a bird's own call, in place of one that is still playing. Gives the recording,
 * whose author has to be named, or null when there is none or it cannot be had (offline).
 */
export async function playCall(
  ref: SQLiteDatabase,
  taxonId: string,
  loud = 1,
): Promise<Media | null> {
  try {
    const call = pickCall((await loadProfile(ref, taxonId)).media);
    if (!call) return null;
    stop?.();
    const player = createAudioPlayer({ uri: call.url });
    player.volume = loud;
    let left = FADE_MS;
    let fading: ReturnType<typeof setInterval> | undefined;
    const timer = setTimeout(() => {
      fading = setInterval(() => {
        left -= 100;
        if (left <= 0) end();
        else player.volume = (loud * left) / FADE_MS;
      }, 100);
    }, SECONDS * 1000);
    const end = () => {
      clearTimeout(timer);
      clearInterval(fading);
      if (stop === end) stop = null;
      player.pause();
      player.remove();
    };
    stop = end;
    player.play();
    return call;
  } catch {
    return null;
  }
}
