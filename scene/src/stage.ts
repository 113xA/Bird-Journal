import * as THREE from 'three';

import type { RarityLevel } from '@/domain/rarity/score';
import type { SkyMode, SkyPlay, SkyStats, SkyTest } from '@/shell/scene';

import { compiled } from './compile';
import { handheld } from './device';
import { Feather } from './feather';
import { Perch } from './perch';
import { Flock } from './flock';
import { GlassPass, MAX_PANES } from './glass';
import { Plate } from './plate';
import { Sky } from './sky';
import { Sound } from './sound';

/** Heights in meters for each rarity, from the first bird of the level to the last. */
const HEIGHT: Record<RarityLevel, [number, number]> = {
  common: [125, 260],
  uncommon: [320, 460],
  rare: [560, 720],
  veryRare: [850, 1050],
  exceptional: [2250, 2500],
};

/** Where the pointer is when there is none. */
const AWAY = -9999;

/** A window on the screen, in CSS pixels: center, half size, corner radius, and how much it is there. */
interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  there: number;
}
const newFrame = (): Frame => ({ x: 0, y: 0, w: 0, h: 0, r: 0, there: 0 });

/** Milliseconds of each frame that the next picture may take from the graphics chip. */
const SLICE = 3;
/** Part of the cost of the whole scene that goes to the clouds, and to each pass over the screen. */
const CLOUDS = 0.7;
const SCREEN = 0.25;
/** Milliseconds between two pictures. */
const RENEW = 90_000;
/** A page in use is not held up to keep its sky for the next visit. */
const QUIET = 4000;
/** Milliseconds between two frames, at least: faster only makes the computer hot. On a tablet half. */
const LEAST = 10.5;
const LEAST_CALM = 28;
/** The whole scene for every frame, but only where that takes the chip less than this, as a picture. */
const QUICK = 15;

/** What the whole scene took on an earlier visit, so that it is not tried out every time. */
const COST_KEY = 'bj-sky-cost';
const WEEK = 7 * 86_400_000;
interface Known {
  /** Milliseconds for a million pixels. */
  cost: number;
  at: number;
}
function knownCost(): number | null {
  try {
    const known = JSON.parse(localStorage.getItem(COST_KEY) ?? 'null') as Known | null;
    return known && Date.now() - known.at < WEEK ? known.cost : null;
  } catch {
    return null;
  }
}

/** Millions of pixels to draw for a page of this size. */
const megapixels = (w: number, h: number, most = 2) =>
  Math.min((w * h * Math.min(devicePixelRatio, 1.5) ** 2) / 1e6, most);

/** Seconds the glass takes from the windows of one page to those of the next. */
const MORPH = 0.85;

