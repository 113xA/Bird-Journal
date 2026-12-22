import { compiled } from './compile';
import { handheld } from './device';
import * as THREE from 'three';

import { castle, windmill } from './landmarks';

const R = 6371000;
/** The countryside is painted once on a square this wide, in meters, then repeated. */
const T = 8192;
/** Larger patterns repeat over this many squares. */
const WIDE = 5;
/** Trees stand this far around the camera; beyond, the painted woods take over. */
const REACH = 4000;
/** The middle of the river, as the shaders draw it. */
const riverX = (z: number): number => {
  const a = (z / (T * WIDE)) * 2 * Math.PI;
  return (
    T * WIDE * 0.5 -
    1500 +
    2600 * Math.sin(a) +
    900 * Math.sin(a * 4 + 1) +
    330 * Math.sin(a * 11 + 2) +
    110 * Math.sin(a * 29)
  );
};
const inTile = (x: number, z: number): [number, number] => [((x % T) + T) % T, ((z % T) + T) % T];
/** In the land's own axes the view looks along +x, and +z is to its right. */
const START = { x: riverX(T * 1.2) - 560, z: T * 1.2 };
/** Seen in the gap between the windows, beyond the river. */
const CASTLE = inTile(START.x + 1270, START.z - 385);
const MILL = inTile(START.x + 780, START.z - 215);
const VILLAGES: [number, number][] = [
  inTile(START.x + 1050, START.z + 60),
  inTile(START.x + 2300, START.z + 1500),
  inTile(START.x + 2700, START.z - 1700),
  inTile(START.x + 900, START.z - 1250),
  inTile(START.x + 3400, START.z + 200),
  inTile(START.x + 1250, START.z + 1350),
];
const STREETS = 5;

const COMMON = /* glsl */ `
  const float T = ${T}.0, TW = ${T * WIDE}.0, R = ${R}.0;
  uvec2 pcg(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
    v.x += v.y * 1664525u; v.y += v.x * 1664525u; return v ^ (v >> 16u); }
  // Whole-number hashing: exact at any distance, so nothing crawls or breaks up far away.
  vec2 h2(ivec2 i) { return vec2(pcg(uvec2(i + 65536))) / 4294967296.0; }
  ivec2 wrap(ivec2 i, int n) { return ((i % n) + n) % n; }
  float noise(vec2 p, int n) {
    vec2 f = floor(p); ivec2 i = ivec2(f); f = p - f; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(h2(wrap(i, n)).x, h2(wrap(i + ivec2(1, 0), n)).x, f.x), mix(h2(wrap(i + ivec2(0, 1), n)).x, h2(wrap(i + 1, n)).x, f.x), f.y); }
  float fbm(vec2 uv, int n, int oct) { float s = 0.0, a = 0.5; for (int i = 0; i < oct; i++) { s += a * noise(uv * float(n) + float(i) * 7.0, n); n *= 2; a *= 0.5; } return s; }
  // One river, winding across the wide square.
  float river(vec2 p) {
    float z = p.y / TW * 6.2831853;
    float x = TW * 0.5 - 1500.0 + 2600.0 * sin(z) + 900.0 * sin(z * 4.0 + 1.0) + 330.0 * sin(z * 11.0 + 2.0) + 110.0 * sin(z * 29.0);
    float slope = (2600.0 * cos(z) + 3600.0 * cos(z * 4.0 + 1.0) + 3630.0 * cos(z * 11.0 + 2.0) + 3190.0 * cos(z * 29.0)) * 6.2831853 / TW;
    float d = mod(p.x - x + TW * 0.5, TW) - TW * 0.5;
    return abs(d) / sqrt(1.0 + slope * slope);
  }
  // Low hills that flatten toward the river, and the castle's hill.
  float height(vec2 p) {
    vec2 d = mod(p - vec2(${CASTLE[0].toFixed(1)}, ${CASTLE[1].toFixed(1)}) + T * 0.5, T) - T * 0.5; vec2 w = p / TW;
    float m = 1.0 - smoothstep(0.0, 1.0, max(length(d) - 82.0, 0.0) / (210.0 + 420.0 * noise(w * 130.0, 130) + 120.0 * d.y / (length(d) + 60.0)));
    return smoothstep(50.0, 1300.0, river(p)) * (66.0 * noise(w * 19.0, 19) + 20.0 * noise(w * 43.0, 43)) + (112.0 + 26.0 * (noise(w * 420.0, 420) - 0.5) * smoothstep(80.0, 170.0, length(d))) * m * sqrt(m);
  }
  float relief(vec2 q, vec2 off) { return height(q + off) * (1.0 - smoothstep(9000.0, 16000.0, length(q))); }
  vec3 ambient(vec3 sun, float up) { return vec3(0.13, 0.19, 0.28) * dot(sun, vec3(0.33)) * (0.30 + up); }
`;

