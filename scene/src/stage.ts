import * as THREE from 'three';

import type { RarityLevel } from '@/domain/rarity/score';

import { compiled } from './compile';
import { handheld } from './device';
import { Feather } from './feather';
import { Perch } from './perch';
import { Flock } from './flock';
import { GlassPass, MAX_PANES } from './glass';
import { Plate } from './plate';
import { Sky } from './sky';

/** Heights in meters for each rarity, from the first bird of the level to the last, and the tilt of the view. */
const HEIGHT: Record<RarityLevel, [number, number, number]> = {
  common: [125, 900, 0.13],
  uncommon: [3300, 4600, 0.03],
  rare: [5600, 8600, 0.03],
  veryRare: [11000, 17000, 0.04],
  exceptional: [32000, 64000, 0.0],
};

const NO_SWAY = new THREE.Vector2();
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

/** Drawings of the whole scene that make one picture: the clouds come together over some thirty. */
const DRAWINGS = 30;
/** Enough to look at. The others follow when the reader is at rest. */
const ROUGH = 10;
/** Milliseconds between two of them while the page is in use, and between two pictures. */
const PACE = 130;
const RENEW = 4 * 60_000;
/**
 * A drawing of the whole scene holds up a tablet's screen, so none is made until the reader has left
 * the page alone for this long.
 */
const QUIET = 4000;
/** Another height is what the reader asked for: it only waits until the page is at rest. */
const SOON = 600;

