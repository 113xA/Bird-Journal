import * as THREE from 'three';

export const MAX_BIRDS = 300;

const vertex = /* glsl */ `
in vec3 aPos;
in vec3 aVel;
in vec3 aUp;
in vec4 aSeed; // phase, flap speed, size, kind
in float aSpan; // 0 on the body, up to +-1 at a wing tip
uniform float uTime;
out vec3 vN;
out vec3 vWorld;
out vec3 vBody;
out float vKind;
out float vSpan;

void main() {
  float s = abs(aSpan);
  float beat = uTime * aSeed.y + aSeed.x;
  // Birds rest their wings between bursts of flapping.
  float burst = smoothstep(-0.35, 0.25, sin(uTime * 0.55 + aSeed.x * 3.0));
  float angle = mix(0.16, sin(beat - s * 1.1) * 0.85 + 0.12, burst);
  vec3 p = position;
  vec3 n = normal;
  vBody = position;
  if (s > 0.0) {
    float bend = angle * (0.55 + 0.45 * s);
    float c = cos(bend), si = sin(bend);
    p.y += abs(p.x) * si;
    p.x *= c;
    n = normalize(vec3(-sign(aSpan) * si, c, 0.0));
  } else {
    p.y -= sin(beat) * 0.035 * burst;
  }
  vec3 f = normalize(aVel);
  vec3 r = normalize(cross(f, aUp));
  vec3 u = cross(r, f);
  mat3 m = mat3(r, u, -f);
  vec4 world = modelMatrix * vec4(aPos + m * (p * aSeed.z), 1.0);
  vN = mat3(modelMatrix) * m * n;
  vWorld = world.xyz;
  vKind = aSeed.w;
  vSpan = s;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** Lit in the sky's own units, so exposure treats birds and clouds alike. */
const fragment = /* glsl */ `
precision highp float;
in vec3 vN; in vec3 vWorld; in vec3 vBody; in float vKind; in float vSpan;
uniform vec3 uLight, uSun;
out vec4 outColor;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  // Three kinds: pale like gulls, brown like larks, dark like starlings.
  vec3 back = vKind < 0.34 ? vec3(0.42, 0.45, 0.48) : vKind < 0.67 ? vec3(0.17, 0.12, 0.075) : vec3(0.030, 0.030, 0.036);
  vec3 belly = vKind < 0.34 ? vec3(0.80, 0.80, 0.78) : vKind < 0.67 ? vec3(0.42, 0.36, 0.28) : vec3(0.045, 0.042, 0.045);
  vec3 a = mix(belly, back, smoothstep(-0.03, 0.05, vBody.y));
  // Fine bars fade out before they get thinner than a pixel and start to flicker.
  float line = vBody.z * 70.0 + vSpan * 22.0;
  float bars = 1.0 - 0.14 * (1.0 - sin(line)) * smoothstep(1.6, 0.5, fwidth(line));
  a = mix(a, a * 0.22, smoothstep(0.62, 0.92, vSpan)) * mix(1.0, bars, step(0.001, vSpan));
  float facing = dot(n, uLight);
  float grey = dot(uSun, vec3(0.33));
  vec3 lit = a * (uSun * max(facing, 0.0) + vec3(0.62, 0.78, 1.0) * grey * (0.16 + 0.10 * n.y));
  // Flight feathers let the sun through.
  lit += a * uSun * vec3(1.0, 0.82, 0.60) * max(-facing, 0.0) * 0.55 * step(0.001, vSpan);
  float rim = pow(1.0 - abs(dot(n, v)), 4.0) * pow(max(dot(-v, uLight), 0.0), 3.0);
  outColor = vec4(lit / 3.14159 + uSun * rim * 0.12, 1.0);
}
`;

/** One bird, nose toward -z, about two units across: a turned body, a fan tail, two feathered wings. */
function birdGeometry(): THREE.InstancedBufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const span: number[] = [];
  const tri = (a: number[], b: number[], c: number[], n: number[][], s: number[]) => {
    pos.push(...a, ...b, ...c);
    nor.push(...(n[0] ?? []), ...(n[1] ?? []), ...(n[2] ?? []));
    span.push(...s);
  };
  // Body radius from bill tip to rump.
  const rings: [number, number][] = [
    [-0.78, 0.002],
    [-0.64, 0.026],
    [-0.58, 0.075],
    [-0.47, 0.105],
    [-0.36, 0.1],
    [-0.2, 0.135],
    [0.02, 0.145],
    [0.24, 0.105],
    [0.42, 0.045],
    [0.5, 0.012],
  ];
  const SIDES = 10;
  const at = (i: number, k: number) => {
    const [z, r] = rings[i] ?? [0, 0];
    const a = (k / SIDES) * Math.PI * 2;
    return { p: [Math.cos(a) * r, Math.sin(a) * r * 0.92, z], n: [Math.cos(a), Math.sin(a), 0] };
  };
  for (let i = 0; i < rings.length - 1; i++)
    for (let k = 0; k < SIDES; k++) {
      const a = at(i, k),
        b = at(i + 1, k),
        c = at(i + 1, k + 1),
        d = at(i, k + 1);
      tri(a.p, b.p, c.p, [a.n, b.n, c.n], [0, 0, 0]);
      tri(a.p, c.p, d.p, [a.n, c.n, d.n], [0, 0, 0]);
    }
  const up = [0, 1, 0];
  // Tail: a slightly forked fan.
  const FAN = 6;
  for (let i = 0; i < FAN; i++) {
    const edge = (k: number) => {
      const a = (k / FAN - 0.5) * 0.8;
      const len = 0.42 + Math.abs(k / FAN - 0.5) * 0.16;
      return [Math.sin(a) * len, 0.01, 0.4 + Math.cos(a) * len];
    };
    tri([0, 0.02, 0.34], edge(i), edge(i + 1), [up, up, up], [0, 0, 0]);
  }
  // Wings: leading edge sweeps back past the wrist, trailing edge is cut into primaries.
  const N = 14;
  for (const side of [-1, 1]) {
    const lead = (s: number) =>
      -0.27 - Math.sin(s * Math.PI * 0.62) * 0.17 + Math.pow(s, 2.4) * 0.52;
    const chord = (s: number) => 0.36 * (1 - Math.pow(s, 3)) * (1 - 0.18 * s) + 0.015;
    for (let i = 0; i < N; i++) {
      const s0 = i / N,
        s1 = (i + 1) / N;
      const x = (s: number) => side * (0.07 + s * 1.02);
      const notch = s0 > 0.5 ? 0.075 : 0.02;
      const a = [x(s0), 0.05, lead(s0)],
        b = [x(s1), 0.05, lead(s1)];
      const c = [x(s1), 0.03, lead(s1) + chord(s1) + notch * 0.2];
      const d = [x(s0 + 0.015), 0.03, lead(s0) + chord(s0) + notch];
      const sa = side * Math.max(0.001, s0),
        sb = side * s1;
      tri(a, d, c, [up, up, up], [sa, sa, sb]);
      tri(a, c, b, [up, up, up], [sa, sb, sb]);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aSpan', new THREE.Float32BufferAttribute(span, 1));
  return g;
}

/** The user's birds: one per species seen, flying together under the clouds. */
export class Flock {
  /** Moves down out of sight when the viewer climbs above the birds. */
  readonly group = new THREE.Group();
  readonly uniforms = {
    uTime: { value: 0 },
    uLight: { value: new THREE.Vector3(0, 1, 0) },
    uSun: { value: new THREE.Color() },
  };
  count = 0;
  private scatter = 0;
  private readonly pos = new Float32Array(MAX_BIRDS * 3);
  private readonly vel = new Float32Array(MAX_BIRDS * 3);
  /** Where each bird points and which way is up for it; both follow the flight smoothly. */
  private readonly nose = new Float32Array(MAX_BIRDS * 3);
  private readonly up = new Float32Array(MAX_BIRDS * 3);
  private readonly moving: THREE.InstancedBufferAttribute[];
  private readonly geometry = birdGeometry();
  private readonly goal = new THREE.Vector3();
  private clock = 0;

  /** The eye sits at z = 30 and looks down -z. */
  constructor(private readonly eye: THREE.PerspectiveCamera) {
    eye.position.set(0, 0, 30);
    eye.updateMatrixWorld();
    const seed = new Float32Array(MAX_BIRDS * 4);
    for (let i = 0; i < MAX_BIRDS; i++)
      seed.set(
        [Math.random() * 6.28, 9 + Math.random() * 4, 0.85 + Math.random() * 0.4, Math.random()],
        i * 4,
      );
    const attribute = (name: string, data: Float32Array) => {
      const a = new THREE.InstancedBufferAttribute(data, 3).setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
      return a;
    };
    this.moving = [
      attribute('aPos', this.pos),
      attribute('aVel', this.nose),
      attribute('aUp', this.up),
    ];
    this.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    this.geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  /** Sets the flock size; new birds arrive from beyond the left edge. */
  setCount(n: number): void {
    const next = Math.min(MAX_BIRDS, n);
    for (let i = this.count; i < next; i++)
      this.place(
        i,
        -40 - Math.random() * 30,
        4 + (Math.random() - 0.5) * 16,
        -24 + Math.random() * 20,
        8,
        0.4,
        0,
      );
    this.count = next;
    this.geometry.instanceCount = next;
  }

  /** A newly ticked bird takes off from a point on the screen (-1..1 on both axes). */
  release(x: number, y: number): void {
    if (this.count >= MAX_BIRDS) return;
    const half = Math.tan((this.eye.fov * Math.PI) / 360) * 16;
    this.place(
      this.count++,
      x * half * this.eye.aspect,
      y * half - this.group.position.y,
      14,
      (Math.random() - 0.5) * 3,
      7,
      -4,
    );
    this.geometry.instanceCount = this.count;
  }

  /** The last bird leaves, when a tick is undone. */
  drop(): void {
    this.count = Math.max(0, this.count - 1);
    this.geometry.instanceCount = this.count;
  }

  /** Everyone banks away, then regroups. */
  depart(): void {
    this.scatter = 1;
  }

  /** Where a bird is on the screen, -1..1, if it can be seen. */
  locate(i: number): THREE.Vector3 | null {
    if (i >= this.count) return null;
    const p = new THREE.Vector3()
      .fromArray(this.pos, i * 3)
      .add(this.group.position)
      .project(this.eye);
    return Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.9 && p.z < 1 ? p : null;
  }

  private place(
    i: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
  ): void {
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.nose.set([vx, vy, vz], i * 3);
    this.up.set([0, 1, 0], i * 3);
  }

  /** height: the viewer's, in meters. The birds stay at about 700 m, below the clouds. */
  update(dt: number, height: number): void {
    this.clock += dt;
    this.uniforms.uTime.value += dt;
    this.group.position.y = -Math.min(200, Math.max(0, height - 850) * 0.085);
    this.group.visible = this.group.position.y > -190;
    this.scatter = Math.max(0, this.scatter - dt * 0.42);
    const t = this.clock;
    const { pos, vel, nose, up, count, goal } = this;
    const halfW = Math.tan((this.eye.fov * Math.PI) / 360) * 44 * this.eye.aspect;
    // The flock wheels through the frame, now near, now far.
    goal.set(
      Math.sin(t * 0.13) * halfW * 0.85 - halfW * 0.12,
      7 + Math.sin(t * 0.21 + 1) * 4,
      -20 + Math.cos(t * 0.13 + 0.5) * 16,
    );
    if (this.scatter > 0.35) goal.set(halfW * 2.2, 16, -14);
    const ease = 1 - Math.exp(-dt * 4.5);
    for (let i = 0; i < count; i++) {
      const a = i * 3;
      const px = pos[a]!,
        py = pos[a + 1]!,
        pz = pos[a + 2]!;
      const v0 = vel[a]!,
        v1 = vel[a + 1]!,
        v2 = vel[a + 2]!;
      let ax = 0,
        ay = 0,
        az = 0,
        sum = 0,
        mx = 0,
        my = 0,
        mz = 0,
        vx = 0,
        vy = 0,
        vz = 0;
      // Every neighbor counts, a little less the farther it is, so nobody joins or leaves with a jolt.
      for (let j = 0; j < count; j++) {
        if (j === i) continue;
        const b = j * 3;
        const dx = pos[b]! - px,
          dy = pos[b + 1]! - py,
          dz = pos[b + 2]! - pz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > 144) continue;
        const near = 1 - d2 / 144,
          w = near * near;
        sum += w;
        mx += dx * w;
        my += dy * w;
        mz += dz * w;
        vx += vel[b]! * w;
        vy += vel[b + 1]! * w;
        vz += vel[b + 2]! * w;
        if (d2 < 12.25) {
          const d = Math.sqrt(d2) + 0.05,
            push = ((3.5 - d) * 7) / d;
          ax -= dx * push;
          ay -= dy * push;
          az -= dz * push;
        }
      }
      if (sum > 0.001) {
        ax += (mx / sum) * 0.55 + (vx / sum - v0) * 1.1;
        ay += (my / sum) * 0.55 + (vy / sum - v1) * 1.1;
        az += (mz / sum) * 0.55 + (vz / sum - v2) * 1.1;
      }
      const lag = 1 + (i % 7);
      const gx = goal.x + Math.sin(i * 1.7) * lag - px,
        gy = goal.y + Math.cos(i * 2.3) * lag * 0.7 - py,
        gz = goal.z + Math.sin(i * 0.9) * lag - pz;
      const gl = Math.hypot(gx, gy, gz) + 4,
        pull = 6 + this.scatter * 14;
      ax += (gx / gl) * pull;
      ay += (gy / gl) * pull;
      az += (gz / gl) * pull - Math.max(0, pz - 4) * 1.5;
      // No bird can turn harder than this.
      const force = Math.hypot(ax, ay, az),
        limit = 11 + this.scatter * 16;
      if (force > limit) {
        ax *= limit / force;
        ay *= limit / force;
        az *= limit / force;
      }
      const nx = v0 + ax * dt,
        ny = (v1 + ay * dt) * (1 - dt * 0.5),
        nz = v2 + az * dt;
      const speed = Math.hypot(nx, ny, nz) + 0.001;
      const want =
        speed + (Math.min(9 + this.scatter * 14, Math.max(6, speed)) - speed) * Math.min(1, dt * 5);
      const s = want / speed;
      vel[a] = nx * s;
      vel[a + 1] = ny * s;
      vel[a + 2] = nz * s;
      pos[a] = px + vel[a]! * dt;
      pos[a + 1] = py + vel[a + 1]! * dt;
      pos[a + 2] = pz + vel[a + 2]! * dt;
      for (let k = 0; k < 3; k++) nose[a + k]! += (vel[a + k]! - nose[a + k]!) * ease;
      // Lean into the turn.
      up[a]! += (ax * 0.075 - up[a]!) * ease * 0.6;
      up[a + 1]! += (1 - up[a + 1]!) * ease;
      up[a + 2]! += (az * 0.075 - up[a + 2]!) * ease * 0.6;
    }
    for (const m of this.moving) m.needsUpdate = true;
  }
}