/** Fields, hedges, roads, woods and villages, seen straight from above. */
const PAINT = /* glsl */ `precision highp float; in vec2 vUv; out vec4 c; uniform float uMask; uniform vec3 uVillage[${VILLAGES.length}];
  ${COMMON}
  void main() {
    vec2 uv = vUv, p = uv * T;
    float town = 0.0, street = 1e3;
    for (int i = 0; i < ${VILLAGES.length}; i++) {
      vec2 d = mod(p - uVillage[i].xy + T * 0.5, T) - T * 0.5; float l = length(d);
      town = max(town, smoothstep(390.0, 170.0, l + (noise(uv * 80.0, 80) - 0.5) * 190.0));
      for (int k = 0; k < ${STREETS}; k++) {
        float a = uVillage[i].z + float(k) * ${((Math.PI * 2) / STREETS).toFixed(5)}; vec2 dir = vec2(cos(a), sin(a));
        if (dot(d, dir) > 0.0 && l < 700.0) street = min(street, abs(d.x * dir.y - d.y * dir.x));
      }
    }
    // Lanes divide the land into blocks, each block into strips that share a direction.
    vec2 g = (uv + (vec2(noise(uv * 9.0, 9), noise(uv * 9.0 + 3.5, 9)) - 0.5) * 0.045) * 13.0; ivec2 id = ivec2(floor(g));
    vec2 near = vec2(0.0); ivec2 block = id; float best = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 o = id + ivec2(x, y);
      vec2 q = vec2(o) + 0.15 + 0.7 * h2(wrap(o, 13)) - g; float d = dot(q, q); if (d < best) { best = d; near = q; block = o; } }
    float edge = 9.0;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { ivec2 o = block + ivec2(x, y);
      vec2 q = vec2(o) + 0.15 + 0.7 * h2(wrap(o, 13)) - g; if (dot(q - near, q - near) > 1e-5) edge = min(edge, dot(0.5 * (near + q), normalize(q - near))); }
    edge *= T / 13.0;
    ivec2 bid = wrap(block, 13); vec2 bh = h2(bid + 500);
    float a = bh.x * 3.14159; vec2 dir = vec2(cos(a), sin(a)), local = -near * T / 13.0;
    float w = mix(48.0, 135.0, bh.y), s = dot(local, vec2(-dir.y, dir.x)) / w, strip = floor(s);
    float len = mix(170.0, 460.0, h2(bid + ivec2(int(strip), 77)).x), l = dot(local, dir) / len + h2(bid + ivec2(int(strip), 99)).y, part = floor(l);
    ivec2 fid = bid * 64 + ivec2(int(strip) + 32, int(part) + 32); vec2 k = h2(fid), k2 = h2(fid + 7000);
    float side = min(fract(s), 1.0 - fract(s)) * w, end = min(fract(l), 1.0 - fract(l)) * len, border = min(side, end);

    vec3 grass = vec3(0.060, 0.092, 0.026);
    vec3 crop = k.x < 0.36 ? grass : k.x < 0.56 ? vec3(0.044, 0.098, 0.022) : k.x < 0.70 ? vec3(0.170, 0.132, 0.066)
      : k.x < 0.82 ? vec3(0.094, 0.066, 0.043) : k.x < 0.92 ? vec3(0.080, 0.104, 0.034) : vec3(0.128, 0.120, 0.052);
    crop *= 0.82 + 0.36 * k.y;
    // Rows, tractor tracks, and patches where things grow less well.
    float across = dot(local, vec2(-dir.y, dir.x));
    float tilled = step(0.36, k.x);
    crop *= 1.0 + tilled * 0.10 * sin(across * 6.2831853 / 5.5);
    crop = mix(crop, vec3(0.115, 0.092, 0.060), tilled * 0.45 * smoothstep(1.6, 0.4, abs(mod(across, 26.0) - 13.0)));
    crop *= 0.72 + 0.56 * fbm(uv, 61, 5);
    crop = mix(crop, crop * vec3(1.25, 1.02, 0.80), smoothstep(0.5, 0.72, fbm(uv, 37, 4)) * 0.6);
    crop = mix(crop, grass * 0.95, smoothstep(4.0, 1.5, border));
    float hedge = step(0.55, k2.x) * smoothstep(3.6, 1.8, side + (noise(uv * 1100.0, 1100) - 0.5) * 2.2);
    float wood = smoothstep(0.500, 0.515, fbm(uv + 0.2, 7, 4) + (fbm(uv, 90, 3) - 0.45) * 0.10 + (k2.y - 0.5) * 0.06) * (1.0 - smoothstep(0.0, 0.3, town));
    vec2 cd0 = mod(p - vec2(${CASTLE[0].toFixed(1)}, ${CASTLE[1].toFixed(1)}) + T * 0.5, T) - T * 0.5; float keep = length(cd0) + (fbm(uv, 70, 3) - 0.45) * 130.0;
    wood = max(wood, smoothstep(98.0, 108.0, keep) * smoothstep(440.0, 400.0, keep));
    wood = max(wood, step(0.935, k2.y) * smoothstep(2.0, 6.0, border) * (1.0 - step(0.01, town)));
    float lane = min(edge, street); float road = smoothstep(4.2, 2.6, lane) ;
    wood *= smoothstep(5.0, 11.0, lane);
    hedge *= smoothstep(5.0, 8.0, lane);
    float row = step(0.52, h2(bid + 900).x) * smoothstep(1.6, 0.4, abs(edge - 9.0)) * step(0.3, h2(ivec2(p / 60.0)).x);
    if (uMask > 0.5) { c = vec4(wood, max(hedge * 0.55, row * (1.0 - wood)), town, 1.0); return; }

    // Crowns side by side, lit a little from above.
    vec2 cg = uv * 860.0; ivec2 ci = ivec2(floor(cg)); float cd = 9.0; vec2 ch = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 r = h2(wrap(ci + ivec2(x, y), 860)); float d = length(vec2(ci + ivec2(x, y)) + r - cg); if (d < cd) { cd = d; ch = r; } }
    vec3 crowns = mix(vec3(0.022, 0.042, 0.013), vec3(0.046, 0.062, 0.018), ch.x) * mix(1.25, 0.35, smoothstep(0.15, 0.85, cd));
    vec3 col = mix(crop, crowns, max(wood, hedge));
    // Gardens, yards and roofs.
    vec2 yg = uv * 372.0; ivec2 yi = ivec2(floor(yg)); vec2 yh = h2(wrap(yi, 372)); vec2 yq = abs(fract(yg) - 0.5);
    vec3 yard = mix(grass * 1.1, vec3(0.13, 0.12, 0.10), step(0.72, yh.x)) * (0.7 + 0.6 * noise(uv * 900.0, 900));
    yard = mix(yard, yh.y < 0.6 ? vec3(0.17, 0.075, 0.050) : vec3(0.085, 0.085, 0.092), step(max(yq.x, yq.y * 1.3), 0.24) * step(0.45, yh.x));
    yard = mix(yard, vec3(0.03, 0.05, 0.015), smoothstep(0.44, 0.5, max(yq.x, yq.y)) * 0.7);
    col = mix(col, yard, town);
    col = mix(col, grass, smoothstep(8.0, 5.0, lane) * 0.7);
    col = mix(col, vec3(0.175, 0.168, 0.158), road);
    c = vec4(sqrt(col), 1.0);
  }`;

