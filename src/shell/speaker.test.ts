import { Speaker } from './speaker';

/** What iOS does to a page's sound, by hand. */
class FakeContext extends EventTarget {
  static all: FakeContext[] = [];
  state = 'suspended';
  currentTime = 0;
  /** Browsers only start it in a touch. */
  static touched = false;
  constructor() {
    super();
    FakeContext.all.push(this);
  }
  become(state: string) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
  async resume() {
    if (FakeContext.touched && this.state !== 'closed') this.become('running');
  }
  async suspend() {
    this.become('suspended');
  }
  async close() {
    this.state = 'closed';
  }
}

const page = Object.assign(new EventTarget(), { hidden: false });
const view = new EventTarget();
let now = 1000;
const touch = () => {
  FakeContext.touched = true;
  view.dispatchEvent(new Event('touchend'));
  FakeContext.touched = false;
};
const last = () => FakeContext.all[FakeContext.all.length - 1];

const real = { ...globalThis };
beforeAll(() => {
  Object.assign(globalThis, {
    document: page,
    AudioContext: FakeContext,
    addEventListener: view.addEventListener.bind(view),
    removeEventListener: view.removeEventListener.bind(view),
  });
  jest.spyOn(performance, 'now').mockImplementation(() => now);
});
afterAll(() => {
  const { document, addEventListener, removeEventListener } = real;
  Object.assign(globalThis, { document, addEventListener, removeEventListener });
  jest.restoreAllMocks();
});

let speaker: Speaker;
beforeEach(() => {
  FakeContext.all = [];
  speaker = new Speaker();
});
afterEach(() => speaker.dispose());

it('makes nothing while it is off, and is heard from the first touch', () => {
  touch();
  expect(FakeContext.all).toHaveLength(0);
  speaker.set(true);
  expect(speaker.live).toBeNull();
  touch();
  expect(speaker.live).toBe(last());
});

it('comes back after a phone call at the next touch', () => {
  speaker.set(true);
  touch();
  last()?.become('interrupted');
  expect(speaker.live).toBeNull();
  touch();
  expect(speaker.live).toBe(last());
  expect(FakeContext.all).toHaveLength(1);
});

it('replaces one that says it runs while its clock stands still', () => {
  speaker.set(true);
  touch();
  touch();
  now += 2000;
  touch();
  expect(FakeContext.all).toHaveLength(2);
  expect(FakeContext.all[0]?.state).toBe('closed');
  expect(speaker.live).toBe(FakeContext.all[1]);
});

it('keeps one whose clock runs', () => {
  speaker.set(true);
  touch();
  for (let i = 1; i < 4; i++) {
    now += 2000;
    const ctx = last();
    if (ctx) ctx.currentTime = i * 2;
    touch();
  }
  expect(FakeContext.all).toHaveLength(1);
});

it('is silent in the background and starts again in front', () => {
  speaker.set(true);
  touch();
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  expect(speaker.live).toBeNull();
  page.hidden = false;
  FakeContext.touched = true;
  page.dispatchEvent(new Event('visibilitychange'));
  FakeContext.touched = false;
  expect(speaker.live).toBe(last());
});
