/** Safari 16.4 and later. */
type Session = { type: 'auto' | 'ambient' | 'playback' };
const session = (navigator as Navigator & { audioSession?: Session }).audioSession;

/**
 * Left to itself, iOS changes its mind with every recording that starts: some sounds then heed the
 * silent switch and others do not. The app's own sounds always heed it and leave music playing; a
 * recording someone starts is heard.
 */
export function setListening(on: boolean): void {
  if (session) session.type = on ? 'playback' : 'ambient';
}
setListening(false);
