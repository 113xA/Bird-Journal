import * as THREE from 'three';

import { type Effect, EFFECTS, type Kit, SONGS } from './effects';

const { clamp, smoothstep } = THREE.MathUtils;

/** What there is to hear outside. */
export interface Air {
  /** km/h */
  wind: number;
  /** As it falls here, from 0 to 1. */
  rain: number;
  /** 1 below the clouds, 0 above them. */
  under: number;
  /** The viewer's, in meters. */
  height: number;
  /** Degrees above the horizon. */
  sun: number;
  /** Snow on the ground, from 0 to 1. */
  snow: number;
}

/**
 * The air, and a sound for what is done. All of it is made here: there is no file to load. Nothing
 * exists until it is switched on.
 */
export class Sound {
  private on = false;
  private paused = false;
  private parts: ReturnType<typeof build> | null = null;
  private wait = 0;
  private nextSong = 2;
  private under = 1;
  private lastEffect = { name: '' as Effect | '', at: 0 };

  constructor() {
    document.addEventListener('visibilitychange', this.refresh);
    // Browsers keep a page silent until it is touched.
    addEventListener('pointerup', this.refresh, { passive: true });
    addEventListener('keydown', this.refresh, { passive: true });
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.refresh);
    removeEventListener('pointerup', this.refresh);
    removeEventListener('keydown', this.refresh);
    void this.parts?.ctx.close();
    this.parts = null;
  }

  set(on: boolean): void {
    this.on = on;
    this.refresh();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.refresh();
  }

  private get playing(): boolean {
    return this.on && !this.paused && !document.hidden;
  }

  private readonly refresh = () => {
    if (!this.playing) {
      if (this.parts?.ctx.state === 'running') void this.parts.ctx.suspend();
      return;
    }
    this.parts ??= build();
    if (this.parts.ctx.state !== 'running') void this.parts.ctx.resume().catch(() => undefined);
  };

  update(dt: number, air: Air): void {
    this.under = air.under;
    if (!this.parts || !this.playing) return;
    this.sing(dt, air);
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.25;
    const { ctx, loops, tone } = this.parts;
    const at = ctx.currentTime;
    const set = (loop: keyof typeof loops, loud: number) =>
      loops[loop].setTargetAtTime(loud, at, 1);
    // There is always some wind above the clouds.
    const blow = clamp(air.wind / 70 + (1 - air.under) * 0.15, 0, 1);
    const near = (top: number) => 1 - smoothstep(air.height, top * 0.4, top);
    // Little is left of noise after its high tones are taken out, so these are large.
    set('wind', 0.2 + 0.7 * blow);
    tone.frequency.setTargetAtTime(260 + 520 * blow, at, 1.2);
    set('rain', 0.16 * air.rain);
    set('leaves', near(520) * (0.012 + 0.1 * blow) * (1 - 0.6 * air.snow));
    set('river', near(420) * 0.075);
    set('thin', (1 - air.under) * 0.3);
    const dark = 1 - smoothstep(air.sun, -9, -3);
    const dry = 1 - Math.max(air.snow, smoothstep(air.rain, 0, 0.2), smoothstep(air.wind, 25, 50));
    set('crickets', near(600) * dark * dry * 0.02);
  }

  /** Small birds far off, by day: most of all while the sun is low. */
  private sing(dt: number, air: Air): void {
    if ((this.nextSong -= dt) > 0) return;
    const low = 1 - smoothstep(Math.abs(air.sun - 4), 4, 14);
    this.nextSong = (0.6 + Math.random() * 5) * (1.6 - low);
    const loud =
      smoothstep(air.sun, -5, 0) *
      (1 - smoothstep(air.height, 150, 1000)) *
      (1 - 0.85 * smoothstep(air.rain, 0.1, 0.5)) *
      (1 - 0.6 * air.snow);
    const song = SONGS[Math.floor(Math.random() * SONGS.length)];
    if (loud < 0.03 || !song) return;
    song(this.kit(loud * (0.03 + Math.random() * 0.07), Math.random() * 1.6 - 0.8));
  }

  effect(name: Effect): void {
    const p = this.parts;
    if (!p || p.ctx.state !== 'running') return;
    const now = p.ctx.currentTime;
    // Not twice at once, and a held key does not rattle.
    if (this.lastEffect.name === name && now - this.lastEffect.at < 0.06) return;
    this.lastEffect = { name, at: now };
    EFFECTS[name](this.kit(0.8, 0));
  }

  /** The sound comes after the light, the farther the later and the softer. */
  thunder(near: boolean): void {
    const p = this.parts;
    if (!p || p.ctx.state !== 'running') return;
    const at = p.ctx.currentTime + (near ? 0.9 + Math.random() : 2.5 + Math.random() * 2.5);
    const loud = (near ? 4 : 5) * (0.35 + 0.65 * this.under);
    const { gain, filter } = this.burst(at, near ? 5 : 6.5, 'lowpass', near ? 420 : 150, p.out);
    filter.frequency.exponentialRampToValueAtTime(60, at + 4);
    gain.setValueAtTime(0, at);
    gain.linearRampToValueAtTime(loud, at + (near ? 0.06 : 0.7));
    // It rolls: a few more swells on the way out.
    for (let i = 1; i < 5; i++)
      gain.linearRampToValueAtTime((loud * (0.35 + Math.random() * 0.5)) / i, at + 0.7 + i * 0.75);
    gain.linearRampToValueAtTime(0, at + (near ? 5 : 6.5));
  }

  /** So many birds take off. */
  wings(birds: number): void {
    const p = this.parts;
    if (!p || p.ctx.state !== 'running') return;
    for (let b = 0; b < birds; b++) {
      const from = p.ctx.currentTime + 0.02 + b * (0.05 + Math.random() * 0.09);
      const beat = 0.07 + Math.random() * 0.03,
        beats = 7 + Math.floor(Math.random() * 5),
        long = beat * (beats + 1);
      const { gain } = this.burst(from, long, 'bandpass', 700 + Math.random() * 700, p.out);
      gain.setValueAtTime(0, from);
      for (let i = 0; i < beats; i++) {
        const at = from + i * beat;
        gain.linearRampToValueAtTime(0.22 * Math.pow(1 - i / beats, 1.3), at + beat * 0.3);
        gain.linearRampToValueAtTime(0.004, at + beat * 0.95);
      }
      gain.linearRampToValueAtTime(0, from + long);
    }
  }

  /** The tools for one sound: all of it so loud, and from one side (-1 left, 1 right). */
  private kit(volume: number, side: number): Kit {
    const { ctx, out } = this.parts ?? build();
    const now = ctx.currentTime + 0.005;
    const place = new StereoPannerNode(ctx, { pan: side });
    place.connect(out);
    // Never exactly the same twice.
    const tune = 0.96 + Math.random() * 0.08;
    const note = (
      at: number,
      long: number,
      from: number,
      to: number,
      loud: number,
      rise: number,
    ) => {
      const start = now + at;
      const tone = new OscillatorNode(ctx, { frequency: from * tune });
      const gain = new GainNode(ctx, { gain: 0 });
      tone.frequency.setValueAtTime(from * tune, start);
      tone.frequency.exponentialRampToValueAtTime(to * tune, start + long);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(loud * volume, start + rise);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + long);
      tone.connect(gain).connect(place);
      tone.start(start);
      tone.stop(start + long + 0.02);
      return tone;
    };
    return {
      knock: (at, pitches, fade, loud) => {
        pitches.forEach((pitch, i) =>
          note(at, fade * (4 - i), pitch, pitch * 0.97, loud / (1 + i * 1.3), 0.002),
        );
      },
      drop: (at, pitch, loud) => {
        note(at, 0.2, pitch, pitch * 1.75, loud, 0.006);
      },
      brush: (at, long, from, to, loud, narrow = 0.9) => {
        const start = now + at;
        const { gain, filter } = this.burst(start, long, 'bandpass', from * tune, place, narrow);
        filter.frequency.exponentialRampToValueAtTime(to * tune, start + long);
        gain.setValueAtTime(0, start);
        // A narrow band of noise is much softer than a tone.
        gain.linearRampToValueAtTime(loud * volume * 3.5, start + long * 0.35);
        gain.linearRampToValueAtTime(0, start + long);
      },
      whistle: (at, long, from, to, loud, warble = 0) => {
        const tone = note(at, long, from, to, loud, Math.min(0.02, long * 0.3));
        if (!warble) return;
        const shake = new OscillatorNode(ctx, { frequency: warble });
        shake.connect(new GainNode(ctx, { gain: from * 0.06 })).connect(tone.frequency);
        shake.start(now + at);
        shake.stop(now + at + long);
      },
    };
  }

  /** A stretch of noise through a filter; it cleans up after itself. */
  private burst(
    at: number,
    seconds: number,
    type: BiquadFilterType,
    frequency: number,
    to: AudioNode,
    narrow = 0.8,
  ) {
    const { ctx, noise } = this.parts ?? build();
    const source = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
    const filter = new BiquadFilterNode(ctx, { type, frequency, Q: narrow });
    const volume = new GainNode(ctx, { gain: 0 });
    source.connect(filter).connect(volume).connect(to);
    filter.frequency.setValueAtTime(frequency, at);
    source.start(at, Math.random() * 3);
    source.stop(at + seconds + 0.05);
    return { gain: volume.gain, filter };
  }
}

