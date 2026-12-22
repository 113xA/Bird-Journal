import { Speaker } from '@/shell/speaker';

import './session';
import { onSoundSwitch } from './soundSwitch';
import type { Voice } from './speak';

const XENO_CANTO = 'https://xeno-canto.org/';
/** Enough for the seconds that are played, at the highest quality there is. */
const HEAD_BYTES = 400_000;
const WEBKIT =
  /AppleWebKit\//.test(navigator.userAgent) && !/(Chrome|Chromium)\//.test(navigator.userAgent);

const speaker = WEBKIT ? new Speaker() : null;
onSoundSwitch((on) => speaker?.set(on));

/** The start of a file. The rest is not downloaded. */
export async function head(res: Response, most = HEAD_BYTES): Promise<ArrayBuffer> {
  if (!res.ok || !res.body) throw new Error(`No recording: ${res.status}`);
  const reader = res.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let size = 0; size < most;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
  }
  void reader.cancel().catch(() => undefined);
  return new Blob(parts).arrayBuffer();
}

/**
 * Safari refuses an audio element that no touch started, and on iOS plays it at full volume
 * whatever it is told. Through the speaker, which a touch has opened, both work. That needs the
 * file itself, which xeno-canto only gives by way of our own address.
 */
async function speakAloud(out: Speaker, url: string, loud: number): Promise<Voice | null> {
  const ctx = out.live;
  if (!ctx) return null;
  const bytes = await head(await fetch(url.replace(XENO_CANTO, '/xc/')));
  const source = new AudioBufferSourceNode(ctx, { buffer: await ctx.decodeAudioData(bytes) });
  if (out.live !== ctx) return null;
  const gain = new GainNode(ctx, { gain: loud });
  source.connect(gain).connect(ctx.destination);
  source.start();
  return {
    volume: (v) => void gain.gain.setTargetAtTime(v, ctx.currentTime, 0.05),
    stop: () => {
      source.stop();
      gain.disconnect();
    },
  };
}

/** Starts a recording; null or an error when it cannot be heard. */
export async function speak(url: string, loud: number): Promise<Voice | null> {
  if (speaker) return speakAloud(speaker, url, loud);
  const audio = new Audio(url);
  audio.volume = loud;
  await audio.play();
  return {
    volume: (v) => {
      audio.volume = v;
    },
    stop: () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load(); // ends the download
    },
  };
}