/** Everything that moves behind and in front of the page. */
export class Stage {
  readonly sky: Sky;
  readonly flock: Flock;
  readonly glass = new GlassPass();
  readonly feather: Feather;
  readonly perch: Perch;
  /** Windows to pour in glass, each in its own place: null where a page has none. */
  private panes: (HTMLElement | null)[] = [];
  /** Where the glass is now, and where it was when the windows last changed. */
  private readonly shown = Array.from({ length: MAX_PANES }, newFrame);
  private readonly from = Array.from({ length: MAX_PANES }, newFrame);
  private morph = 1;
  /** The windows are out of the way, to look at the sky. */
  private peek = false;
  private gone = 0;
  /** Birds may lose a feather. */
  feathers = true;
  /** Null: the real time. */
  date: Date | null = null;
  onTheme: ((dark: boolean) => void) | null = null;
  onOpened: (() => void) | null = null;
  /** The device cannot draw this sky, or only as a slide show. */
  onFailed: ((why: 'broken' | 'slow' | 'lost') => void) | null = null;
  onFeather: ((at: { x: number; y: number } | null) => void) | null = null;
  /** Where the birds on the windows are, one entry per kind; null while it is not sitting. */
  onPerch: ((birds: ({ x: number; y: number } | null)[]) => void) | null = null;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly sway = new THREE.Vector2();
  private readonly mouse = new THREE.Vector2(innerWidth * 0.33, innerHeight * 0.4);
  private readonly shownMouse = new THREE.Vector2(innerWidth * 0.33, innerHeight * 0.4);
  readonly sound = new Sound();
  /** The height to climb to. */
  private goal = 125;
  /** How far the view is still tilted up from where it belongs, while the page opens. */
  private tilt = 0;
  private dark: boolean | null = null;
  private opening = 0;
  private warm = false;
  private last = 0;
  private raf = 0;
  private samples: number[] = [];
  private nextFeather = 9;
  private hadFeather = false;
  private frames = 0;
  private storm = { wait: 3, t: 9, near: true };
  /** The sky as a picture that is renewed now and then. Null: the whole scene, for every frame. */
  private plate: Plate | null = null;
  /** The next picture, while it is being drawn. */
  private work: Generator<boolean, void> | null = null;
  /** Nothing of it can be seen yet. */
  private waiting = false;
  private due = 0;
  /** Something changed, and a rough picture of it now is better than a fine one later. */
  private hurry = true;
  private lastPicture = 0;
  private level: RarityLevel = 'common';
  /** The level that is on the picture. */
  private drawnLevel: RarityLevel = 'common';
  /** By night. A picture lags behind the view. */
  private shownDark = false;
  /** The shaders are there. */
  private prepared: 'no' | 'busy' | 'yes' = 'no';
  /** Milliseconds the graphics chip takes for a million pixels of the whole scene, as a picture. */
  private cost = knownCost();
  /** What suits this device, and what the developer panel wants instead. */
  private usual: SkyMode = 'picture';
  private forced: SkyMode | null = null;
  /** Counts the frames of this second, and the last one. */
  private readonly second = { from: 0, frames: 0, longest: 0, last: { fps: 0, longest: 0 } };
  /** When the reader last touched, scrolled or changed something. */
  private busyAt = -Infinity;
  private measureUntil = 0;
  private readonly watch = new ResizeObserver(() => this.measure());
  private perched = '';
  private told = false;

