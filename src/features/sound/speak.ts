import { createAudioPlayer } from 'expo-audio';

/** A recording that is playing. */
export interface Voice {
  volume: (loud: number) => void;
  stop: () => void;
}

/** Starts a recording; null when it cannot be heard. */
export async function speak(url: string, loud: number): Promise<Voice | null> {
  const player = createAudioPlayer({ uri: url });
  player.volume = loud;
  player.play();
  return {
    volume: (v) => {
      player.volume = v;
    },
    stop: () => {
      player.pause();
      player.remove();
    },
  };
}