const NOISE_S = 5;

function build() {
  const ctx = new AudioContext();
  const noise = ctx.createBuffer(1, ctx.sampleRate * NOISE_S, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  // Bursts of thunder and wings together never clip.
  const out = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 6 });
  out.connect(ctx.destination);

  /** A gain that slow or quick waves, which never line up, move up and down. */
  const moving = (middle: number, waves: [frequency: number, depth: number][]) => {
    const node = new GainNode(ctx, { gain: middle });
    for (const [frequency, depth] of waves) {
      const wave = new OscillatorNode(ctx, { frequency });
      wave.connect(new GainNode(ctx, { gain: depth })).connect(node.gain);
      wave.start();
    }
    return node;
  };
  /** Noise without end, silent until its gain is set. */
  const loop = (type: BiquadFilterType, frequency: number, Q: number, via: GainNode) => {
    const filter = new BiquadFilterNode(ctx, { type, frequency, Q });
    const source = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
    const volume = new GainNode(ctx, { gain: 0 });
    source.connect(filter).connect(volume).connect(via).connect(out);
    source.start(0, Math.random() * NOISE_S);
    return { gain: volume.gain, filter };
  };
  const gusts = (depth: number) =>
    moving(0.65, [
      [0.071, 0.22 * depth],
      [0.19, 0.13 * depth],
    ]);
  const wind = loop('lowpass', 260, 0.6, gusts(1));
  const rain = loop('bandpass', 2600, 0.35, moving(1, []));
  const leaves = loop('bandpass', 4200, 0.6, gusts(1.4));
  // Water tumbles: several quick waves at once.
  const river = loop(
    'bandpass',
    720,
    0.9,
    moving(0.7, [
      [2.3, 0.12],
      [3.7, 0.1],
      [6.1, 0.08],
    ]),
  );
  const thin = loop('bandpass', 1150, 9, gusts(1.3));

  // Two crickets that do not keep time with each other.
  const crickets = new GainNode(ctx, { gain: 0 });
  crickets.connect(out);
  for (const [pitch, beat, song, pan] of [
    [4350, 27, 1.9, -0.5],
    [4720, 31, 1.3, 0.6],
  ] as const) {
    const tone = new OscillatorNode(ctx, { frequency: pitch });
    const chirps = moving(0.25, [[beat, 0.25]]);
    const pauses = moving(0.4, [[song, 0.6]]);
    tone
      .connect(chirps)
      .connect(pauses)
      .connect(new StereoPannerNode(ctx, { pan }))
      .connect(crickets);
    tone.start();
  }
  const loops = {
    wind: wind.gain,
    rain: rain.gain,
    leaves: leaves.gain,
    river: river.gain,
    thin: thin.gain,
    crickets: crickets.gain,
  };
  return { ctx, noise, out, loops, tone: wind.filter };
}