  constructor(
    back: HTMLCanvasElement,
    front: HTMLCanvasElement,
    private readonly settledView: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas: back,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
    });
    this.renderer.debug.onShaderError = () => this.onFailed?.('broken');
    back.addEventListener('webglcontextlost', this.lost);
    this.sky = new Sky(this.renderer);
    this.flock = new Flock(this.sky.airEye);
    this.sky.air.add(this.flock.group);
    this.sky.composer.addPass(this.glass);
    this.feather = new Feather(front);
    this.perch = new Perch(this.feather.scene);
    this.perch.onFright = (x, y) => {
      this.sound.wings(1);
      if (!this.feather.falling && Math.random() < 0.35) this.feather.drop(x, y);
    };
    void this.feather.warm().then(() => {
      this.warm = true;
    });
    this.sky.still = this.still;
    // A page that already shows its last sky goes on from there; else the view comes down on the land.
    const there = this.still || this.settledView || handheld;
    this.sky.altitude = there ? 125 : 100;
    this.tilt = there ? 0 : 0.3;
    this.sky.pitch = this.sky.levelPitch + this.tilt;
    // Not on the visit that finds out: everything would be compiled twice.
    const quick = this.cost != null && this.cost * megapixels(innerWidth, innerHeight) < QUICK;
    if (quick && !handheld) this.usual = 'live';
    this.use(this.usual);
    addEventListener('resize', this.resize);
    addEventListener('pointermove', this.point, { passive: true });
    addEventListener('pointerdown', this.point, { passive: true });
    addEventListener('pointerup', this.lift, { passive: true });
    addEventListener('pointercancel', this.lift, { passive: true });
    document.addEventListener('scroll', this.scrolled, { passive: true, capture: true });
    document.addEventListener('visibilitychange', this.wake);
    this.raf = requestAnimationFrame(this.frame);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.resize);
    removeEventListener('pointermove', this.point);
    removeEventListener('pointerdown', this.point);
    removeEventListener('pointerup', this.lift);
    removeEventListener('pointercancel', this.lift);
    document.removeEventListener('scroll', this.scrolled, { capture: true });
    this.watch.disconnect();
    this.plate?.dispose();
    document.removeEventListener('visibilitychange', this.wake);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.lost);
    this.setPanes([]);
    this.sound.dispose();
    this.sky.dispose();
    this.feather.dispose();
    this.renderer.dispose();
  }

  /** The glass flows from the windows it had to these. */
  setPanes(panes: (HTMLElement | null)[]): void {
    for (const el of this.panes) if (el) el.style.clipPath = '';
    if (panes.length === this.panes.length && panes.every((p, i) => p === this.panes[i])) return;
    this.panes = panes;
    this.shown.forEach((f, i) => Object.assign(this.from[i] ?? {}, f));
    this.morph = this.still ? 1 : 0;
    this.watch.disconnect();
    for (const el of panes) if (el) this.watch.observe(el);
    this.measure();
  }

  setPlace(lat: number, lon: number): void {
    this.sky.setPlace(lat, lon);
    this.renew(0);
  }

  setWeather(weather: Sky['weather']): void {
    if (JSON.stringify(weather) === JSON.stringify(this.sky.weather)) return;
    this.sky.weather = weather;
    this.renew(0);
  }

  get mode(): SkyMode {
    return this.plate ? 'picture' : 'live';
  }

  private use(mode: SkyMode): void {
    this.plate?.dispose();
    this.work = null;
    this.prepared = 'no';
    this.samples = [];
    this.sky.apart = false;
    this.plate = mode === 'picture' ? new Plate(this.renderer, this.sky, this.glass) : null;
    this.resize();
  }

  private async prepare(): Promise<void> {
    this.prepared = 'busy';
    const { renderer, sky } = this;
    const count = () => renderer.info.programs?.length ?? 0;
    let before: number;
    do {
      before = count();
      await compiled(renderer, () => {
        sky.setTime(this.date ?? new Date());
        sky.render(0);
        sky.drawBirds();
        this.plate?.warm();
      });
      // Some passes find out in one drawing what the next one needs.
    } while (count() > before);
    if (this.cost == null) await this.measureCost();
    sky.jump();
    this.last = 0;
    this.prepared = 'yes';
    if (this.plate) this.start();
  }

  /** Tries the whole scene, to know how much of it fits in a frame. */
  private async measureCost(): Promise<void> {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const time = async () => {
      const from = performance.now();
      this.sky.render(0);
      const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      while (done && gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED)
        await new Promise((ok) => setTimeout(ok, 1));
      return performance.now() - from;
    };
    await time(); // sends the textures along
    let took = await time();
    if (took < 40) took = Math.min(took, await time());
    const { width, height } = this.renderer.domElement;
    this.cost = (took / (width * height)) * 1e6;
    if (!document.hidden) this.remember();
  }

  /** Asks for a new picture of the sky, that many milliseconds from now. */
  private renew(wait: number): void {
    this.due = Math.min(this.due, performance.now() + wait);
    if (wait < RENEW) this.hurry = true;
  }

  /** The windows may be moving: look where they are for a while. */
  private measure(): void {
    this.measureUntil = performance.now() + 700;
  }

  setPeek(on: boolean): void {
    this.peek = on;
    this.perch.setClosed(on);
  }

  get opened(): boolean {
    return this.opening >= 1;
  }

  skip(): void {
    if (this.sky.ready) this.opening = Math.max(this.opening, 0.94);
  }

  /** Climb to a bird's place in the sky: its level, and how far through that level it is. */
  climb(level: RarityLevel, part: number): void {
    const [low, high] = HEIGHT[level];
    const goal = low * Math.pow(high / low, part);
    // Nothing rushes past on the way in.
    if (level !== this.level && this.opened) this.sound.effect(goal > this.goal ? 'rise' : 'sink');
    this.goal = goal;
    this.level = level;
    // A picture serves for all heights that look alike, and waits until the reader stops scrolling.
    const near = Math.abs(Math.log(this.goal / this.sky.altitude)) < 0.5;
    if (!near || level !== this.drawnLevel) this.renew(150);
  }

  setPaused(paused: boolean): void {
    this.sound.setPaused(paused);
    if (paused === (this.raf === 0)) return;
    if (paused) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else {
      this.last = 0;
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  ripple(x: number, y: number, strength = 1): void {
    if (this.still) return;
    const k = this.renderer.getPixelRatio();
    this.glass.uniforms.uRipple.value.set(x * k, y * k, 0, strength);
  }

  private readonly lost = () => {
    if (this.raf) this.onFailed?.('lost');
  };

  private readonly wake = () => {
    this.last = 0;
  };

  private readonly point = (e: PointerEvent) => {
    this.mouse.set(e.clientX, e.clientY);
    // What was tapped may move the windows.
    if (e.type === 'pointerdown') this.measure();
    if (e.pointerType === 'touch' || e.type === 'pointerdown') this.busyAt = performance.now();
  };

  /** A finger that is lifted points at nothing. */
  private readonly lift = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    this.mouse.set(AWAY, AWAY);
    this.busyAt = performance.now();
  };

  private readonly scrolled = () => {
    this.busyAt = performance.now();
    this.measure();
  };

  private readonly resize = () => {
    const w = innerWidth,
      h = innerHeight;
    // Text is ordinary page text, so the sky can stop at two million pixels or so without looking soft.
    const pixels = megapixels(w, h, this.plate && !handheld ? 2 : 2.6);
    this.renderer.setPixelRatio(Math.sqrt((pixels * 1e6) / (w * h)) * (handheld ? 0.78 : 1));
    this.sky.quality = this.plate ? 'medium' : 'high';
    this.renderer.setSize(w, h, false);
    this.sky.setSize(w, h);
    this.sky.lightAt = w > 1000 ? 0.315 : 0.5;
    this.glass.uniforms.uScale.value = this.renderer.getPixelRatio();
    this.feather.setSize(w, h, 1.5);
    this.perched = '';
    this.measure();
    if (this.plate) {
      this.plate.resized();
      this.hurry = true;
      if (this.prepared === 'yes') this.start();
    }
  };

  private readonly frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    if (!this.sky.ready) return;
    const mode = this.forced ?? this.usual;
    if (mode !== this.mode && this.prepared !== 'busy') this.use(mode);
    if (this.prepared === 'no') void this.prepare();
    if (this.prepared !== 'yes') return;
    const raw = this.last ? now - this.last : 16;
    const calm = handheld && this.opened && this.morph === 1 && this.gone === (this.peek ? 1 : 0);
    if (raw < (calm ? LEAST_CALM : LEAST)) return;
    this.last = now;
    this.count(now, raw);
    const dt = Math.min(0.05, raw / 1000);
    if (this.plate) {
      this.picture(this.plate, dt, now, raw);
      return;
    }
    this.adapt(raw);
    if (!this.opened) {
      this.opening = this.still
        ? 1
        : Math.min(1, this.opening + dt / (this.settledView ? 0.9 : 2.8));
    }

    const sky = this.sky;
    // Climb in equal ratios, so near the ground and above the clouds feel alike.
    const rise = 1 - Math.exp(-dt * (this.opened ? 1.5 : 0.75));
    sky.altitude *= Math.exp(Math.log(this.goal / sky.altitude) * (this.still ? 1 : rise));
    this.tilt *= this.still ? 0 : 1 - rise;
    sky.pitch = sky.levelPitch + this.tilt;
    sky.setTime(this.date ?? new Date());

    this.follow(dt);
    if (!this.still && this.mouse.x !== AWAY)
      this.sway.set(this.shownMouse.x / innerWidth - 0.5, this.shownMouse.y / innerHeight - 0.5);

    this.fly(dt);
    this.thunder(dt);
    this.pour(dt);
    sky.render(this.still ? 0 : dt, this.sway);
    this.shed(dt);
    // The clouds need a few frames to come together, and a page with its last sky waits for all of it.
    if (++this.frames === (this.settledView ? 60 : 8)) this.onOpened?.();
  };

  /** Begins the next picture. */
  private start(): void {
    const { sky } = this;
    const now = performance.now();
    this.due = Infinity;
    this.waiting = true;
    sky.altitude = this.goal;
    sky.pitch = sky.levelPitch;
    sky.jump();
    sky.setTime(this.date ?? new Date());
    this.drawnLevel = this.level;
    // The clouds catch up with the time since the last picture.
    const passed = this.still ? 0 : Math.min(60, (now - this.lastPicture) / 1000);
    this.lastPicture = now;
    this.work = sky.parts(passed, this.hurry, this.strips, () => !this.plate?.fading);
    this.hurry = false;
  }

  /** In how many parts to cut a drawing, so that each fits beside a frame. */
  private readonly strips = () => {
    const { width, height } = this.renderer.domElement;
    const whole = ((this.cost ?? 25) * width * height) / 1e6;
    const parts = (share: number) =>
      THREE.MathUtils.clamp(Math.ceil((whole * share) / SLICE), 1, 48);
    return { clouds: parts(CLOUDS), screens: parts(SCREEN) };
  };

  /** One frame of a sky that is a picture. */
  private picture(plate: Plate, dt: number, now: number, raw: number): void {
    // One that nobody has seen yet is finished first: else a clock that runs would never show.
    if (now > this.due && !(this.work && this.waiting)) this.start();
    // Until there is something to look at, nothing else needs the time. A tablet draws half as often.
    for (
      let n = plate.ready ? (handheld ? 2 : 1) : this.settledView ? 3 : 12;
      n > 0 && this.work;
      n--
    ) {
      const part = this.work.next();
      if (part.done) {
        this.work = null;
        this.renew(RENEW);
      } else if (part.value) {
        plate.take();
        this.waiting = false;
        this.shownDark = this.isDark();
        break;
      }
    }
    if (!plate.ready && !plate.fading) return; // nothing to look at yet
    if (!this.opened) {
      this.opening = this.still ? 1 : Math.min(1, this.opening + dt / 0.9);
    }
    this.adapt(raw);
    this.follow(dt);
    this.fly(dt);
    this.thunder(dt);
    this.pour(dt);
    plate.draw(dt);
    this.shed(dt);
    this.frames++;
    // A page that stands on its last sky changes over once the glass is there too.
    if (!this.told && (this.opened || !this.settledView)) {
      this.told = true;
      this.onOpened?.();
    }
  }

  private isDark(): boolean {
    return this.sky.sunAltitude < -3.5;
  }

  /** The light on the glass follows the pointer. */
  private follow(dt: number): void {
    if (this.mouse.x === AWAY || this.shownMouse.x === AWAY) this.shownMouse.copy(this.mouse);
    else this.shownMouse.lerp(this.mouse, 1 - Math.exp(-dt * 6));
  }

  private fly(dt: number): void {
    const { sky, flock } = this;
    if (!this.still) flock.update(dt, sky.altitude);
    flock.uniforms.uLight.value.copy(sky.light).transformDirection(sky.camera.matrixWorldInverse);
    flock.uniforms.uSun.value.copy(sky.lightColor);
  }

  private lightning(): void {
    const { strike } = this.sky,
      s = this.storm;
    s.wait = 5 + Math.random() * 11;
    s.t = 0;
    s.near = Math.random() < 0.6;
    strike.at = 0.06 + Math.random() * 0.88;
    strike.seed = Math.random() * 50;
    this.sound.thunder(s.near);
  }

  /** Lightning every few seconds: two soft pulses at most, never a fast flicker. */
  private thunder(dt: number): void {
    const { strike, weather } = this.sky,
      s = this.storm;
    s.t += dt;
    if (weather.thunder && !this.still && (s.wait -= dt) < 0) this.lightning();
    const pulse = (from: number, fade: number) => (s.t < from ? 0 : Math.exp((from - s.t) / fade));
    strike.flash = s.t > 3 ? 0 : 0.45 * pulse(0, 0.16) + 0.8 * pulse(0.42, 0.3);
    strike.bolt = s.near && s.t < 1.2 ? pulse(0.42, 0.12) + 0.35 * pulse(0, 0.07) : 0;
  }

  /** The sky alone, without glass, to show at once on the next visit. Null while it is not at rest. */
  async snapshot(): Promise<string | null> {
    const { sky } = this;
    if (performance.now() - this.busyAt < QUIET || this.prepared !== 'yes') return null;
    if (!this.opened || sky.altitude > 250 || sky.strike.flash > 0.01 || this.plate?.fading)
      return null;
    if (this.date) return null; // not the real sky
    const shapes = this.glass.shapes.map((v) => v.y);
    this.glass.shapes.forEach((v) => v.setY(0));
    const draw = () => (this.plate ? this.plate.draw(0) : sky.render(0, this.sway));
    draw();
    const from = this.renderer.domElement;
    const copy = document.createElement('canvas');
    copy.width = Math.min(1280, from.width);
    copy.height = Math.round((copy.width * from.height) / from.width);
    copy.getContext('2d')?.drawImage(from, 0, 0, copy.width, copy.height);
    this.glass.shapes.forEach((v, i) => v.setY(shapes[i] ?? 0));
    draw();
    const jpeg = await new Promise<Blob | null>((ok) => copy.toBlob(ok, 'image/jpeg', 0.74));
    if (!jpeg) return null;
    return new Promise((ok) => {
      const reader = new FileReader();
      reader.onload = () => ok(reader.result as string);
      reader.onerror = () => ok(null);
      reader.readAsDataURL(jpeg);
    });
  }

  private hear(dt: number): void {
    const { sky } = this;
    this.sound.update(dt, {
      wind: sky.weather.wind,
      rain: sky.rainHere,
      under: sky.under,
      height: sky.altitude,
      sun: sky.sunAltitude,
      snow: sky.weather.whiteGround,
    });
  }

  private pour(dt: number): void {
    this.hear(dt);
    const k = this.renderer.getPixelRatio();
    const u = this.glass.uniforms;
    const shown = THREE.MathUtils.smoothstep(this.opening, 0.55, 1);
    this.morph = Math.min(1, this.morph + dt / MORPH);
    const part = 1 - Math.pow(1 - this.morph, 4);
    const goal = this.peek ? 1 : 0;
    this.gone = this.still
      ? goal
      : this.gone + (goal - this.gone) * (1 - Math.exp(-dt * (this.peek ? 7 : 5)));
    if (Math.abs(goal - this.gone) < 0.004) this.gone = goal;
    const lift = (1 - shown) * 50 + this.gone * 26;
    const look = this.morph < 1 || performance.now() < this.measureUntil || this.frames % 40 === 0;
    for (let i = 0; i < MAX_PANES; i++) {
      const el = this.panes[i];
      const shape = this.glass.shapes[i],
        pane = this.glass.panes[i],
        now = this.shown[i],
        from = this.from[i];
      if (!shape || !pane || !now || !from) continue;
      // Reading the page back costs a layout, so only while a window can be on the move.
      const r = look ? el?.getBoundingClientRect() : undefined;
      // A page on its way out is taken off the document before the next one has its windows: the
      // glass waits where it is.
      if (look && el && !r?.width) continue;
      if (!look && el) {
        // It is where it was.
      } else if (el && r) {
        const to: Frame = {
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          w: r.width / 2,
          h: r.height / 2,
          r: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
          there: 1,
        };
        // A window that was not there opens out of its own middle.
        const start = from.there > 0.01 ? from : { ...to, w: to.w * 0.9, h: to.h * 0.9, there: 0 };
        for (const key of ['x', 'y', 'w', 'h', 'r', 'there'] as const)
          now[key] = start[key] + (to[key] - start[key]) * part;
        // What is written on the window never sticks out of the glass on its way.
        const cut = (side: number) => `${Math.max(0, side)}px`;
        el.style.clipPath =
          this.morph < 1
            ? `inset(${cut(now.y - now.h - r.top)} ${cut(r.right - now.x - now.w)} ${cut(r.bottom - now.y - now.h)} ${cut(now.x - now.w - r.left)} round ${now.r}px)`
            : '';
      } else {
        // A window the next page does not have closes on its own middle.
        now.there = from.there * Math.max(0, 1 - part * 1.6);
        now.w = from.w * (1 - part * 0.12);
        now.h = from.h * (1 - part * 0.12);
      }
      pane.set(now.x * k, (now.y + lift) * k, now.w * k, now.h * k);
      shape.set(now.r * k, now.there * shown * (1 - this.gone), 0, 0);
    }
    const sky = this.sky;
    // Text turns light with the sky behind it, not before.
    const dark = this.plate ? this.shownDark : this.isDark();
    if (dark !== this.dark) {
      if (this.dark == null) u.uDark.value = dark ? 1 : 0;
      this.dark = dark;
      this.onTheme?.(dark);
    }
    u.uDark.value += ((dark ? 1 : 0) - u.uDark.value) * (1 - Math.exp(-dt * 4));
    u.uTime.value += dt;
    u.uRain.value = this.still ? 0 : sky.rainHere;
    u.uRipple.value.z += dt;
    u.uPointer.value.set(this.shownMouse.x * k, this.shownMouse.y * k);
    const l = sky.light.clone().transformDirection(sky.camera.matrixWorldInverse);
    const flat = Math.hypot(l.x, l.y) + 0.0001;
    u.uLight.value.set(l.x / flat, -l.y / flat, THREE.MathUtils.lerp(0.85, 0.38, sky.night));
    const c = sky.lightColor,
      peak = Math.max(c.r, c.g, c.b, 0.0001);
    u.uTint.value.setRGB(c.r / peak, c.g / peak, c.b / peak);
  }

  /** Now and then a bird loses a feather. */
  private shed(dt: number): void {
    const f = this.feather;
    if (this.feathers && !f.falling && this.opened && !this.still && (this.nextFeather -= dt) < 0) {
      const from = this.flock.locate(Math.floor(Math.random() * this.flock.count));
      if (from && from.y > -0.1) {
        f.drop(((from.x + 1) / 2) * innerWidth, ((1 - from.y) / 2) * innerHeight);
        this.nextFeather = 26 + Math.random() * 24;
      }
    }
    const { night } = this.sky;
    const tint = this.glass.uniforms.uTint.value;
    f.update(
      dt,
      tint.clone().multiplyScalar(1.5 - night * 1.1),
      new THREE.Color(0.34, 0.42, 0.52).multiplyScalar(1 - night * 0.62),
    );
    if (f.falling || this.hadFeather) this.onFeather?.(f.falling ? { x: f.x, y: f.y } : null);
    const feathered = f.falling || this.hadFeather;
    this.hadFeather = f.falling;
    const seated = this.perch.visible;
    if (this.opened && this.warm && !this.still) {
      const l = this.glass.uniforms.uLight.value;
      this.perch.update(
        dt,
        // Birds ride the edge of a window that is on the move.
        this.panes.map((el, i) => {
          const f = this.shown[i];
          return el && f ? new DOMRect(f.x - f.w, f.y - f.h, f.w * 2, f.h * 2) : null;
        }),
        this.mouse,
        l,
        tint.clone().multiplyScalar(2.6 - night * 1.9),
        new THREE.Color(0.62, 0.74, 0.9).multiplyScalar(1 - night * 0.7),
        night,
      );
    }
    // Birds hold still for much of the time, and so does their canvas.
    const pose = this.perch.pose();
    if (feathered || ((seated || this.perch.visible) && pose !== this.perched)) f.draw();
    if (pose === this.perched) return;
    this.perched = pose;
    this.onPerch?.(this.perch.guests.map((g) => (g.state === 'sit' ? { x: g.x, y: g.y } : null)));
  }

  /** Sustained slow frames: a picture instead of the whole scene, and after that no sky at all. */
  private adapt(raw: number): void {
    if (!this.opened || raw > 2000 || document.hidden) return;
    this.samples.push(raw);
    // At a few frames a second ninety of them would take too long.
    if (this.samples.length < (raw > 200 ? 20 : 90)) return;
    const typical = this.samples.sort((a, b) => a - b)[this.samples.length >> 1] ?? 16;
    this.samples = [];
    if (this.plate) {
      if (typical > 60) this.onFailed?.('slow');
    } else if (typical > 20 && !this.forced) {
      this.cost = Math.max(this.cost ?? 0, 25);
      this.remember();
      this.usual = 'picture';
    }
  }

  private remember(): void {
    if (this.cost == null) return;
    try {
      const known: Known = { cost: this.cost, at: Date.now() };
      localStorage.setItem(COST_KEY, JSON.stringify(known));
    } catch {
      // Without storage it is tried out again next time.
    }
  }

  private count(now: number, raw: number): void {
    const s = this.second;
    s.frames++;
    s.longest = Math.max(s.longest, raw);
    if (now - s.from < 1000) return;
    s.last = { fps: (s.frames * 1000) / (now - s.from), longest: s.longest };
    Object.assign(s, { from: now, frames: 0, longest: 0 });
  }

  /** What the developer panel asks for. */
  setTest(test: SkyTest | null): void {
    const at = test?.at ?? null;
    if (at !== (this.date?.getTime() ?? null)) {
      this.date = at == null ? null : new Date(at);
      this.renew(0);
    }
    this.forced = test?.mode ?? null;
  }

  play(what: SkyPlay): void {
    if (what === 'feather') this.feather.drop(innerWidth * 0.5, innerHeight * 0.1);
    else if (what === 'lightning') this.lightning();
    else this.renew(0);
  }

  stats(): SkyStats {
    const { domElement: canvas } = this.renderer,
      gl = this.renderer.getContext();
    const names = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      ...this.second.last,
      mode: this.mode,
      cost: this.cost,
      width: canvas.width,
      height: canvas.height,
      chip: String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
    };
  }
}
