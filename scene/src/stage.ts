import * as THREE from 'three';

import type { RarityLevel } from '@/domain/rarity/score';

import { Feather } from './feather';
import { Perch } from './perch';
import { Flock } from './flock';
import { GlassPass, MAX_PANES } from './glass';
import { Sky } from './sky';

/** Heights in meters for each rarity, from the first bird of the level to the last, and the tilt of the view. */
const HEIGHT: Record<RarityLevel, [number, number, number]> = {
  common: [125, 900, 0.13],
  uncommon: [3300, 4600, 0.03],
  rare: [5600, 8600, 0.03],
  veryRare: [11000, 17000, 0.04],
  exceptional: [32000, 64000, 0.0],
};

/** Everything that moves behind and in front of the page. */
export class Stage {
  readonly sky: Sky;
  readonly flock: Flock;
  readonly glass = new GlassPass();
  readonly feather: Feather;
  readonly perch: Perch;
  /** Windows to pour in glass. */
  panes: HTMLElement[] = [];
  /** Null: the real time. */
  date: Date | null = null;
  onTheme: ((dark: boolean) => void) | null = null;
  onOpened: (() => void) | null = null;
  onFeather: ((at: { x: number; y: number } | null) => void) | null = null;
  /** Where the birds on the windows are, one entry per kind; null while it is not sitting. */
  onPerch: ((birds: ({ x: number; y: number } | null)[]) => void) | null = null;
  frameMs = 16;
  /** Resolution, lowered while the device cannot keep up. */
  scale = 1;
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

  constructor(back: HTMLCanvasElement, front: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas: back,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
    });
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
    this.sky.altitude = this.still ? 125 : 100;
    this.sky.pitch = this.still ? 0.17 : 0.42;
    this.resize();
    addEventListener('resize', this.resize);
    addEventListener('pointermove', this.point, { passive: true });
    document.addEventListener('visibilitychange', this.wake);
    this.raf = requestAnimationFrame(this.frame);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.resize);
    removeEventListener('pointermove', this.point);
    document.removeEventListener('visibilitychange', this.wake);
    this.sky.dispose();
    this.feather.dispose();
    this.renderer.dispose();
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

  private readonly wake = () => {
    this.last = 0;
  };

  private readonly point = (e: PointerEvent) => {
    this.mouse.set(e.clientX, e.clientY);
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
    this.feather.setSize(w, h);
  };

  private readonly frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    if (!this.sky.ready) return;
    const raw = this.last ? now - this.last : 16;
    this.last = now;
    const dt = Math.min(0.05, raw / 1000);
    this.frameMs += (raw - this.frameMs) * 0.05;
    this.adapt(raw);
    if (!this.opened) {
      this.opening = this.still ? 1 : Math.min(1, this.opening + dt / 2.8);
      if (this.opened) this.onOpened?.();
    }

    const sky = this.sky;
    // Climb in equal ratios, so near the ground and near space feel alike.
    const rise = 1 - Math.exp(-dt * (this.opened ? 1.5 : 0.75));
    sky.altitude *= Math.exp(Math.log(this.goal.altitude / sky.altitude) * (this.still ? 1 : rise));
    sky.pitch += (this.goal.pitch - sky.pitch) * (this.still ? 1 : rise);
    sky.setTime(this.date ?? new Date());

    const ease = 1 - Math.exp(-dt * 6);
    this.shownMouse.lerp(this.mouse, ease);
    if (!this.still)
      this.sway.set(this.shownMouse.x / innerWidth - 0.5, this.shownMouse.y / innerHeight - 0.5);

    if (!this.still) this.flock.update(dt, sky.altitude);
    this.flock.uniforms.uLight.value
      .copy(sky.light)
      .transformDirection(sky.camera.matrixWorldInverse);
    this.flock.uniforms.uSun.value.copy(sky.lightColor);

    this.pour(dt);
    sky.render(this.still ? 0 : dt, this.sway);
    this.shed(dt);
  };

  private pour(dt: number): void {
    const k = this.renderer.getPixelRatio();
    const u = this.glass.uniforms;
    const shown = THREE.MathUtils.smoothstep(this.opening, 0.55, 1);
    for (let i = 0; i < MAX_PANES; i++) {
      const el = this.panes[i];
      const shape = this.glass.shapes[i],
        pane = this.glass.panes[i];
      if (!shape || !pane) continue;
      if (!el) {
        shape.y = 0;
        continue;
      }
      const r = el.getBoundingClientRect();
      const lift = (1 - shown) * 50;
      pane.set(
        (r.left + r.width / 2) * k,
        (r.top + r.height / 2 + lift) * k,
        (r.width / 2) * k,
        (r.height / 2) * k,
      );
      shape.set(parseFloat(getComputedStyle(el).borderTopLeftRadius) * k, shown, 0, 0);
    }
    const sky = this.sky;
    const dark = sky.sunAltitude < -3.5 || sky.altitude > 24000;
    if (dark !== this.dark) {
      if (this.dark == null) u.uDark.value = dark ? 1 : 0;
      this.dark = dark;
      this.onTheme?.(dark);
    }
    u.uDark.value += ((dark ? 1 : 0) - u.uDark.value) * (1 - Math.exp(-dt * 4));
    u.uTime.value += dt;
    u.uRipple.value.z += dt;
    u.uPointer.value.set(this.shownMouse.x * k, this.shownMouse.y * k);
    u.uVeil.value = THREE.MathUtils.smoothstep(this.opening, 0, 0.35);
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
    if (!f.falling && this.opened && !this.still && (this.nextFeather -= dt) < 0) {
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
        this.panes.map((e) => e.getBoundingClientRect()),
        this.mouse,
        l,
        tint.clone().multiplyScalar(2.6 - night * 1.9),
        new THREE.Color(0.62, 0.74, 0.9).multiplyScalar(1 - night * 0.7),
      );
    }
    if (feathered || seated || this.perch.visible) f.draw();
    this.onPerch?.(this.perch.guests.map((g) => (g.state === 'sit' ? { x: g.x, y: g.y } : null)));
  }

  /**
   * Sustained slow frames lower the resolution. If that does not help, the browser is holding the
   * frame rate back and not the scene, so the full resolution comes back for good.
   */
  private adapt(raw: number): void {
    if (this.settled || !this.opened || raw > 200 || document.hidden) return;
    this.samples.push(raw);
    if (this.samples.length < 90) return;
    const typical = this.samples.sort((a, b) => a - b)[45] ?? 16;
    this.samples = [];
    if (this.before != null && typical > this.before * 0.88) {
      this.scale = this.better;
      this.settled = true;
      this.resize();
    } else if (typical > 21 && this.scale > 0.45) {
      this.before = typical;
      this.better = this.scale;
      this.scale -= 0.18;
      this.resize();
    } else this.before = null;
  }

  /** Milliseconds the GPU needs for a frame, for checks from the console. */
  measure(n = 12): number {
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
