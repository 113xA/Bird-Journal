import type { SQLiteDatabase } from 'expo-sqlite';

import { loadProfile } from '@/db/reference/profile';
import type { Media, TaxonSummary } from '@/db/reference/types';

import { speak } from './speak';

const SECONDS = 7;
const FADE_MS = 1200;
let stop: (() => void) | null = null;
/** Counts the calls, so that one still loading knows it is no longer wanted. */
let turn = 0;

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
export function stopCall(): void {
  turn++;
  stop?.();
}

/**
 * Plays the start of a bird's own call, in place of one that is still playing. Gives the recording,
 * whose author has to be named, or null when nothing is heard: there is none, no connection, or
 * the browser keeps silent.
 */
export async function playCall(
  ref: SQLiteDatabase,
  taxonId: string,
  loud = 1,
): Promise<Media | null> {
  try {
    const call = pickCall((await loadProfile(ref, taxonId)).media);
    if (!call) return null;
    stopCall();
    const mine = turn;
    const voice = await speak(call.url, loud);
    if (!voice) return null;
    if (mine !== turn) {
      voice.stop();
      return null;
    }
    let left = FADE_MS;
    let fading: ReturnType<typeof setInterval> | undefined;
    const timer = setTimeout(() => {
      fading = setInterval(() => {
        left -= 100;
        if (left <= 0) end();
        else voice.volume((loud * left) / FADE_MS);
      }, 100);
    }, SECONDS * 1000);
    const end = () => {
      clearTimeout(timer);
      clearInterval(fading);
      if (stop === end) stop = null;
      voice.stop();
    };
    stop = end;
    return call;
  } catch {
    return null;
  }
}
