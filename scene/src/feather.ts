import * as THREE from 'three';

/** One feather at a time, shed by a passing bird, drifting down in front of the windows. */
export class Feather {
  /** Set while a feather is in the air. */
  falling = false;
  x = 0;
  y = 0;
  private readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(0, 1, 0, 1, -2000, 2000);
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private age = 0;
  private start = { x: 0, y: 0 };
  private seed = 0;
  private fade = 1;
  private caught = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
    });
    this.renderer.setClearColor(0, 0);
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      side: THREE.DoubleSide,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      uniforms: {
        uLight: { value: new THREE.Vector3(0, -1, 0.4) },
        uSun: { value: new THREE.Color() },
        uAir: { value: new THREE.Color() },
        uKind: { value: 0 },
        uAlpha: { value: 1 },
      },
      vertexShader: `out vec2 vP; out vec3 vN;
        void main() {
          vP = vec2(position.x, position.y / 0.17);
          vec3 p = position;
          // The shaft curves, and each vane droops away from it.
          float bend = p.x * p.x * 0.42;
          p.z = bend - abs(p.y) * 0.55 - p.y * p.x * 0.5;
          vec3 n = normalize(vec3(-0.84 * p.x + p.y * 0.5, sign(p.y) * 0.55 + p.x * 0.5, 1.0));
          vN = mat3(modelMatrix) * n;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `precision highp float; in vec2 vP; in vec3 vN; out vec4 c;
        uniform vec3 uLight, uSun, uAir; uniform float uKind, uAlpha;
        float h(float n) { return fract(sin(n * 91.345) * 47453.5453); }
        void main() {
          float x = vP.x + 0.5, y = vP.y; // x: 0 at the quill, 1 at the tip
          float side = sign(y);
          // Barbs leave the shaft at an angle and end one by one.
          float barb = x - abs(y) * 0.13;
          float k = floor(barb * 92.0);
          float width = 0.94 * pow(clamp((barb - 0.10) / 0.24, 0.0, 1.0), 0.55) * pow(clamp((1.02 - barb) / 0.42, 0.0, 1.0), 0.52);
          width *= side > 0.0 ? 1.0 : 0.66;
          width -= h(k + side * 7.0) * 0.07;
          // A few splits, where barbs have come unhooked, and down at the base.
          float split = step(0.93, h(floor(barb * 23.0) + side * 3.0)) * smoothstep(0.35, 0.8, abs(y)) * 0.35;
          float down = smoothstep(0.32, 0.14, x);
          float aa = fwidth(y) * 1.2;
          float vane = smoothstep(width - split * 0.6 + aa, width - split * 0.6 - aa, abs(y));
          vane *= mix(1.0, step(0.45, h(k * 1.7 + side)) * 0.6, down);
          float shaft = smoothstep(0.045 * (1.15 - x) + aa, 0.045 * (1.15 - x) - aa * 0.5, abs(y)) * step(x, 0.985);
          float a = max(vane * 0.94, shaft);
          if (a < 0.01) discard;
          vec3 base = uKind < 0.5 ? mix(vec3(0.80), vec3(0.30, 0.32, 0.35), smoothstep(0.45, 0.95, x + side * 0.08))
                                  : mix(vec3(0.62, 0.52, 0.40), vec3(0.20, 0.13, 0.08), smoothstep(-0.25, 0.25, sin(x * 34.0 + abs(y) * 3.0)) * 0.8 + 0.1);
          base *= 0.86 + 0.14 * sin(barb * 92.0 * 6.283);
          base = mix(base, vec3(0.86, 0.80, 0.70), shaft);
          vec3 n = normalize(vN);
          float f = dot(n, normalize(uLight));
          vec3 lit = base * (uAir + uSun * (0.95 * max(f, 0.0) + 0.60 * max(-f, 0.0) * (1.0 - shaft)));
          lit += uSun * pow(max(abs(f), 0.0), 24.0) * 0.18;
          lit = lit / (1.0 + lit * 0.35);
          c = vec4(pow(lit, vec3(0.4545)), 1.0) * a * uAlpha;
        }`,
    });
    const geometry = new THREE.PlaneGeometry(1, 0.34, 48, 16);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.scene.add(this.mesh);
  }

  setSize(w: number, h: number, sharpest: number): void {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, sharpest));
    this.renderer.setSize(w, h, false);
    this.camera.right = w;
    this.camera.bottom = h;
    this.camera.updateProjectionMatrix();
  }

  drop(x: number, y: number): void {
    this.start = { x, y };
    this.x = x;
    this.y = y;
    this.age = 0;
    this.fade = 1;
    this.caught = false;
    this.seed = Math.random() * 10;
    this.falling = true;
    this.mesh.material.uniforms.uKind!.value = Math.random() < 0.5 ? 0 : 1;
  }

  catch(): void {
    this.caught = true;
  }

  update(dt: number, sun: THREE.Color, air: THREE.Color): void {
    if (!this.falling) return;
    this.age += dt;
    const t = this.age,
      s = this.seed;
    if (this.caught) this.fade -= dt * 3;
    // It rocks from side to side, sinking fastest as it crosses the middle.
    const swing = Math.sin(t * 1.25 + s);
    this.x = this.start.x + (swing - Math.sin(s)) * 78 + t * 7;
    this.y = this.start.y + t * 46 - Math.cos(t * 2.5 + 2 * s) * 13;
    const grow = Math.min(1, 0.12 + t * 0.42);
    const m = this.mesh;
    m.position.set(this.x, this.y, 0);
    m.rotation.set(
      0.9 + Math.sin(t * 0.7 + s) * 0.55,
      Math.cos(t * 1.25 + s) * 0.5,
      swing * 0.62 + s,
      'ZXY',
    );
    m.scale.setScalar(118 * grow * (this.caught ? 2 - this.fade : 1));
    const u = m.material.uniforms;
    u.uSun!.value.copy(sun);
    u.uAir!.value.copy(air);
    u.uAlpha!.value = Math.max(0, this.fade) * Math.min(1, t * 1.5);
    if (this.y > this.camera.bottom + 90 || this.fade <= 0) this.falling = false;
    m.visible = this.falling;
  }

  /** Prepares the shaders without holding up the page. */
  async warm(): Promise<void> {
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  /** Everything in front of the windows is drawn together. */
  draw(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.renderer.dispose();
  }
}