/** The resolution this device settled on, so that it is not worked out again on every visit. */
const PACE_KEY = 'bj-sky-pace';
const WEEK = 7 * 86_400_000;
interface Pace {
  scale: number;
  picture: boolean;
  at: number;
}
function knownPace(): Pace | null {
  try {
    const known = JSON.parse(localStorage.getItem(PACE_KEY) ?? 'null') as Pace | null;
    return known && Date.now() - known.at < WEEK ? known : null;
  } catch {
    return null;
  }
}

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
  onFailed: ((why: 'broken' | 'slow') => void) | null = null;
  onFeather: ((at: { x: number; y: number } | null) => void) | null = null;
  /** Where the birds on the windows are, one entry per kind; null while it is not sitting. */
  onPerch: ((birds: ({ x: number; y: number } | null)[]) => void) | null = null;
  /** A picture of the sky, and half the frames at rest. */
  private readonly handheld = handheld;
  /** Resolution, lowered while the device cannot keep up. */
  scale = this.handheld ? 0.78 : 1;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly sway = new THREE.Vector2();
  private readonly mouse = new THREE.Vector2(innerWidth * 0.33, innerHeight * 0.4);
  private readonly shownMouse = new THREE.Vector2(innerWidth * 0.33, innerHeight * 0.4);
  private goal = { altitude: 900, pitch: 0.14 };
  private dark: boolean | null = null;
  private opening = 0;
  private warm = false;
  private last = 0;
  private raf = 0;
  private samples: number[] = [];
  private before: number | null = null;
  private better = 1;
  private settled = false;
  private nextFeather = 9;
  private hadFeather = false;
  private frames = 0;
  private storm = { wait: 3, t: 9, near: true };
  /** The sky as a picture that is renewed now and then, where the real one is too much. */
  private plate: Plate | null = null;
  private drawings = ROUGH;
  /** This picture is a rough one, and the reader is waiting for it. */
  private rough = true;
  private lastDrawing = 0;
  private renewAt = 0;
  /** The same, because the reader climbed to another height. */
  private moveAt = 0;
  private level: RarityLevel = 'common';
  /** The level that is on the picture. */
  private drawnLevel: RarityLevel = 'common';
  /** How high the sky on the screen was drawn: a picture lags behind the view. */
  private shownAltitude = 0;
  /** The shaders are there. */
  private prepared: 'no' | 'busy' | 'yes' = 'no';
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
      if (!this.feather.falling && Math.random() < 0.35) this.feather.drop(x, y);
    };
    void this.feather.warm().then(() => {
      this.warm = true;
    });
    this.sky.still = this.still;
    // A page that already shows its last sky goes on from there; else the view comes down on the land.
    const there = this.still || this.settledView || this.handheld;
    this.sky.altitude = there ? 125 : 100;
    this.sky.pitch = there ? HEIGHT.common[2] : 0.42;
    const known = this.handheld ? null : knownPace();
    if (known) {
      this.scale = known.scale;
      this.settled = true;
    }
    if (this.handheld || known?.picture) this.freeze();
    this.resize();
    addEventListener('resize', this.resize);
    addEventListener('pointermove', this.point, { passive: true });
    addEventListener('pointerdown', this.point, { passive: true });
    addEventListener('pointerup', this.lift, { passive: true });
    addEventListener('pointercancel', this.lift, { passive: true });
    document.addEventListener('scroll', this.scrolled, { passive: true, capture: true });
    document.addEventListener('input', this.touch, { passive: true, capture: true });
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
    document.removeEventListener('input', this.touch, { capture: true });
    this.watch.disconnect();
    this.plate?.dispose();
    document.removeEventListener('visibilitychange', this.wake);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.lost);
    this.setPanes([]);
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

  /** From here on the sky is a picture. */
  private freeze(): void {
    this.plate = new Plate(this.renderer, this.sky, this.glass);
    this.begin(true);
    this.scale = Math.min(this.scale, 0.78);
    this.settled = false;
    this.sky.jump();
  }

  /** Starts a picture from nothing. */
  private begin(rough: boolean): void {
    this.rough = rough;
    this.drawings = rough ? ROUGH : DRAWINGS;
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
        sky.render(0, NO_SWAY);
        sky.drawBirds();
        this.plate?.warm();
      });
      // Some passes find out in one drawing what the next one needs.
    } while (count() > before);
    sky.jump();
    this.prepared = 'yes';
  }

  /** Asks for a new picture of the sky, that many milliseconds from now. */
  private renew(wait: number): void {
    this.renewAt = Math.min(this.renewAt || Infinity, performance.now() + wait);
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
    const [low, high, pitch] = HEIGHT[level];
    this.goal = { altitude: low * Math.pow(high / low, part), pitch };
    this.level = level;
    if (!this.plate) return;
    // A picture serves for all heights that look alike, and waits until the reader stops scrolling.
    const near = Math.abs(Math.log(this.goal.altitude / this.sky.altitude)) < 0.5;
    const far = !near || level !== this.drawnLevel;
    this.moveAt = far ? performance.now() + 450 : 0;
  }

  setPaused(paused: boolean): void {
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
    if (this.raf) this.onFailed?.('broken');
  };

  private readonly wake = () => {
    this.last = 0;
    this.touch();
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

  /** The reader is doing something: no heavy drawing for a while. */
  readonly touch = () => {
    this.busyAt = performance.now();
  };

  private readonly scrolled = () => {
    this.busyAt = performance.now();
    this.measure();
  };

  private readonly resize = () => {
    const w = innerWidth,
      h = innerHeight;
    // Text is ordinary page text, so the sky can stop at 2.6 million pixels without looking soft.
    const full = Math.min(devicePixelRatio, 1.5, Math.sqrt(2.6e6 / (w * h)));
    this.renderer.setPixelRatio(full * this.scale);
    this.sky.quality = this.scale < 0.6 ? 'low' : this.scale < 0.8 ? 'medium' : 'high';
    // Light shafts are nearly half the cost of a frame, so a slower computer loses them first.
    this.sky.clouds.lightShafts = this.scale === 1;
    this.renderer.setSize(w, h, false);
    this.sky.setSize(w, h);
    this.sky.lightAt = w > 1000 ? 0.315 : 0.5;
    this.glass.uniforms.uScale.value = this.renderer.getPixelRatio();
    this.feather.setSize(w, h, this.handheld ? 1.5 : 2);
    this.perched = '';
    this.measure();
    if (this.plate) {
      this.plate.resized();
      this.begin(true);
      this.renewAt = 0;
    }
  };

  private readonly frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    if (!this.sky.ready) return;
    if (this.prepared === 'no') void this.prepare();
    if (this.prepared !== 'yes') return;
    const raw = this.last ? now - this.last : 16;
    const calm =
      this.handheld && this.opened && this.morph === 1 && this.gone === (this.peek ? 1 : 0);
    if (calm && raw < 28) return;
    this.last = now;
    const dt = Math.min(0.05, raw / 1000);
    if (this.plate) {
      this.picture(this.plate, dt, now, calm ? raw - 16.7 : raw);
      return;
    }
    this.adapt(calm ? raw - 16.7 : raw);
    if (!this.opened) {
      this.opening = this.still
        ? 1
        : Math.min(1, this.opening + dt / (this.settledView ? 0.9 : 2.8));
    }

    const sky = this.sky;
    // Climb in equal ratios, so near the ground and near space feel alike.
    const rise = 1 - Math.exp(-dt * (this.opened ? 1.5 : 0.75));
    sky.altitude *= Math.exp(Math.log(this.goal.altitude / sky.altitude) * (this.still ? 1 : rise));
    sky.pitch += (this.goal.pitch - sky.pitch) * (this.still ? 1 : rise);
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

  /** One frame of a sky that is a picture. */
  private picture(plate: Plate, dt: number, now: number, raw: number): void {
    const { sky } = this;
    // Without a last sky on the page there is nothing to look at yet: then the first picture goes on.
    const shown = plate.ready || this.settledView;
    const due = (at: number) => at > 0 && now > at;
    const move = due(this.moveAt);
    const rest = move || (this.rough && this.drawings > 0) ? SOON : QUIET;
    const busy =
      shown &&
      (now - this.busyAt < rest || (plate.ready && (this.morph < 1 || this.gone % 1 !== 0)));
    if ((due(this.renewAt) || move) && !plate.fading && !busy) {
      this.renewAt = this.moveAt = 0;
      this.begin(move);
      sky.jump();
    } else if (this.rough && this.drawings === 0 && !plate.fading && !busy) {
      // The clouds of the rough picture go on coming together.
      this.rough = false;
      this.drawings = DRAWINGS - ROUGH;
    }
    let drew = false;
    if (this.drawings > 0 && !plate.fading) {
      const pace = plate.ready ? PACE : this.settledView ? PACE / 2 : 0;
      if (!busy && now - this.lastDrawing > pace) {
        drew = true;
        sky.altitude = this.goal.altitude;
        sky.pitch = this.goal.pitch;
        sky.setTime(this.date ?? new Date());
        // The clouds catch up with the time since the last picture, then come together.
        const passed = Math.min(60, (now - this.lastDrawing) / 1000);
        const first = this.drawings === (this.rough ? ROUGH : DRAWINGS);
        if (first) this.drawnLevel = this.level;
        sky.render(this.still ? 0 : first ? passed : 1 / 20, NO_SWAY);
        this.lastDrawing = now;
        if (--this.drawings === 0) {
          plate.take();
          this.shownAltitude = sky.altitude;
          this.renew(RENEW);
        }
      }
    }
    if (!plate.ready && !plate.fading) return; // nothing to look at yet
    if (!this.opened) {
      this.opening = this.still ? 1 : Math.min(1, this.opening + dt / 0.9);
    }
    if (!drew && this.drawings === 0) this.adapt(raw);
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

  /** Lightning every few seconds: two soft pulses at most, never a fast flicker. */
  private thunder(dt: number): void {
    const { strike, weather } = this.sky,
      s = this.storm;
    s.t += dt;
    if (weather.thunder && !this.still && (s.wait -= dt) < 0) {
      s.wait = 5 + Math.random() * 11;
      s.t = 0;
      s.near = Math.random() < 0.6;
      strike.at = 0.06 + Math.random() * 0.88;
      strike.seed = Math.random() * 50;
    }
    const pulse = (from: number, fade: number) => (s.t < from ? 0 : Math.exp((from - s.t) / fade));
    strike.flash = s.t > 3 ? 0 : 0.45 * pulse(0, 0.16) + 0.8 * pulse(0.42, 0.3);
    strike.bolt = s.near && s.t < 1.2 ? pulse(0.42, 0.12) + 0.35 * pulse(0, 0.07) : 0;
  }

  /** The sky alone, without glass, to show at once on the next visit. Null while it is not at rest. */
  snapshot(): string | null {
    const { sky } = this;
    if (performance.now() - this.busyAt < QUIET) return null;
    if (!this.opened || sky.altitude > 250 || sky.strike.flash > 0.01 || this.plate?.fading)
      return null;
    const shapes = this.glass.shapes.map((v) => v.y);
    this.glass.shapes.forEach((v) => v.setY(0));
    const draw = () => (this.plate ? this.plate.draw(0) : sky.render(0, this.sway));
    draw();
    const from = this.renderer.domElement;
    const copy = document.createElement('canvas');
    copy.width = Math.min(1440, from.width);
    copy.height = Math.round((copy.width * from.height) / from.width);
    copy.getContext('2d')?.drawImage(from, 0, 0, copy.width, copy.height);
    this.glass.shapes.forEach((v, i) => v.setY(shapes[i] ?? 0));
    draw();
    return copy.toDataURL('image/jpeg', 0.74);
  }

  private pour(dt: number): void {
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
    const altitude = this.plate ? this.shownAltitude : sky.altitude;
    const dark = sky.sunAltitude < -3.5 || altitude > 24000;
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

  /**
   * Sustained slow frames lower the resolution. If that does not help, the browser is holding the
   * frame rate back and not the scene, so the full resolution comes back for good.
   */
  private adapt(raw: number): void {
    if (!this.opened || raw > 2000 || document.hidden) return;
    this.samples.push(raw);
    // At a few frames a second ninety of them would take too long.
    if (this.samples.length < (raw > 200 ? 20 : 90)) return;
    const typical = this.samples.sort((a, b) => a - b)[this.samples.length >> 1] ?? 16;
    this.samples = [];
    if (this.plate) {
      // Even a picture is too much.
      if (typical > 60) this.onFailed?.('slow');
      return;
    }
    if (this.settled) {
      // Fast enough before, but not today: on battery, for example. Only for this visit.
      if (typical > 45) {
        this.freeze();
        this.resize();
      }
      return;
    }
    if (this.before != null && typical > this.before * 0.88) {
      this.scale = this.better;
      if (typical > 45) {
        this.freeze();
        this.remember(true);
      } else this.settle();
      this.resize();
    } else if (typical > 21 && this.scale > 0.5) {
      this.before = typical;
      this.better = this.scale;
      this.scale -= 0.18;
      this.resize();
    } else {
      if (typical > 45) {
        this.freeze();
        this.remember(true);
        this.resize();
      } else this.settle();
      this.before = null;
    }
  }

  /**
   * Keeps this resolution. Another one means other shaders, and compiling those stops the page for a
   * second or two: not for one slow moment later on.
   */
  private settle(): void {
    this.settled = true;
    this.remember(false);
  }

  private remember(picture: boolean): void {
    if (this.handheld) return;
    const pace: Pace = { scale: this.scale, picture, at: Date.now() };
    try {
      localStorage.setItem(PACE_KEY, JSON.stringify(pace));
    } catch {
      // Without storage it is worked out again next time.
    }
  }

  /** Milliseconds the GPU needs for a frame, for checks from the console. */
  time(n = 12): number {
    const gl = this.renderer.getContext();
    const px = new Uint8Array(4);
    const run = () => {
      this.sky.render(0.016, this.sway);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    };
    run();
    run();
    const t = performance.now();
    for (let i = 0; i < n; i++) run();
    return (performance.now() - t) / n;
  }
}
