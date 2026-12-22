const hearers = new Set<(on: boolean) => void>();

/** Tells everything that makes sound by itself. Gives the way to stop listening. */
export function onSoundSwitch(hear: (on: boolean) => void): () => void {
  hearers.add(hear);
  return () => {
    hearers.delete(hear);
  };
}

/** Right in the click on the switch: later Safari would keep the page silent until the next touch. */
export const switchSound = (on: boolean): void => hearers.forEach((hear) => hear(on));
