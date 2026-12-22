/** Long enough that a clock standing still is no accident. */
const STILL_MS = 500;
const TOUCHES = ['pointerup', 'touchend', 'click', 'keydown'] as const;

/**
 * One way out for sound made in the browser, for the sky and for the bird calls. Browsers keep a
 * page silent until it is touched. iOS also takes the sound away for a call or a locked screen, and
 * at times gives it back dead: "running", with a clock that stands still. So every touch looks after
 * it, and a dead one is replaced.
 */
export class Speaker {
  private on = false;
  private context: AudioContext | null = null;
  private seen = { clock: -1, at: 0 };

  constructor() {
    document.addEventListener('visibilitychange', this.refresh);
    // Safari counts some of these as a touch and not others, depending on its version. `capture`:
    // also when the page keeps the event to itself.
    for (const type of TOUCHES)
      addEventListener(type, this.touched, { passive: true, capture: true });
  }

  /** Switched on right in a click, it is heard at once; else from the next touch. */
  set(on: boolean): void {
    this.on = on;
    this.refresh();
  }

  /** The context while it can be heard, else null. Another one after iOS broke the last. */
  get live(): AudioContext | null {
    return this.context?.state === 'running' ? this.context : null;
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.refresh);
    for (const type of TOUCHES) removeEventListener(type, this.touched, { capture: true });
    this.on = false;
    this.drop();
  }

  private drop(): void {
    const old = this.context;
    this.context = null;
    old?.removeEventListener('statechange', this.refresh);
    void old?.close().catch(() => undefined);
  }

  private readonly touched = () => {
    const { live, seen } = this;
    const now = performance.now();
    if (live && live.currentTime === seen.clock) {
      if (now - seen.at > STILL_MS) this.drop();
    } else this.seen = { clock: live?.currentTime ?? -1, at: now };
    this.refresh();
  };

  private readonly refresh = () => {
    if (!this.on || document.hidden) {
      if (this.live) void this.live.suspend().catch(() => undefined);
      return;
    }
    if (!this.context) {
      this.context = new AudioContext();
      // Also when it stops by itself, or only stops now that the page is back in front.
      this.context.addEventListener('statechange', this.refresh);
      this.seen = { clock: -1, at: 0 };
    }
    if (!this.live) void this.context.resume().catch(() => undefined);
  };
}
