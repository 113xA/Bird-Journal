import * as THREE from 'three';

/** Pixels for one unit of the bird; a songbird is about 1.2 units from bill to tail. */
const SIZE = 68;
const HALF = 1.15;

type State = 'away' | 'in' | 'sit' | 'out';

/** What a bird does by itself, and with a neighbor. */
type Solo = 'preen' | 'stretch' | 'flutter' | 'flick' | 'sing' | 'wipe' | 'nap';
type Pair = 'bow' | 'duet' | 'feed' | 'huddle' | 'leap' | 'tag' | 'quarrel';

/** Seconds each takes. */
const SPAN: Record<Solo | Pair, number> = {
  preen: 3.4,
  stretch: 1.9,
  flutter: 0.9,
  flick: 1.1,
  sing: 3.8,
  wipe: 1.6,
  nap: 9,
  bow: 3.6,
  duet: 5.4,
  feed: 3,
  huddle: 11,
  leap: 1.6,
  tag: 6,
  quarrel: 2.2,
};
/** How far apart two birds stand for it, in pixels. */
const APART: Record<Pair, number> = {
  bow: 92,
  duet: 96,
  feed: 70,
  huddle: 44,
  leap: 84,
  tag: 90,
  quarrel: 80,
};

interface Act {
  name: Solo | Pair;
  /** Seconds since it began; below 0 while the two still hop toward each other. */
  t: number;
  /** Seconds before they give up on reaching each other. */
  patience: number;
  other: Guest | null;
  leads: boolean;
  /** Where it stands for it, along the window in pixels. */
  spot: number;
  side: 1 | -1;
  done: number;
}

const bump = (t: number, at: number, width: number) =>
  Math.max(0, 1 - Math.abs((t - at) / width)) ** 0.6;
const pick = <T>(from: readonly T[]): T => from[Math.floor(Math.random() * from.length)]!;

interface Seed {
  mesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** The window it lies on, once it has landed. */
  pane: number | null;
  age: number;
  live: boolean;
}

interface Guest {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  state: State;
  /** Seconds left in this state. */
  left: number;
  span: number;
  pane: number;
  /** Where along the window's edge, 0 to 1. */
  at: number;
  far: THREE.Vector2;
  /** Where it sits, or sat last. */
  seat: THREE.Vector2;
  facing: 1 | -1;
  turn: number;
  look: number;
  lookGoal: number;
  nextLook: number;
  hop: number;
  /** Hops still to come, and how far each one carries. */
  hops: number;
  stride: number;
  peck: number;
  food: Seed | null;
  fluff: number;
  nod: number;
  beat: number;
  act: Act | null;
  /** Wings held open while it sits, bill open, tail up: 0 to 1. */
  flap: number;
  gape: number;
  flick: number;
  /** How high it arcs on its way to another place on a window. */
  arc: number;
  x: number;
  y: number;
}