/** Per tree: half width, middle and half height of the crown, clump size. A negative clump size makes a conifer. */
const SHAPES = [
  [0.4, 0.6, 0.36, 1.0],
  [0.36, 0.62, 0.36, 0.85],
  [0.42, 0.57, 0.37, 1.15],
  [0.33, 0.6, 0.38, 0.75],
  [0.38, 0.63, 0.33, 0.9],
  [0.13, 0.54, 0.43, 0.55],
  [0.2, 0, 0, -1],
  [0.26, 0, 0, -1],
  [0.15, 0, 0, -1],
  [0.29, 0.77, 0.2, 0.7],
  [0.21, 0.6, 0.37, 0.55],
  [0.46, 0.56, 0.34, 1.05],
  [0.44, 0.24, 0.26, 0.8],
  [0.34, 0.58, 0.38, 0.6],
  [0.3, 0.55, 0.42, 0.8],
  [0.31, 0, 0, -1],
] as const;
/** Leaf colors, as shares of light sent back. */
const LEAVES = [
  [0.046, 0.076, 0.02],
  [0.06, 0.084, 0.02],
  [0.036, 0.064, 0.018],
  [0.088, 0.088, 0.022],
  [0.05, 0.07, 0.024],
  [0.056, 0.082, 0.024],
  [0.02, 0.04, 0.019],
  [0.026, 0.046, 0.024],
  [0.018, 0.034, 0.02],
  [0.034, 0.054, 0.028],
  [0.096, 0.096, 0.028],
  [0.04, 0.06, 0.017],
  [0.048, 0.066, 0.022],
  [0.11, 0.07, 0.022],
  [0.054, 0.078, 0.019],
  [0.08, 0.066, 0.024],
] as const;

/** Sixteen trees, each drawn once from its leaf clumps: how it faces the light, and how deep in shade. */
const TREES = /* glsl */ `precision highp float; in vec2 vUv; out vec4 c;
  ${COMMON}
  const vec4 SHAPE[16] = vec4[16](${SHAPES.map((v) => `vec4(${v.map((x) => x.toFixed(3)).join(', ')})`).join(', ')});
  void main() {
    vec2 g = vUv * 4.0; ivec2 cell = ivec2(floor(g)); int id = cell.x + cell.y * 4; vec4 shape = SHAPE[id];
    vec2 q = (fract(g) - vec2(0.5, 0.0)) * 1.06 - vec2(0.0, 0.03);
    vec2 leaf = vec2(noise(q * 34.0 + float(id) * 40.0, 4096), noise(q * 34.0 + 500.0 + float(id) * 40.0, 4096)) - 0.5;
    vec2 fine = vec2(noise(q * 80.0 + float(id) * 90.0, 4096), noise(q * 80.0 + 900.0, 4096)) - 0.5;
    vec2 e = q + leaf * 0.050 + fine * 0.030;
    float a = 0.0, z = -1.0, ao = 1.0; vec3 n = vec3(0.0, 0.0, 1.0);
    if (shape.w < 0.0) {
      float y = clamp((q.y - 0.06) / 0.92, 0.0, 1.0), tier = fract(y * (8.0 + float(id % 4)) + leaf.x * 0.7);
      float w = pow(1.0 - y, 0.9) * shape.x * (0.60 + 0.44 * (1.0 - tier)) + 0.006;
      a = step(abs(e.x), w) * step(0.06, q.y) * step(q.y, 0.985);
      n = normalize(vec3(e.x / max(w, 0.01) * 0.95 + leaf.x, 0.35 + fine.y, 0.55)); ao = (0.30 + 0.70 * (1.0 - tier)) * (0.45 + 0.55 * y);
    } else {
      vec2 mid = vec2(0.0, shape.y), size = shape.xz;
      for (int i = 0; i < 46; i++) {
        vec2 r = h2(ivec2(i, id)), r2 = h2(ivec2(i + 100, id));
        float ang = r.x * 6.2831853, rad = sqrt(r.y) * 0.86; vec2 at = mid + vec2(cos(ang), sin(ang)) * rad * size * (0.80 + 0.20 * r2.y);
        float depth = (r2.x * 2.0 - 1.0) * sqrt(max(1.0 - rad * rad, 0.0)) * size.x * 0.75, s = mix(0.070, 0.135, r2.y) * shape.w;
        vec2 d = e - at; float k = s * s - dot(d, d);
        if (k > 0.0 && depth + sqrt(k) > z) { z = depth + sqrt(k); a = 1.0;
          vec3 whole = normalize(vec3((q - mid) / size, 0.7)); n = normalize(vec3(d, sqrt(k)) / s * 0.75 + whole * 0.75 + vec3(fine, 0.0) * 1.1);
          ao = clamp(0.36 + (z / size.x) * 0.45 + (q.y - mid.y) / size.y * 0.24 + d.y / s * 0.16, 0.12, 1.0); }
      }
      a *= step(id == 13 ? -0.14 : -0.38, leaf.y + fine.x);
    }
    ao *= 0.80 + 0.8 * (fine.x + 0.25);
    float trunk = step(abs(q.x + 0.004 * sin(q.y * 40.0)), (id == 11 ? 0.026 : 0.016) * (1.3 - q.y)) * step(q.y, id == 9 ? 0.72 : 0.45) * step(0.5, float(id != 12));
    if (a < 0.5 && trunk > 0.5) { a = 1.0; n = normalize(vec3(q.x * 60.0, 0.0, 0.6)); ao = id == 10 ? 0.5 : 0.12; }
    c = vec4(vec3(n.xy * 0.5 + 0.5, ao) * a, a);
  }`;

const quad = `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const random = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return ((seed >>> 8) & 0xffffff) / 0x1000000;
};

const UP = new THREE.Vector3(0, 1, 0);

/** The countryside under the sky. */
export class Land {
  readonly group = new THREE.Group();
  readonly uniforms = {
    uMap: { value: null as THREE.Texture | null },
    uTrees: { value: null as THREE.Texture | null },
    uMask: { value: null as THREE.Texture | null },
    uLight: { value: new THREE.Vector3(0, 1, 0) },
    uSun: { value: new THREE.Color() },
    uNight: { value: 0 },
    /** Lit windows and street lamps, already set against the exposure. */
    uLamp: { value: 0 },
    uOff: { value: new THREE.Vector2(START.x, START.z) },
    uLeaf: { value: LEAVES.map((v) => new THREE.Vector3(...v)) },
    uTime: { value: 0 },
    uWet: { value: 0 },
    uSnow: { value: 0 },
    uGloom: { value: 0 },
  };
  private readonly near = new THREE.Group();
  private shadows!: THREE.Mesh;

  static async make(renderer: THREE.WebGLRenderer): Promise<Land> {
    const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const materials = [PAINT, TREES].map((shader) => baker(shader, {}));
    await compiled(renderer, () => {
      for (const material of materials) cover(renderer, material, target);
    });
    const land = new Land();
    await land.build(renderer);
    // Only now: a shader lasts as long as something uses it.
    for (const material of materials) material.dispose();
    target.dispose();
    return land;
  }

  private constructor() {}

  private async build(renderer: THREE.WebGLRenderer): Promise<void> {
    const small = handheld || innerWidth < 800;
    const village = VILLAGES.map(([x, z], i) => new THREE.Vector3(x, z, i * 1.37));
    const map = bake(
      renderer,
      small ? 2048 : 4096,
      small ? 2048 : 4096,
      PAINT,
      { uMask: { value: 0 }, uVillage: { value: village } },
      true,
    );
    const mask = bake(
      renderer,
      1024,
      1024,
      PAINT,
      { uMask: { value: 1 }, uVillage: { value: village } },
      true,
    );
    const trees = bake(renderer, 2048, 2048, TREES, {}, false);
    this.uniforms.uMap.value = map.texture;
    this.uniforms.uMask.value = mask.texture;
    this.uniforms.uTrees.value = trees.texture;

    const where = new Uint8Array(1024 * 1024 * 4);
    // The page goes on while the chip paints.
    await renderer.readRenderTargetPixelsAsync(mask, 0, 0, 1024, 1024, where);
    const spots = this.plant(where, small ? 26000 : 120000);
    this.shadows = this.makeShadows(spots);
    this.near.add(this.shadows, this.makeTrees(spots), this.makeHouses(village));
    this.near.add(this.landmark(castle(), CASTLE, 0), this.landmark(windmill(), MILL, 1));
    this.group.add(this.makeFields(), this.near);
  }

  /** heading: where the view looks, from north toward east. The land turns with it, so the castle keeps its place. */
  update(
    dt: number,
    camera: THREE.Camera,
    heading: number,
    light: THREE.Vector3,
    sun: THREE.Color,
    night: number,
    gloom: number,
  ): void {
    const u = this.uniforms;
    // In a tall, narrow view the castle would stand beside the frame.
    heading += camera instanceof THREE.PerspectiveCamera && camera.aspect < 1 ? 0.22 : 0;
    this.group.rotation.y = -heading;
    u.uLight.value.copy(light).applyAxisAngle(UP, heading);
    u.uSun.value.copy(sun);
    u.uNight.value = night;
    u.uGloom.value = gloom;
    const t = (u.uTime.value += dt);
    // A slow drift: near things slide past far ones.
    u.uOff.value.set(START.x + 170 * Math.sin(t / 42), START.z + 60 * Math.sin(t / 59));
    // Trees are smaller than a pixel from up there.
    this.near.visible = camera.position.y < 3200;
    this.shadows.visible = light.y > 0.02 && gloom < 0.4;
  }

  /** Trees where the painting shows woods, hedges and lines of trees. */
  private plant(where: Uint8Array, most: number): Float32Array {
    const rnd = random(7),
      found: number[] = [];
    const pick = (kinds: number[]) => kinds[Math.floor(rnd() * kinds.length)] ?? 0;
    for (let i = 0; i < 1024 * 1024; i++) {
      const wood = where[i * 4] ?? 0,
        row = where[i * 4 + 1] ?? 0,
        town = where[i * 4 + 2] ?? 0;
      const x = ((i % 1024) + rnd()) * 8,
        z = (Math.floor(i / 1024) + rnd()) * 8;
      // Only where the view can reach.
      const ahead = ((x - START.x + T * 4.5) % T) - T / 2,
        side = ((z - START.z + T * 4.5) % T) - T / 2,
        far = Math.hypot(ahead, side);
      if (ahead < -250 || Math.abs(side) > ahead * 1.25 + 620 || far > REACH + 200) continue;
      const chance =
        wood > 90
          ? far < 2300
            ? 1
            : 0.7
          : row > 24
            ? (row / 255) * 0.95
            : town > 100
              ? 0.1
              : 0.0016;
      if (rnd() > chance) continue;
      // A clearing around the windmill, open toward the viewer.
      if (Math.hypot((x - MILL[0] + 45) / 1.5, z - MILL[1]) < 66) continue;
      // Each part of a wood has its own mix.
      const stand = Math.sin(x / 410 + 1) + Math.sin(z / 330) + Math.sin((x + z) / 170) * 0.6;
      const kind =
        wood > 90
          ? stand > 0.95
            ? pick([6, 7, 8, 8, 9])
            : stand > 0.35
              ? pick([6, 9, 0, 2, 11, 15])
              : stand > -0.7
                ? pick([0, 1, 2, 2, 4, 11, 14, 14])
                : pick([3, 10, 10, 13, 1, 4, 7])
          : row > 24
            ? pick([5, 12, 12, 0, 1, 10, 14])
            : pick([0, 2, 3, 11, 5, 10, 12]);
      const tall =
        kind === 12
          ? 3 + rnd() * 3.5
          : (kind === 5 ? 21 : kind >= 6 && kind <= 8 ? 19 : 14) * (0.62 + rnd() * 0.72);
      found.push(x, z, tall, kind + rnd() * 0.98);
    }
    const n = found.length / 4,
      keep = Math.min(1, most / n),
      out: number[] = [];
    for (let i = 0; i < n; i++)
      if (rnd() < keep)
        out.push(found[i * 4]!, found[i * 4 + 1]!, found[i * 4 + 2]!, found[i * 4 + 3]!);
    return new Float32Array(out);
  }

  private makeFields(): THREE.Mesh {
    const pos: number[] = [0, 0, 0],
      idx: number[] = [];
    const RINGS = 230,
      SEG = 360;
    for (let i = 1; i <= RINGS; i++) {
      const r = 40 * Math.pow(3.4e5 / 40, (i - 1) / (RINGS - 1));
      const y = Math.sqrt(R * R - r * r) - R;
      for (let k = 0; k < SEG; k++) {
        const a = (k / SEG) * Math.PI * 2;
        pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
        const n = (k + 1) % SEG,
          at = 1 + (i - 1) * SEG;
        if (i === 1) idx.push(0, 1 + n, 1 + k);
        else idx.push(at + k, at + k - SEG, at + n, at + n, at + k - SEG, at + n - SEG);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setIndex(idx);
    return this.mesh(
      geometry,
      `out vec3 vW, vN; void main() {
        vW = position; vec2 q = position.xz; float e = max(25.0, length(q) * 0.02), y = relief(q, uOff); vW.y += y;
        vN = normalize(vec3(y - relief(q + vec2(e, 0.0), uOff), e, y - relief(q + vec2(0.0, e), uOff)));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vW, 1.0); }`,
      `in vec3 vW, vN; uniform sampler2D uMap, uMask; out vec4 c;
      vec3 paint(vec2 uv) { vec3 s = texture(uMap, uv).rgb; return s * s; }
      // Lamps on a grid of this size, as soft points that hold together from far away.
      vec3 lamps(vec2 p, float size, float town) {
        vec2 s = p / size; ivec2 i = ivec2(floor(s)); vec2 r = h2(i + int(size));
        float on = step(1.0 - 0.75 * town - 0.010, r.x) * smoothstep(0.17, 0.0, length(s - vec2(i) - 0.5 - (r - 0.5) * 0.5));
        return mix(vec3(1.0, 0.50, 0.18), vec3(1.0, 0.78, 0.5), r.y) * on;
      }
      void main() {
        vec2 p = vW.xz + uOff, uv = p / T, wide = p / TW;
        float dist = length(vW - cameraPosition);
        float texel = max(length(dFdx(p)), length(dFdy(p)));
        vec3 a = paint(uv);
        // Far away, swap in the same land turned on its side, so the pattern never lines up.
        float swap = smoothstep(4200.0, 9000.0, dist) * smoothstep(0.40, 0.60, noise(wide * 18.0, 18));
        if (swap > 0.0) a = mix(a, paint(uv.yx + 0.371), swap);
        // Moonlight shows hardly any color.
        a = mix(a, vec3(dot(a, vec3(0.30, 0.55, 0.15))), uNight * 0.72) * (1.0 - 0.45 * uNight);
        // Livelier than bare numbers would give under a low sun, as the eye sees it.
        a = mix(vec3(dot(a, vec3(0.33))), a, 1.25) * 1.75 * (0.70 + 0.60 * noise(wide * 11.0, 11));
        // Up close, tufts and clods; each size fades out before it gets finer than a pixel.
        float f1 = smoothstep(1.1, 0.35, texel), f2 = smoothstep(3.4, 1.1, texel), f3 = smoothstep(11.0, 3.6, texel);
        a *= 1.0 + (noise(uv * 4096.0, 4096) - 0.5) * 0.75 * f1 + (noise(uv * 1365.0, 1365) - 0.5) * 0.55 * f2 + (noise(uv * 410.0, 410) - 0.5) * 0.40 * f3;
        float bank = river(p), edge = max(texel, 1.5);
        float water = 1.0 - smoothstep(23.0 - edge, 23.0 + edge, bank);
        a = mix(a, vec3(0.070, 0.085, 0.040), smoothstep(40.0, 26.0, bank));
        vec3 slope = normalize(vN);
        a = mix(a, vec3(0.19, 0.175, 0.15) * (0.6 + 0.8 * noise(uv * 700.0, 700)), smoothstep(0.93, 0.86, slope.y + (noise(uv * 190.0, 190) - 0.5) * 0.12));
        a *= 1.0 - 0.30 * uWet;
        a = mix(a, vec3(0.62, 0.66, 0.72), uSnow * smoothstep(0.80, 0.95, slope.y) * (0.72 + 0.28 * noise(uv * 300.0, 300)));
        float up = max(uLight.y, 0.0), face = max(dot(slope, uLight), 0.0) * smoothstep(-0.02, 0.04, uLight.y) * (1.0 - 0.85 * uGloom);
        // Clouds passing over dapple the fields.
        float shade = smoothstep(0.42, 0.62, noise(wide * 23.0 + uTime * 0.004, 23) * 0.65 + noise(wide * 51.0 + uTime * 0.006, 51) * 0.35);
        vec3 lit = a * (uSun * face * mix(1.0, 0.35, shade) + ambient(uSun, up) * (1.0 + 0.6 * uGloom)) / 3.14159;
        vec3 V = normalize(cameraPosition - vW);
        float calm = 1.0 - smoothstep(1.0, 14.0, texel);
        vec2 wave = (vec2(noise(uv * 2048.0 + uTime * 0.5, 2048), noise(uv * 2048.0 + 40.0 - uTime * 0.4, 2048)) - 0.5) * 0.05 * calm;
        vec3 N = normalize(vec3(wave.x, 1.0, wave.y)), H = normalize(V + uLight);
        float F = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 wet = vec3(0.32, 0.46, 0.66) * dot(uSun, vec3(0.33)) * (0.05 + 0.32 * up) * (0.12 + F) + uSun * pow(max(dot(N, H), 0.0), 380.0) * (0.4 + 3.0 * F) * (1.0 - 0.98 * uGloom);
        float mist = (1.0 - exp(-dist / 15000.0)) * exp(-max(cameraPosition.y, 0.0) / 5000.0);
        vec3 airlight = (vec3(0.30, 0.42, 0.58) * dot(uSun, vec3(0.33)) * (0.13 + 0.8 * up) + uSun * 0.018) / 3.14159;
        // Thin mist lies along the river.
        lit = mix(lit, airlight * 1.6, 0.16 * smoothstep(620.0, 60.0, bank) * smoothstep(0.35, 0.75, noise(wide * 70.0 + uTime * 0.01, 70)) * smoothstep(300.0, 1500.0, dist));
        lit = mix(lit, airlight, mist * 0.75); wet = mix(wet, airlight, mist * 0.6);
        vec3 glow = vec3(0.0);
        if (uLamp > 0.0) {
          float town = max(texture(uMask, uv).b, smoothstep(0.50, 0.80, fbm(wide, 8, 3) + 0.12) * smoothstep(2500.0, 6000.0, dist));
          // Lamps merge into larger points with distance; two sizes cross over so none of them pops.
          float level = max(0.0, log2(dist / 1500.0)), k = floor(level);
          vec3 fine = lamps(p, 32.0 * exp2(k), town), coarse = lamps(p, 64.0 * exp2(k), town);
          glow = (mix(fine, coarse, smoothstep(0.55, 1.0, level - k)) * 3.4 + vec3(1.0, 0.6, 0.3) * town * 0.02) * uLamp;
        }
        c = vec4(mix(lit, wet, water) + glow * (1.0 - water), 1.0);
      }`,
    );
  }

  private makeTrees(spots: Float32Array): THREE.Mesh {
    return this.mesh(
      scatter([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], [0, 1, 2, 0, 2, 3], spots),
      `in vec4 aSpot; out vec2 vUv; out vec3 vRight, vTo; out float vKind, vRand;
      void main() {
        vec2 q = mod(aSpot.xy - uOff + T * 0.5, T) - T * 0.5; float d = length(q);
        float size = aSpot.z * smoothstep(${REACH}.0, ${REACH - 700}.0, d) * step(30.0, river(q + uOff));
        vRand = fract(aSpot.w); vKind = floor(aSpot.w);
        vRight = vec3(-q.y, 0.0, q.x) / max(d, 1.0);
        vec3 w = vec3(q.x, relief(q, uOff) - d * d / (2.0 * R) - 0.8, q.y) + vRight * position.x * size + vec3(0.0, position.y * size, 0.0);
        vTo = normalize(cameraPosition - w);
        float flip = fract(vRand * 7.0) < 0.5 ? -1.0 : 1.0;
        vUv = (vec2(position.x * flip + 0.5, position.y) * 0.98 + 0.01 + vec2(mod(vKind, 4.0), floor(vKind / 4.0))) / 4.0;
        vRight *= flip;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0);
      }`,
      `in vec2 vUv; in vec3 vRight, vTo; in float vKind, vRand; uniform sampler2D uTrees; uniform vec3 uLeaf[16]; out vec4 c;
      void main() {
        vec4 t = texture(uTrees, vUv);
        // Small, far trees lose leaves to averaging; widen the cut so they stay full.
        float lod = max(0.0, log2(length(fwidth(vUv) * 2048.0)));
        float a = t.a * (1.0 + lod * 0.28);
        a = clamp((a - 0.5) / max(fwidth(a), 0.001) + 0.5, 0.0, 1.0);
        if (a < 0.05) discard;
        vec2 f = clamp(t.rg / max(t.a, 0.2) * 2.0 - 1.0, -1.0, 1.0) * smoothstep(0.1, 0.7, t.a);
        // Edges are thin and mixed with emptiness: keep them a touch darker, never brighter, than the crown.
        float ao = t.b * mix(0.88, 1.0, smoothstep(0.3, 1.0, t.a));
        vec3 flatTo = normalize(vec3(vTo.x, 0.0, vTo.z));
        vec3 n = normalize(vRight * f.x + vec3(0.0, f.y, 0.0) + flatTo * sqrt(max(1.0 - dot(f, f), 0.02)));
        int kind = int(vKind + 0.5); bool fir = kind == 15 || (kind > 5 && kind < 10);
        vec3 leaf = uLeaf[kind] * mix(vec3(0.82, 0.92, 1.0), vec3(1.30, 1.06, 0.86), vRand);
        leaf = mix(leaf, vec3(dot(leaf, vec3(0.3, 0.55, 0.15))), uNight * 0.75);
        leaf *= (0.8 + 0.4 * fract(vRand * 13.0)) * (1.0 - 0.25 * uWet);
        leaf = mix(leaf, vec3(0.60, 0.64, 0.70), uSnow * smoothstep(0.15, 0.75, n.y + t.b * 0.4) * 0.85);
        float up = max(uLight.y, 0.0), front = dot(n, uLight);
        float through = pow(max(dot(-vTo, uLight), 0.0), 3.0) * (fir ? 0.10 : 0.30);
        vec3 lit = leaf * (uSun * (max(front * 0.8 + 0.2, 0.0) * ao + through * ao * ao) * smoothstep(-0.02, 0.05, uLight.y) * (1.0 - 0.85 * uGloom) + ambient(uSun, up) * (1.0 + 0.6 * uGloom) * (0.6 + 0.6 * n.y) * ao * 1.8) / 3.14159;
        c = vec4(lit, a);
      }`,
      true,
    );
  }

  /** Low sun throws long shadows over the fields. */
  private makeShadows(spots: Float32Array): THREE.Mesh {
    const mesh = this.mesh(
      scatter([-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1], [0, 1, 2, 0, 2, 3], spots),
      `in vec4 aSpot; out vec2 vP; out float vA;
      void main() {
        vec2 q = mod(aSpot.xy - uOff + T * 0.5, T) - T * 0.5; float d = length(q);
        float size = aSpot.z * smoothstep(${REACH}.0, ${REACH - 1200}.0, d) * step(30.0, river(q + uOff));
        vec2 away = -normalize(uLight.xz + 1e-4), side = vec2(-away.y, away.x);
        float long_ = min(length(uLight.xz) / max(uLight.y, 0.01), 6.0) + 0.35;
        vec2 at = q + side * position.x * size * 0.72 + away * (position.z * long_ - 0.2) * size;
        vP = vec2(position.x * 2.0, position.z); vA = smoothstep(0.02, 0.10, uLight.y) * mix(1.0, 0.55, smoothstep(1.0, 6.0, long_));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at.x, relief(at, uOff) - d * d / (2.0 * R) + 0.7, at.y, 1.0);
      }`,
      `in vec2 vP; in float vA; out vec4 c;
      void main() { float y = vP.y * 2.0 - 1.0; float r = length(vec2(vP.x, y)); c = vec4(0.0, 0.0, 0.0, smoothstep(1.0, 0.55, r) * 0.55 * vA); }`,
    );
    const m = mesh.material as THREE.ShaderMaterial;
    m.transparent = true;
    m.depthWrite = false;
    mesh.renderOrder = 1;
    return mesh;
  }

  private makeHouses(villages: THREE.Vector3[]): THREE.Mesh {
    const rnd = random(21),
      spots: number[] = [],
      sizes: number[] = [];
    for (const v of villages) {
      for (let k = 0; k < STREETS; k++) {
        const a = v.z + (k * Math.PI * 2) / STREETS,
          dx = Math.cos(a),
          dz = Math.sin(a);
        for (let at = 34; at < 330; at += 17 + rnd() * 16)
          for (const side of [-1, 1]) {
            if (rnd() < 0.18 + at / 900) continue;
            const off = side * (13 + rnd() * 5);
            spots.push(
              v.x + dx * at - dz * off,
              v.y + dz * at + dx * off,
              a + (rnd() < 0.7 ? 0 : Math.PI / 2),
              rnd(),
            );
            sizes.push(9 + rnd() * 6, 4.2 + rnd() * 2.6, 7 + rnd() * 2, 0);
          }
      }
      // The church: a nave and a tower with a spire.
      spots.push(v.x + 14, v.y + 6, 0.4, 0.3, v.x + 1, v.y + 0.5, 0.4, 0.31);
      sizes.push(26, 9, 11, 1, 6.5, 21, 6.5, 2);
    }
    const g = new THREE.InstancedBufferGeometry();
    // A unit house: walls, two gables and a roof with eaves; w tells roof from wall.
    const p: number[] = [],
      part: number[] = [];
    const face = (q: number[][], w: number) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        p.push(...(q[i] ?? q[2]!));
        part.push(w);
      }
    };
    const h = 0.5;
    face(
      [
        [-h, 0, h],
        [h, 0, h],
        [h, 1, h],
        [-h, 1, h],
      ],
      0,
    );
    face(
      [
        [h, 0, -h],
        [-h, 0, -h],
        [-h, 1, -h],
        [h, 1, -h],
      ],
      0,
    );
    face(
      [
        [h, 0, h],
        [h, 0, -h],
        [h, 1, -h],
        [h, 1, h],
      ],
      0,
    );
    face(
      [
        [-h, 0, -h],
        [-h, 0, h],
        [-h, 1, h],
        [-h, 1, -h],
      ],
      0,
    );
    face(
      [
        [h, 1, h],
        [h, 1, -h],
        [h, 2, 0],
      ],
      0,
    );
    face(
      [
        [-h, 1, -h],
        [-h, 1, h],
        [-h, 2, 0],
      ],
      0,
    );
    face(
      [
        [-0.54, 0.95, 0.56],
        [0.54, 0.95, 0.56],
        [0.54, 2, 0],
        [-0.54, 2, 0],
      ],
      1,
    );
    face(
      [
        [0.54, 0.95, -0.56],
        [-0.54, 0.95, -0.56],
        [-0.54, 2, 0],
        [0.54, 2, 0],
      ],
      1,
    );
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
    g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(spots), 4));
    g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(sizes), 4));
    g.instanceCount = spots.length / 4;
    return this.mesh(
      g,
      `in vec4 aSpot, aSize; in float aPart; out vec3 vW, vP; out float vPart, vRand, vType;
      void main() {
        vec2 q = mod(aSpot.xy - uOff + T * 0.5, T) - T * 0.5; float d = length(q);
        vec3 s = aSize.xyz * smoothstep(${REACH}.0, ${REACH - 700}.0, d) * step(34.0, river(q + uOff));
        vec3 v = position; float over = max(v.y - 1.0, 0.0);
        // The tower's roof closes to a point.
        if (aSize.w > 1.5) { v.xz *= 1.0 - over; v.y = min(v.y, 1.0) + over * 0.62; }
        else v.y = min(v.y, 1.0) + over * (s.z * 0.46 / max(s.y, 0.1));
        vP = vec3(v.x * aSize.x, v.y * aSize.y, v.z * aSize.z); v *= s;
        float k = cos(aSpot.z), j = sin(aSpot.z);
        vW = vec3(q.x + v.x * k - v.z * j, v.y + relief(q, uOff) - 0.6 - d * d / (2.0 * R), q.y + v.x * j + v.z * k);
        vPart = aPart; vRand = aSpot.w; vType = aSize.w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vW, 1.0);
      }`,
      `in vec3 vW, vP; in float vPart, vRand, vType; out vec4 c;
      void main() {
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, cameraPosition - vW) < 0.0) n = -n;
        vec3 wall = vRand < 0.45 ? vec3(0.55, 0.52, 0.46) : vRand < 0.8 ? vec3(0.27, 0.13, 0.085) : vec3(0.40, 0.36, 0.29);
        vec3 roof = fract(vRand * 5.0) < 0.6 ? vec3(0.235, 0.085, 0.050) : vec3(0.070, 0.072, 0.080);
        if (vType > 0.5) { wall = vec3(0.30, 0.28, 0.24); roof = vec3(0.060, 0.065, 0.075); }
        vec2 w = vec2(abs(vP.x) > abs(vP.z) * 1.4 ? vP.z : vP.x, vP.y); vec2 cell = abs(fract(w / vec2(2.8, 2.7)) - vec2(0.5, 0.55));
        float fade = smoothstep(1.4, 0.4, length(fwidth(vP)));
        float window = step(cell.x, 0.16) * step(cell.y, 0.22) * (1.0 - vPart) * fade * step(vType, 0.5);
        vec3 a = mix(mix(wall, roof, vPart), vec3(0.03, 0.035, 0.045), window);
        float up = max(uLight.y, 0.0);
        vec3 lit = a * (uSun * max(dot(n, uLight), 0.0) * smoothstep(-0.02, 0.04, uLight.y) + ambient(uSun, up) * (0.75 + 0.45 * n.y)) / 3.14159;
        lit += vec3(1.0, 0.62, 0.26) * uLamp * mix(0.35, window * 2.6, fade) * step(0.4, fract(vRand * 23.0)) * (1.0 - vPart) * step(vType, 0.5);
        c = vec4(lit, 1.0);
      }`,
    );
  }

  private landmark(geometry: THREE.BufferGeometry, at: [number, number], mill: number): THREE.Mesh {
    const mesh = this.mesh(
      geometry,
      `uniform vec3 uAt; in float aPart; out vec3 vW, vP; out float vPart;
      void main() {
        vec2 q = mod(uAt.xy - uOff + T * 0.5, T) - T * 0.5; vec3 v = position;
        if (aPart > 2.5) { float a = uTime * 0.55, s = sin(a), k = cos(a); v.y -= 18.0; v.yz = vec2(v.y * k - v.z * s, v.y * s + v.z * k); v.y += 18.0; }
        v *= uAt.z > 0.5 ? 1.8 : 1.12; vP = position; vPart = aPart;
        vW = vec3(q.x + v.x, v.y + relief(q, uOff), q.y + v.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vW, 1.0);
      }`,
      `in vec3 vW, vP; in float vPart; uniform vec3 uAt; out vec4 c;
      void main() {
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, cameraPosition - vW) < 0.0) n = -n;
        vec2 w = vec2(abs(n.x) > abs(n.z) ? vP.z : vP.x, vP.y);
        float age = noise(w * 0.16 + 40.0, 4096) * 0.6 + noise(w * 0.7 + 90.0, 4096) * 0.4;
        vec3 a = mix(vec3(0.20, 0.180, 0.145), vec3(0.38, 0.345, 0.28), age);
        // Rain has darkened the feet of the walls, and ivy climbs them.
        a = mix(a, vec3(0.045, 0.062, 0.022), smoothstep(0.52, 0.72, noise(w * 0.12 + 7.0, 4096)) * smoothstep(17.0, 3.0, vP.y));
        if (vPart > 0.5) a = mix(vec3(0.050, 0.058, 0.074), vec3(0.085, 0.092, 0.108), age);
        if (vPart > 1.5) a = vec3(0.58, 0.56, 0.51) * (0.8 + 0.3 * age);
        if (vPart > 2.5) a = vec3(0.46, 0.40, 0.31);
        vec2 cell = w / vec2(4.6, 6.2), f = abs(fract(cell) - 0.5); vec2 r = h2(ivec2(floor(cell)) + 300);
        float window = step(f.x, 0.10) * step(f.y, 0.20) * step(0.55, r.x) * step(vPart, 0.5) * step(3.0, vP.y) * step(abs(n.y), 0.5);
        a = mix(a, vec3(0.02), window);
        float up = max(uLight.y, 0.0), low = smoothstep(-6.0, 22.0, vP.y);
        vec3 lit = a * (uSun * max(dot(n, uLight), 0.0) * smoothstep(-0.02, 0.04, uLight.y) + ambient(uSun, up) * (0.75 + 0.45 * n.y) * mix(0.55, 1.0, low)) / 3.14159;
        lit += vec3(1.0, 0.60, 0.25) * uLamp * (window * step(0.62, r.y) * 3.0 + (1.0 - low) * 0.05 * step(uAt.z, 0.5));
        c = vec4(lit, 1.0);
      }`,
    );
    const m = mesh.material as THREE.ShaderMaterial;
    m.uniforms = { ...this.uniforms, uAt: { value: new THREE.Vector3(at[0], at[1], mill) } };
    return mesh;
  }

  private mesh(
    geometry: THREE.BufferGeometry,
    vertexShader: string,
    fragment: string,
    soft = false,
  ): THREE.Mesh {
    const head = `precision highp float; precision highp int; uniform vec2 uOff; uniform vec3 uLight, uSun; uniform float uNight, uLamp, uTime, uWet, uSnow, uGloom; ${COMMON}\n`;
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        side: THREE.DoubleSide,
        uniforms: this.uniforms,
        vertexShader: head + vertexShader,
        fragmentShader: head + fragment,
        alphaToCoverage: soft,
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  }
}

function scatter(
  corners: number[],
  index: number[],
  spots: Float32Array,
): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  g.setIndex(index);
  g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spots, 4));
  g.instanceCount = spots.length / 4;
  return g;
}

const baker = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: quad,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });

function cover(
  renderer: THREE.WebGLRenderer,
  material: THREE.Material,
  target: THREE.WebGLRenderTarget,
) {
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  renderer.setRenderTarget(target);
  renderer.render(plane, new THREE.Camera());
  renderer.setRenderTarget(null);
  plane.geometry.dispose();
}

function bake(
  renderer: THREE.WebGLRenderer,
  w: number,
  h: number,
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform>,
  repeat: boolean,
) {
  const target = new THREE.WebGLRenderTarget(w, h, {
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    anisotropy: Math.min(16, renderer.capabilities.getMaxAnisotropy()),
    wrapS: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    wrapT: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
  });
  const material = baker(fragmentShader, uniforms);
  cover(renderer, material, target);
  material.dispose();
  return target;
}