const vertexShader = `out vec2 vP;
  void main() {
    vP = vec2(position.x, -position.y) * ${(HALF * 2).toFixed(2)} + vec2(0.0, ${(HALF - 0.42).toFixed(2)});
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const fragmentShader = `precision highp float; in vec2 vP; out vec4 c;
  uniform mat3 uTurn; uniform vec3 uLight, uSun, uAir;
  uniform float uPeck, uFluff, uNod, uLook, uFly, uTuck, uGape, uBeat, uTail, uPixel, uAlpha; uniform int uKind;
  float h(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); }
  float n3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float smin(float a, float b, float k) { float t = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, t) - k * t * (1.0 - t); }
  float ell(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.0) / max(b, 1e-4); }
  float cone(vec3 p, vec3 a, vec3 b, float r1, float r2) {
    vec3 ab = b - a; float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0); return length(p - a - ab * t) - mix(r1, r2, t);
  }
  vec2 rot(vec2 v, float a) { float s = sin(a), k = cos(a); return vec2(k * v.x - s * v.y, s * v.x + k * v.y); }
  const vec3 HEAD = vec3(0.225, 0.70, 0.0);
  vec3 headward(vec3 p) { vec3 q = p - HEAD; q.xz = rot(q.xz, uLook); q.xy = rot(q.xy, uNod); return q; }
  // Pecking tips everything above the legs forward.
  vec3 bent(vec3 p) { const vec3 hip = vec3(-0.02, 0.27, 0.0); p -= hip; p.xy = rot(p.xy, uPeck * 1.15); return p + hip; }
  // x: distance, y: part (0 body, 1 wing, 2 bill, 3 leg, 4 tail)
  vec2 scene(vec3 p) {
    vec3 legs = vec3(p.x, p.y, abs(p.z)); p = bent(p);
    vec3 m = vec3(p.x, p.y, abs(p.z));
    vec3 b = p - vec3(0.0, 0.42, 0.0); b.xy = rot(b.xy, -0.52);
    float body = ell(b, vec3(0.315, 0.205, 0.19));
    body = smin(body, ell(p - vec3(0.13, 0.50, 0.0), vec3(0.17, 0.19, 0.165)), 0.08);
    vec3 q = headward(p);
    float head = ell(q, vec3(0.150, 0.138, 0.132));
    float d = smin(body, head, 0.11) - uFluff * 0.030;
    vec2 r = vec2(d, 0.0);
    float bill = cone(q, vec3(0.125, -0.010, 0.0), vec3(uKind == 2 ? 0.285 : 0.225, -0.030, 0.0), 0.034, 0.004);
    if (uGape > 0.01) bill = min(bill, cone(q, vec3(0.120, -0.022, 0.0), vec3(uKind == 2 ? 0.262 : 0.206, -0.035 - 0.085 * uGape, 0.0), 0.026, 0.004));
    if (bill < r.x) r = vec2(bill, 2.0);
    vec3 t = p - vec3(-0.22, 0.31, 0.0); t.xy = rot(t.xy, -0.42 + uTail);
    float tail = length(max(abs(t - vec3(-0.22, 0.0, 0.0)) - vec3(0.23, 0.004, 0.030 + 0.030 * smoothstep(0.0, -0.4, t.x) + 0.05 * uFly), 0.0)) - 0.012;
    if (tail < r.x) r = vec2(smin(tail, r.x, 0.03), 4.0);
    if (uFly < 0.99) {
      vec3 w = m - vec3(-0.085, 0.425, 0.150 - uFly * 0.09); w.xy = rot(w.xy, -0.50); w.xz = rot(w.xz, 0.10);
      float fold = ell(w, vec3(0.315, 0.112 - 0.05 * smoothstep(0.0, -0.3, w.x), 0.055));
      if (fold < r.x) r = vec2(smin(fold, r.x, 0.012), 1.0);
    }
    if (uFly > 0.01) {
      vec3 w = m - vec3(0.08, 0.54, 0.09); w.yz = rot(w.yz, uBeat);
      float s = w.z / max(uFly, 0.05); w.x += 0.32 * s * s;
      float open = ell(vec3(w.x, w.y + 0.10 * s * s, w.z - 0.34 * uFly), vec3(0.165, 0.016, 0.40 * uFly + 0.01)) * 0.6;
      if (open < r.x) r = vec2(open, 1.0);
    }
    m = legs;
    float tuck = uTuck * 0.16;
    vec3 foot = vec3(0.045 - tuck, tuck * 1.5, 0.062);
    float leg = cone(m, vec3(-0.01, 0.25, 0.055), vec3(-0.035, 0.12 + tuck * 0.6, 0.060), 0.022, 0.011);
    leg = min(leg, cone(m, vec3(-0.035, 0.12 + tuck * 0.6, 0.060), foot - vec3(0.03, 0.0, 0.0), 0.011, 0.010));
    leg = min(leg, cone(m, foot - vec3(0.03, 0.0, 0.0), foot + vec3(0.055, 0.0, 0.012), 0.010, 0.005));
    leg = min(leg, cone(m, foot - vec3(0.03, 0.0, 0.0), foot - vec3(0.075, 0.0, 0.0), 0.009, 0.005));
    if (leg < r.x) r = vec2(leg, 3.0);
    return r;
  }
  vec3 paint(vec3 p, float part, vec3 n, out float gloss) {
    p = bent(p);
    vec3 q = headward(p); float hd = smoothstep(0.19, 0.13, length(q)); gloss = 0.10;
    vec3 b = p - vec3(0.0, 0.42, 0.0); b.xy = rot(b.xy, -0.52);
    float under = smoothstep(0.03, -0.07, b.y);
    // Feathers: soft overlapping tips on the body, long parallel quills on the wing.
    float fluff = n3(vec3(b.x * 26.0, b.y * 60.0, p.z * 60.0)) * 0.6 + n3(vec3(b.x * 60.0, b.y * 130.0, p.z * 130.0)) * 0.4;
    vec3 w = vec3(p.x + 0.085, p.y - 0.425, 0.0); w.xy = rot(w.xy, -0.50);
    float quill = abs(fract(w.y * 34.0 + w.x * 7.0) - 0.5) * 2.0;
    vec3 k;
    if (uKind == 0) { // European Robin
      vec3 back = vec3(0.185, 0.135, 0.078), belly = vec3(0.62, 0.58, 0.50);
      k = mix(back, belly, under);
      float bib = smoothstep(-0.02, 0.05, p.x - 0.02 + (0.50 - p.y) * 0.35) * smoothstep(0.34, 0.42, p.y) * smoothstep(0.03, -0.03, b.y - 0.07);
      float face = hd * smoothstep(0.0, 0.05, q.x + 0.01 - max(q.y - 0.02, 0.0) * 1.1);
      k = mix(k, vec3(0.66, 0.20, 0.030), max(bib * (1.0 - hd), face));
      if (part > 0.5) k = mix(vec3(0.150, 0.105, 0.060), vec3(0.23, 0.17, 0.10), quill);
      if (part > 1.5) { k = vec3(0.035, 0.028, 0.025); gloss = 0.5; }
      if (part > 2.5) k = vec3(0.16, 0.085, 0.050);
      if (part > 3.5) k = vec3(0.150, 0.105, 0.060) * (0.8 + 0.3 * quill);
    } else if (uKind == 1) { // Eurasian Blue Tit
      k = mix(vec3(0.20, 0.26, 0.11), vec3(0.72, 0.56, 0.06), under);
      vec3 hc = vec3(0.74, 0.76, 0.76);
      hc = mix(hc, vec3(0.045, 0.16, 0.42), smoothstep(0.062, 0.078, q.y));
      hc = mix(hc, vec3(0.012, 0.018, 0.045), smoothstep(0.020, 0.010, abs(q.y - 0.018 + q.x * 0.06)));
      hc = mix(hc, vec3(0.012, 0.018, 0.045), smoothstep(-0.080, -0.095, q.y) * step(0.0, q.x + 0.05));
      k = mix(k, hc, hd);
      if (part > 0.5) { k = mix(vec3(0.050, 0.130, 0.30), vec3(0.10, 0.22, 0.43), quill); k = mix(k, vec3(0.75), smoothstep(0.018, 0.008, abs(w.x - 0.05 + w.y * 0.4)) * (1.0 - uFly)); }
      if (part > 1.5) { k = vec3(0.030); gloss = 0.5; }
      if (part > 2.5) k = vec3(0.09, 0.12, 0.17);
      if (part > 3.5) k = vec3(0.055, 0.145, 0.34) * (0.8 + 0.3 * quill);
    } else { // Common Blackbird, male
      k = vec3(0.014, 0.013, 0.014); gloss = 0.22;
      if (part > 0.5) k *= 0.7 + 0.6 * quill;
      if (part > 1.5) { k = vec3(0.78, 0.33, 0.018); gloss = 0.4; }
      if (part > 2.5) k = vec3(0.05, 0.032, 0.022);
      if (part > 3.5) k = vec3(0.012);
    }
    if (part < 0.5 || part > 3.5) k *= 0.74 + 0.52 * fluff;
    float eye = length(vec3(q.x - 0.072, q.y - 0.022, abs(q.z) - 0.112));
    if (part < 0.5) {
      if (uKind == 2) k = mix(k, vec3(0.75, 0.34, 0.03), smoothstep(0.036, 0.032, eye));
      // Content birds close their eyes.
      float e = smoothstep(0.028, 0.024, eye) * mix(1.0, smoothstep(0.008, 0.004, abs(q.y - 0.018)), step(0.5, uFluff));
      k = mix(k, vec3(0.006), e); gloss = mix(gloss, 2.2, e);
    }
    return k;
  }
  void main() {
    vec3 rd = uTurn * vec3(0.0, 0.0, -1.0), ro = uTurn * vec3(vP.x, vP.y - 0.42, 1.6);
    ro.y += 0.42;
    // Most of the square is air: leave it before the long walk.
    vec3 off = vec3(-0.08, 0.44, 0.0) - ro; float reach = length(off - rd * dot(off, rd));
    if (reach > (uFly > 0.001 ? 1.12 : 0.78)) discard;
    float t = 0.0, near = 9.0, tn = 0.0; bool hit = false;
    for (int i = 0; i < 64; i++) {
      float d = scene(ro + rd * t).x;
      if (d < near) { near = d; tn = t; }
      if (d < 0.0012) { hit = true; break; }
      t += d * 0.85; if (t > 3.2) break;
    }
    float a = hit ? 1.0 : 1.0 - smoothstep(0.0, uPixel * 1.1, near);
    if (a < 0.01) discard;
    vec3 p = ro + rd * (hit ? t : tn);
    float part = scene(p).y;
    vec2 e = vec2(0.004, 0.0);
    vec3 n = normalize(vec3(scene(p + e.xyy).x - scene(p - e.xyy).x, scene(p + e.yxy).x - scene(p - e.yxy).x, scene(p + e.yyx).x - scene(p - e.yyx).x));
    n = normalize(n + (vec3(n3(p * 55.0), n3(p * 55.0 + 7.0), n3(p * 55.0 + 13.0)) - 0.5) * 0.35);
    float gloss; vec3 k = paint(p, part, n, gloss);
    vec3 l = normalize(uTurn * uLight), v = -rd;
    float ao = clamp(0.35 + scene(p + n * 0.07).x / 0.07 * 0.65, 0.25, 1.0);
    float shade = 1.0; for (int i = 1; i < 6; i++) shade = min(shade, scene(p + n * 0.02 + l * float(i) * 0.06).x / (float(i) * 0.02) + 0.15);
    float dif = max((dot(n, l) + 0.25) / 1.25, 0.0) * clamp(shade, 0.0, 1.0);
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec3 lit = k * (uAir * (0.62 + 0.50 * dot(n, up)) * ao + uSun * dif);
    // Light through the thin feathers at the outline.
    lit += uSun * k * pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.9 * max(0.2 - dot(l, v) * 0.8, 0.0);
    lit += (uSun * clamp(shade, 0.0, 1.0) + uAir * 0.3) * pow(max(dot(n, normalize(l + v)), 0.0), gloss > 1.0 ? 90.0 : 18.0) * gloss * 0.35;
    lit = lit / (1.0 + lit * 0.30);
    c = vec4(pow(max(lit, 0.0), vec3(0.4545)), 1.0) * a * uAlpha;
  }`;

/**
 * Small birds that settle on the edges of the windows. They watch the pointer, flee sudden moves,
 * let a slow hand stroke them, and come for seeds.
 */
export class Perch {
  readonly guests: Guest[] = [];
  /** A bird took fright here. */
  onFright: ((x: number, y: number) => void) | null = null;
  private readonly seeds: Seed[] = [];
  private readonly hand = new THREE.Vector2();
  private speed = 0;
  private closed = false;
  /** Seconds the pointer has been still, and seconds until somebody has an idea. */
  private rest = 9;
  private idea = 5;
  private night = 0;

  constructor(scene: THREE.Scene) {
    const plane = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 3; i++) {
      const material = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        side: THREE.DoubleSide,
        transparent: true,
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uTurn: { value: new THREE.Matrix3() },
          uLight: { value: new THREE.Vector3(0, 1, 0.4) },
          uSun: { value: new THREE.Color() },
          uAir: { value: new THREE.Color() },
          uLook: { value: 0 },
          uNod: { value: 0 },
          uPeck: { value: 0 },
          uFluff: { value: 0 },
          uFly: { value: 0 },
          uTuck: { value: 0 },
          uGape: { value: 0 },
          uBeat: { value: 0 },
          uTail: { value: 0 },
          uPixel: { value: 1 / SIZE },
          uAlpha: { value: 1 },
          uKind: { value: i },
        },
        vertexShader,
        fragmentShader,
      });
      const mesh = new THREE.Mesh(plane, material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.guests.push({
        mesh,
        state: 'away',
        left: 1.5 + i * 7,
        span: 1,
        pane: 0,
        at: 0.5,
        far: new THREE.Vector2(),
        seat: new THREE.Vector2(),
        facing: 1,
        turn: 0,
        look: 0,
        lookGoal: 0,
        nextLook: 0,
        hop: 0,
        hops: 0,
        stride: 0,
        peck: 0,
        food: null,
        fluff: 0,
        nod: 0,
        beat: 0,
        act: null,
        flap: 0,
        gape: 0,
        flick: 0,
        arc: 34,
        x: 0,
        y: 0,
      });
    }
    for (let i = 0; i < 15; i++) {
      const mesh = new THREE.Mesh(
        new THREE.CircleGeometry(1, 12),
        new THREE.MeshBasicMaterial({ depthTest: false, side: THREE.DoubleSide }),
      );
      mesh.scale.set(3.4, 2.3, 1);
      mesh.rotation.z = Math.random() - 0.5;
      mesh.visible = false;
      scene.add(mesh);
      this.seeds.push({ mesh, x: 0, y: 0, vx: 0, vy: 0, pane: null, age: 0, live: false });
    }
  }

  get visible(): boolean {
    return this.guests.some((g) => g.mesh.visible) || this.seeds.some((s) => s.live);
  }

  /** Everything that shows, rounded to what can be seen: the same text, the same picture. */
  pose(): string {
    const out: number[] = [];
    for (const g of this.guests) {
      if (!g.mesh.visible) {
        out.push(-1);
        continue;
      }
      const u = g.mesh.material.uniforms;
      out.push(Math.round(g.x * 2), Math.round(g.mesh.position.y * 2), g.facing);
      for (const key of ['uLook', 'uNod', 'uPeck', 'uFluff', 'uFly', 'uGape', 'uTail', 'uAlpha'])
        out.push(Math.round((u[key]?.value as number) * 90));
      if (u.uFly?.value) out.push(Math.round((u.uBeat?.value as number) * 60));
      const { x, y } = u.uLight?.value as THREE.Vector3,
        sun = u.uSun?.value as THREE.Color;
      out.push(Math.round(g.turn * 90), Math.round(x * 20), Math.round(y * 20));
      out.push(Math.round((sun.r + sun.b) * 20));
    }
    for (const s of this.seeds) if (s.live) out.push(Math.round(s.x * 2), Math.round(s.y * 2));
    return out.join();
  }

  /** A pinch of seeds, let go at this point. */
  scatter(x: number, y: number): void {
    for (const s of this.seeds.filter((o) => !o.live).slice(0, 5)) {
      s.x = x + (Math.random() - 0.5) * 12;
      s.y = y;
      s.vx = (Math.random() - 0.5) * 150;
      s.vy = -60 - Math.random() * 90;
      s.pane = null;
      s.age = 0;
      s.live = true;
    }
  }

  /** It turns to you and hops. */
  greet(kind: number): void {
    const g = this.guests[kind];
    if (g?.state !== 'sit') return;
    this.stop(g);
    g.hops = 2;
    g.lookGoal = 1.15 * g.facing;
    g.nextLook = 2.5;
    g.left = Math.max(g.left, 15);
  }

  /** No window to sit on for now: everyone flies off, and comes back when there is. */
  setClosed(closed: boolean): void {
    this.closed = closed;
    if (closed) return;
    for (const g of this.guests) if (g.state === 'away') g.left = 0.6 + Math.random() * 2;
  }

  /** Everyone hops for joy. */
  cheer(): void {
    for (const g of this.guests) if (g.state === 'sit') g.hops = 2 + Math.floor(Math.random() * 2);
  }

  update(
    dt: number,
    panes: (DOMRect | null)[],
    mouse: THREE.Vector2,
    light: THREE.Vector3,
    sun: THREE.Color,
    air: THREE.Color,
    night = 0,
  ): void {
    this.night = night;
    if (dt > 0) {
      // A finger that comes down or goes up did not race across the page.
      const jumped = mouse.x < -5000 || this.hand.x < -5000;
      const now = jumped ? 0 : Math.hypot(mouse.x - this.hand.x, mouse.y - this.hand.y) / dt;
      this.rest = now > 30 ? 0 : this.rest + dt;
      this.speed = Math.max(now, this.speed * Math.exp(-dt * 5));
      this.hand.copy(mouse);
    }
    this.fall(dt, panes, sun, air);
    if ((this.idea -= dt) < 0) this.think(panes);
    for (const g of this.guests) {
      g.left -= dt;
      const pane = panes[g.pane];
      if (pane) g.seat.set(pane.left + 70 + g.at * (pane.width - 140), pane.top);
      const spot = g.seat;
      if (g.state === 'away') {
        const treat = this.claim(g);
        if (treat && g.left > 0.6) g.left = Math.random() * 0.6;
        if (g.left < 0) this.arrive(g, panes, treat);
        continue;
      }
      // The window is closing: off to another one.
      if ((!pane || this.closed) && g.state === 'sit') this.leave(g, spot.x, innerWidth - spot.x);
      const reach = Math.hypot(mouse.x - spot.x, mouse.y - spot.y + 28);
      if (g.state === 'sit') {
        const fright = reach < 110 && this.speed > 2200;
        if (fright) {
          this.onFright?.(spot.x, spot.y - 30);
          // Fear is catching.
          for (const o of this.guests)
            if (o !== g && o.state === 'sit' && Math.abs(o.x - g.x) < 320 && !o.food)
              o.left = Math.min(o.left, 0.12 + Math.random() * 0.35);
        }
        if (fright || (g.left < 0 && reach > 60 && !g.food)) this.leave(g, spot.x, mouse.x);
        else if (reach < 60) g.left = Math.max(g.left, 6);
      }
      let fly = 0,
        lean = 0,
        tuck = 0,
        scale = 1;
      if (g.state === 'sit') {
        g.x = spot.x;
        g.y = spot.y;
        this.idle(g, dt, pane!.width - 140, reach, mouse);
        fly = g.flap;
      } else {
        const t = Math.min(1, 1 - g.left / g.span);
        // k: 0 on the window, 1 far away. Birds brake before landing and burst away on leaving.
        const k = g.state === 'in' ? Math.pow(1 - t, 1.7) : Math.pow(t, 1.5);
        g.x = spot.x + (g.far.x - spot.x) * k;
        g.y = spot.y + (g.far.y - spot.y) * k - Math.sin(Math.PI * Math.min(1, k * 1.4)) * g.arc;
        // On its way to another place on the windows it comes no closer and goes no further.
        scale = g.arc > 34 ? 1 : 1 - 0.45 * k;
        fly = tuck = THREE.MathUtils.smoothstep(k, 0.0, 0.035);
        g.flap = g.gape = g.flick = g.turn = 0;
        lean = g.state === 'in' ? 0.45 * (1 - k) : 0.35 * (1 - k);
        g.beat += dt * (g.state === 'in' ? 62 : 74);
        g.look += (0 - g.look) * Math.min(1, dt * 10);
        g.nod += (0 - g.nod) * Math.min(1, dt * 10);
        g.fluff = 0;
        g.peck = 0;
        if (t >= 1) {
          if (g.state === 'in') {
            g.state = 'sit';
            g.left = 25 + Math.random() * 45;
            g.nextLook = 0.4;
            g.arc = 34;
            g.hop = g.hops = 0;
          } else {
            g.state = 'away';
            g.left = 5 + Math.random() * 11;
            g.mesh.visible = false;
            continue;
          }
        }
      }
      const hop = g.hop > 0 ? Math.sin(Math.PI * g.hop) * 9 : 0;
      const size = SIZE * HALF * 2 * scale;
      // The feet stand on the window's edge, whatever the scale.
      g.mesh.position.set(g.x, g.y - hop - (HALF - 0.42) * SIZE * scale, 0);
      g.mesh.scale.set(size, size, 1);
      g.mesh.visible = true;
      const u = g.mesh.material.uniforms;
      // Turned all the way (1), it looks out of the page.
      const out = 0.42 + g.turn * 0.75;
      const yaw = g.facing > 0 ? out : Math.PI - out;
      const turned = new THREE.Matrix4()
        .makeRotationY(-yaw)
        .multiply(new THREE.Matrix4().makeRotationZ(lean * g.facing * fly));
      // The shader goes from view to bird, so it needs the inverse.
      u.uTurn!.value.setFromMatrix4(turned.invert());
      u.uLight!.value.set(light.x, -light.y, light.z);
      u.uSun!.value.copy(sun);
      u.uAir!.value.copy(air);
      u.uLook!.value = g.look;
      u.uNod!.value = g.nod;
      u.uFluff!.value = g.fluff;
      u.uPeck!.value = g.peck > 0 ? Math.sin(Math.PI * g.peck) ** 0.7 : 0;
      u.uFly!.value = fly;
      u.uTuck!.value = tuck;
      u.uGape!.value = g.gape;
      u.uBeat!.value = Math.sin(g.beat) * 0.95 + 0.15;
      u.uTail!.value = (g.hop > 0 ? Math.sin(g.hop * Math.PI) * 0.3 : 0) - g.flick * 0.75;
      u.uPixel!.value = 1 / (SIZE * scale * Math.min(devicePixelRatio, 2));
      u.uAlpha!.value =
        g.state === 'sit' || g.arc > 34
          ? 1
          : Math.min(1, (g.state === 'in' ? g.span - g.left : g.left) * 4);
    }
  }

  /** The nearest seed lying on a window that no other bird is after. */
  private claim(g: Guest): Seed | null {
    if (g.food?.live) return g.food;
    let best: Seed | null = null,
      near = 1e9;
    for (const s of this.seeds) {
      if (!s.live || s.pane == null || this.guests.some((o) => o !== g && o.food === s)) continue;
      const d = Math.abs(s.x - g.x) + (g.state !== 'away' && s.pane !== g.pane ? 400 : 0);
      if (d < near) {
        near = d;
        best = s;
      }
    }
    return (g.food = best);
  }

  private fall(dt: number, panes: (DOMRect | null)[], sun: THREE.Color, air: THREE.Color): void {
    for (const s of this.seeds) {
      s.mesh.visible = s.live;
      if (!s.live) continue;
      s.age += dt;
      if (s.pane == null) {
        s.vy += 1100 * dt;
        s.x += s.vx * dt;
        const before = s.y;
        s.y += s.vy * dt;
        const on = panes.findIndex(
          (p) =>
            p &&
            !this.closed &&
            s.x > p.left + 40 &&
            s.x < p.right - 40 &&
            before <= p.top &&
            s.y >= p.top - 2,
        );
        if (on >= 0) {
          s.y = (panes[on]?.top ?? 0) - 2;
          s.vx *= 0.5;
          s.vy *= -0.28;
          if (Math.abs(s.vy) < 45) s.pane = on;
        }
        if (s.y > innerHeight + 20) s.live = false;
      } else if (s.age > 40) s.live = false;
      s.mesh.position.set(s.x, s.y, 1);
      s.mesh.material.color
        .setRGB(0.55, 0.36, 0.15)
        .multiply(sun.clone().multiplyScalar(0.55).add(air))
        .convertLinearToSRGB();
    }
  }

  private idle(g: Guest, dt: number, width: number, reach: number, mouse: THREE.Vector2): void {
    const food = this.claim(g),
      room = Math.max(1, width);
    const petting = reach < 42 && this.speed < 900 && !food;
    if (g.act && (food || petting || g.peck > 0)) this.stop(g);
    if (g.act && g.hop <= 0 && g.hops === 0) {
      this.perform(g, g.act, dt, room);
      if (g.state !== 'sit') return;
      if (g.act && g.hop <= 0) return;
    } else {
      const calm = 1 - Math.exp(-dt * 9);
      for (const key of ['flap', 'gape', 'flick', 'turn'] as const) g[key] -= g[key] * calm;
      if (g.flap < 0.02) g.flap = 0;
    }
    if (!g.act) g.fluff += ((petting ? 1 : 0) - g.fluff) * (1 - Math.exp(-dt * 5));
    if (g.peck > 0) {
      const before = g.peck;
      g.peck = Math.max(0, g.peck - dt * 2.6);
      if (before > 0.5 && g.peck <= 0.5 && g.food) {
        g.food.live = false;
        g.food = null;
      }
      return;
    }
    if (food && food.pane !== g.pane && food.pane != null) {
      // Over to the other window.
      g.far.set(g.x, g.y);
      g.pane = food.pane;
      g.arc = 34;
      g.at = Math.random();
      g.facing = food.x > g.x ? 1 : -1;
      g.state = 'in';
      g.left = g.span = 1.1;
      return;
    }
    let goalLook = g.lookGoal,
      goalNod = 0;
    if (!food && !g.act && g.hop <= 0) {
      // Too close for comfort: one of the two hops aside, toward the side with more room.
      const close = this.guests.find(
        (o, i) =>
          o !== g &&
          !o.act &&
          o.state === 'sit' &&
          o.pane === g.pane &&
          Math.abs(o.x - g.x) < 74 &&
          (o.food || o.hop > 0 || i < this.guests.indexOf(g)),
      );
      if (close) {
        let side: 1 | -1 = g.x > close.x ? 1 : -1;
        if ((side > 0 && g.at >= 1) || (side < 0 && g.at <= 0)) side = side > 0 ? -1 : 1;
        g.facing = side;
        g.stride = side * 24;
        g.hop = 1;
      }
    }
    if (food) {
      const dx = food.x - g.x;
      goalLook = 0;
      goalNod = 0.35;
      if (g.hop <= 0) {
        const side = dx > 0 ? 1 : -1,
          stand = food.x - side * 35;
        const step = THREE.MathUtils.clamp(stand - g.x, -26, 26);
        const stuck = (g.at <= 0 && step < 0) || (g.at >= 1 && step > 0);
        if (Math.abs(stand - g.x) < 7) {
          g.facing = side;
          g.peck = 1;
        } else if (stuck) {
          food.live = false;
        } else {
          g.facing = step > 0 ? 1 : -1;
          g.stride = step;
          g.hop = 1;
        }
      }
    } else if (reach < 330) {
      // Curious: it keeps an eye on the pointer.
      const along = ((mouse.x - g.x) * g.facing) / Math.max(reach, 1);
      goalLook = Math.acos(THREE.MathUtils.clamp(along, -1, 1)) * 0.62 * g.facing;
      goalNod = THREE.MathUtils.clamp((mouse.y - g.y + 45) / 260, -0.35, 0.35) * (1 - g.fluff);
    } else if ((g.nextLook -= dt) < 0) {
      // Birds hold still, then turn the head in one quick movement.
      g.lookGoal = (Math.random() - 0.5) * 2.1;
      g.nextLook = 0.5 + Math.random() * 2.4;
      if (Math.random() < 0.14) g.hops = 1;
    }
    g.look += (goalLook - g.look) * (1 - Math.exp(-dt * 14));
    g.nod += (goalNod - g.nod) * (1 - Math.exp(-dt * 14));
    if (g.hop > 0) {
      const step = Math.min(g.hop, dt * 5.5);
      g.hop -= step;
      g.at = THREE.MathUtils.clamp(g.at + (g.stride * step) / room, 0, 1);
      if (g.hop < 0.001) {
        g.hop = 0;
        g.stride = 0;
      }
    } else if (g.hops > 0) {
      g.hops--;
      g.hop = 1;
    }
  }

  /** Somebody has an idea: something to do together if a neighbor is free, else alone. */
  private think(panes: (DOMRect | null)[]): void {
    this.idea = 2.2 + Math.random() * 3.6;
    if (this.closed || this.rest < 1.2) return;
    const free = this.guests.filter(
      (g) => g.state === 'sit' && !g.act && !g.food && g.hop <= 0 && g.hops === 0 && g.fluff < 0.3,
    );
    if (!free.length) return;
    const g = pick(free);
    const near = free.filter((o) => o !== g && o.pane === g.pane && Math.abs(o.x - g.x) < 620);
    if (near.length && Math.random() < 0.62) {
      const others = this.guests.filter((o) => o !== g && o.pane === g.pane && o.state !== 'away');
      const o = near.reduce((a, b) => (Math.abs(a.x - g.x) < Math.abs(b.x - g.x) ? a : b));
      const width = (panes[g.pane]?.width ?? 0) - 140;
      const name = pick<Pair>(
        this.night > 0.5
          ? ['huddle', 'huddle', 'bow', 'feed']
          : others.length > 1
            ? ['bow', 'duet', 'feed', 'huddle', 'quarrel']
            : ['bow', 'duet', 'feed', 'huddle', 'leap', 'tag', 'quarrel'],
      );
      const gap = APART[name];
      if (width < gap) return;
      // They meet halfway, the one on the left stays on the left.
      const [a, b] = g.x < o.x ? [g, o] : [o, g];
      const middle = THREE.MathUtils.clamp(((a.at + b.at) / 2) * width, gap / 2, width - gap / 2);
      // Not on top of a third one.
      if (others.some((c) => c !== o && Math.abs(c.at * width - middle) < gap / 2 + 76)) return;
      const base = { name, t: -1, patience: 6, done: 0 };
      a.act = { ...base, other: b, leads: a === g, spot: middle - gap / 2, side: 1 };
      b.act = { ...base, other: a, leads: b === g, spot: middle + gap / 2, side: -1 };
      for (const one of [a, b]) one.left = Math.max(one.left, SPAN[name] + 9);
      return;
    }
    const name = pick<Solo>(
      this.night > 0.5
        ? ['nap', 'nap', 'preen', 'flick']
        : ['preen', 'preen', 'stretch', 'flutter', 'flick', 'sing', 'sing', 'wipe', 'nap'],
    );
    const side = Math.random() < 0.5 ? 1 : -1;
    g.act = { name, t: 0, patience: 0, other: null, leads: true, spot: 0, side, done: 0 };
    g.left = Math.max(g.left, SPAN[name] + 2);
  }

  /** Ends what a bird was doing, and what the other did with it. */
  private stop(g: Guest): void {
    const other = g.act?.other;
    g.act = null;
    if (other?.act?.other === g) other.act = null;
  }

  private perform(g: Guest, act: Act, dt: number, room: number): void {
    const { other } = act;
    if (other && (other.state !== 'sit' || other.pane !== g.pane || other.act?.other !== g)) {
      // The leap takes one of them into the air for a moment.
      if (!(act.name === 'leap' && other.state === 'in')) {
        this.stop(g);
        return;
      }
    }
    const here = g.at * room;
    const step = (to: number) => {
      g.stride = THREE.MathUtils.clamp(to - here, -24, 24);
      g.facing = g.stride > 0 ? 1 : -1;
      g.hop = 1;
    };
    if (act.t < 0 && other) {
      // First they hop to where they meet, and wait there for each other.
      const away = act.spot - here;
      if (Math.abs(away) > 5) step(act.spot);
      else {
        g.facing = act.side;
        if (other.hop <= 0 && Math.abs((other.act?.spot ?? 0) - other.at * room) <= 5) {
          act.t = 0;
          if (other.act) other.act.t = 0;
        }
      }
      if ((act.patience -= dt) < 0) this.stop(g);
      this.hold(g, dt, { look: 0 });
      return;
    }
    act.t += dt;
    const { t, name, leads } = act,
      span = SPAN[name];
    if (t > span) {
      this.stop(g);
      return;
    }
    const whole = Math.sin(Math.PI * Math.min(1, t / span)) ** 0.5;
    const quick = Math.sin(t * 24);
    // One after the other: the leader first.
    const turn = (each: number) => (Math.floor(t / each) % 2 === 0) === leads;
    const song = (0.55 + 0.45 * quick) * (Math.sin(t * 5.2) > -0.45 ? 1 : 0);
    switch (name) {
      case 'preen': {
        // The bill goes back into the feathers of the wing, and nibbles there.
        const other = t > span * 0.55 ? -act.side : act.side;
        const dip = Math.abs(Math.sin((t / span) * Math.PI * 2)) ** 0.5;
        this.hold(g, dt, {
          look: 2.25 * other * dip,
          nod: (0.5 + 0.12 * quick) * dip,
          fluff: 0.42 * whole,
          flick: 0.15 * dip,
        });
        return;
      }
      case 'stretch':
        g.beat = 1.25;
        this.hold(g, dt, { look: 0.3 * act.side, nod: 0.2 * whole, flap: 0.62 * whole });
        return;
      case 'flutter':
        g.beat += dt * 58;
        this.hold(g, dt, { flap: 0.75 * whole, flick: 0.3 * whole, look: 0 });
        return;
      case 'flick':
        this.hold(g, dt, {
          look: 0.2 * act.side,
          nod: 0.25 * whole,
          flick: bump(t, 0.2, 0.16) + bump(t, 0.62, 0.2),
        });
        return;
      case 'sing':
        this.hold(g, dt, {
          look: 0.25 * act.side,
          nod: -0.42 * whole,
          gape: whole * song,
          fluff: 0.35 * whole,
          flick: 0.12 * quick * whole,
        });
        return;
      case 'wipe':
        // The bill is wiped on the edge, one side and then the other.
        this.hold(g, dt, {
          look: 0.75 * Math.sin(t * 9),
          nod: 0.6 * whole,
          flick: 0.4 * whole,
        });
        return;
      case 'nap':
        this.hold(g, dt, {
          look: 0.5 * act.side * whole,
          nod: 0.22 * whole,
          fluff: whole * (0.86 + 0.1 * Math.sin(t * 2.2)),
        });
        return;
      case 'bow': {
        const mine = turn(0.9),
          deep = Math.sin((t / 0.9) * Math.PI) ** 2;
        this.hold(g, dt, {
          look: 0,
          nod: mine ? 0.85 * deep : -0.05,
          flick: mine ? 0.9 * deep : 0,
        });
        return;
      }
      case 'duet': {
        const mine = turn(1.35);
        this.hold(g, dt, {
          look: mine ? 0.2 * act.side : 0,
          nod: mine ? -0.4 : 0.05,
          gape: mine ? song : 0,
          fluff: mine ? 0.32 : 0,
          flick: mine ? 0.15 * quick : 0,
        });
        return;
      }
      case 'feed': {
        // One begs with trembling wings, the other gives, bill to bill.
        const give = bump(t, 1.5, 0.5);
        if (leads) this.hold(g, dt, { look: 0, nod: 0.22 * give, gape: 0.35 * give });
        else {
          g.beat += dt * 40;
          this.hold(g, dt, {
            look: 0,
            nod: -0.28,
            gape: t < 2 ? 0.9 : 0,
            flap: t < 2.1 ? 0.3 * whole : 0,
            fluff: 0.3,
          });
        }
        return;
      }
      case 'huddle':
        // Side by side, feathers up, eyes closed; now and then one looks at the other.
        this.hold(g, dt, {
          turn: 0.9 * whole,
          look: 0.45 * whole + (leads ? 1 : 0) * 0.5 * bump(t, 6, 0.7),
          nod: 0.12 * whole,
          fluff: whole * (0.84 + 0.12 * Math.sin(t * 1.9 + (leads ? 0 : 1.6))),
        });
        return;
      case 'leap':
        if (leads && !act.done && t > 0.35 && other) {
          act.done = 1;
          const to = other.at * room + act.side * APART.leap;
          const land = to >= 0 && to <= room ? to : other.at * room - act.side * APART.leap;
          g.far.set(g.x, g.y);
          g.at = land / room;
          g.arc = 66;
          g.state = 'in';
          g.left = g.span = 0.85;
          g.act = null;
          return;
        }
        this.hold(g, dt, leads ? { look: 0, nod: 0.3 } : { look: 0.4, nod: -0.45 * whole });
        return;
      case 'tag': {
        // One hops after the other, until the end of the window stops them.
        const away = other ? g.x - other.x : 0;
        const run = act.side * (leads ? 1 : -1) > 0 ? 1 : -1;
        const beat = Math.floor(t / 0.42);
        if (beat > act.done) {
          act.done = beat;
          const to = here + run * 24;
          if (Math.abs(away) < 130 || leads) {
            if (to >= 0 && to <= room && !(leads && Math.abs(away) < 66)) step(to);
          }
        }
        this.hold(g, dt, { look: leads ? 0 : 0.7, flick: bump(t % 0.84, 0.3, 0.2) });
        return;
      }
      case 'quarrel':
        // Bills open, wings up; the other gives way.
        g.beat = 1.0 + 0.4 * quick;
        if (!leads && t > 1.1 && !act.done) {
          act.done = 1;
          const to = here - act.side * 24;
          if (to >= 0 && to <= room) {
            step(to);
            g.facing = act.side;
          }
        }
        this.hold(g, dt, {
          look: 0,
          nod: leads ? 0.3 + 0.12 * quick : -0.2,
          gape: leads || t < 1.1 ? 0.8 : 0,
          flap: (leads ? 0.55 : t < 1.1 ? 0.35 : 0) * whole,
          flick: 0.5 * whole,
        });
    }
  }

  /** Moves a bird toward a pose; what is not named goes back to rest. */
  private hold(
    g: Guest,
    dt: number,
    to: Partial<Pick<Guest, 'look' | 'nod' | 'fluff' | 'flap' | 'gape' | 'flick' | 'turn'>>,
  ): void {
    const ease = 1 - Math.exp(-dt * 13);
    for (const key of ['look', 'nod', 'fluff', 'flap', 'gape', 'flick', 'turn'] as const)
      g[key] += ((to[key] ?? 0) - g[key]) * ease;
    if (g.flap < 0.02) g.flap = 0;
  }

  private arrive(g: Guest, panes: (DOMRect | null)[], treat: Seed | null): void {
    // A window that has no room left would have its birds hop aside forever.
    const taken = (i: number) =>
      this.guests.filter((o) => o !== g && o.state !== 'away' && o.pane === i).length;
    const open = panes
      .map((_, i) => i)
      .filter((i) => {
        const home = panes[i];
        return home && home.top > 50 && taken(i) < 1 + Math.floor((home.width - 140) / 110);
      });
    const pane = treat?.pane ?? open[Math.floor(Math.random() * open.length)];
    if (pane == null || this.closed) {
      g.left = 5;
      return;
    }
    g.pane = pane;
    // Where there is most room next to the others.
    const others = this.guests.filter((o) => o !== g && o.state !== 'away' && o.pane === pane);
    let most = -1;
    for (let i = 0; i < 8; i++) {
      const at = Math.random(),
        gap = Math.min(1, ...others.map((o) => Math.abs(o.at - at)));
      if (gap > most) {
        most = gap;
        g.at = at;
      }
    }
    const home = panes[pane];
    if (treat && home)
      g.at = THREE.MathUtils.clamp(
        (treat.x + (Math.random() < 0.5 ? -70 : 70) - home.left - 70) /
          Math.max(1, home.width - 140),
        0,
        1,
      );
    const fromLeft = Math.random() < 0.5;
    g.facing = fromLeft ? 1 : -1;
    g.far.set(fromLeft ? -120 : innerWidth + 120, Math.random() * innerHeight * 0.35);
    g.state = 'in';
    g.left = g.span = 1.9 + Math.random() * 0.8;
  }

  private leave(g: Guest, x: number, from: number): void {
    const right = from < x;
    g.facing = right ? 1 : -1;
    g.far.set(right ? innerWidth + 120 : -120, -90 + Math.random() * 120);
    g.state = 'out';
    g.hop = g.hops = g.peck = 0;
    g.food = null;
    g.arc = 34;
    this.stop(g);
    g.left = g.span = 1.5 + Math.random() * 0.5;
  }
}
