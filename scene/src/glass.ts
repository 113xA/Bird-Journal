import { Pass } from 'postprocessing';
import * as THREE from 'three';

export const MAX_PANES = 4;

/** Panes of liquid glass: thick rounded edges bend the scene, the middle is soft and evenly lit for text. */
export class GlassPass extends Pass {
  readonly panes = Array.from({ length: MAX_PANES }, () => new THREE.Vector4());
  readonly shapes = Array.from({ length: MAX_PANES }, () => new THREE.Vector4()); // radius, presence
  readonly uniforms = {
    uScene: { value: null as THREE.Texture | null },
    uSoft: { value: null as THREE.Texture | null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uScale: { value: 1 },
    uPane: { value: this.panes },
    uShape: { value: this.shapes },
    uDark: { value: 0 },
    uLight: { value: new THREE.Vector3(0, 1, 0) }, // on screen, y down; z is strength
    uTint: { value: new THREE.Color(1, 1, 1) },
    uPointer: { value: new THREE.Vector2(-9999, -9999) },
    uRipple: { value: new THREE.Vector4(0, 0, 99, 0) },
    uTime: { value: 0 },
    uRain: { value: 0 },
  };
  /** Keep the scene that comes in instead of drawing it: a Plate shows it. */
  keep = false;
  kept: THREE.Texture | null = null;
  depth: THREE.Texture | null = null;
  readonly soft = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    depthBuffer: false,
  });
  private readonly shrink = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { uScene: { value: null as THREE.Texture | null } },
    vertexShader: `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `precision highp float; in vec2 vUv; uniform sampler2D uScene; out vec4 c;
      void main() { vec2 t = 1.0 / vec2(textureSize(uScene, 0)); vec3 s = vec3(0.0);
        for (int y = -1; y <= 1; y += 2) for (int x = -1; x <= 1; x += 2) s += min(texture(uScene, vUv + t * vec2(x, y)).rgb, vec3(1.5));
        c = vec4(s * 0.25, 1.0); }`,
    depthTest: false,
    depthWrite: false,
  });
  private readonly draw = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: this.uniforms,
    vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    depthTest: false,
    depthWrite: false,
    fragmentShader: /* glsl */ `precision highp float;
      uniform sampler2D uScene, uSoft; uniform vec2 uRes, uPointer; uniform float uScale, uDark, uTime, uRain;
      uniform vec4 uPane[${MAX_PANES}], uShape[${MAX_PANES}], uRipple; uniform vec3 uLight, uTint;
      out vec4 outColor;
      float box(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        // A squircle corner: curvature eases in, as on a poured edge.
        vec2 k = max(q, 0.0);
        return min(max(q.x, q.y), 0.0) + pow(pow(k.x, 2.6) + pow(k.y, 2.6), 1.0 / 2.6) - r;
      }
      vec3 soft(vec2 uv, float lod) {
        vec2 t = exp2(lod) / vec2(textureSize(uSoft, 0));
        vec3 s = textureLod(uSoft, uv, lod).rgb * 4.0;
        for (int i = 0; i < 4; i++) {
          vec2 a = i < 2 ? vec2(float(i) * 2.0 - 1.0, 0.0) : vec2(0.0, float(i) * 2.0 - 5.0);
          s += textureLod(uSoft, uv + a * t, lod).rgb * 2.0 + textureLod(uSoft, uv + (a + a.yx * vec2(1.0, -1.0)) * t, lod).rgb;
        }
        return s / 16.0;
      }
      float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
        vec3 col = texture(uScene, gl_FragCoord.xy / uRes).rgb;
        float u = uScale;
        for (int i = 0; i < ${MAX_PANES}; i++) {
          float here = uShape[i].y;
          if (here <= 0.0) continue;
          vec2 p = px - uPane[i].xy, b = uPane[i].zw;
          float r = min(uShape[i].x, min(b.x, b.y));
          float d = box(p, b, r);
          if (d > 90.0 * u) continue;
          // The pane shades what lies behind it, away from the light.
          float under = box(p - vec2(-uLight.x * 10.0, 16.0) * u, b, r);
          col *= 1.0 - 0.26 * here * exp(-max(under, 0.0) / (22.0 * u)) * smoothstep(-0.5, 0.5, d);
          // Rain bounces off the top edge.
          float above = -(p.y + b.y);
          if (uRain > 0.02 && above > -1.0 * u && above < 14.0 * u && abs(p.x) < b.x - r * 0.75) {
            float spark = 0.0;
            for (int k = 0; k < 2; k++) {
              float cell = (px.x / u + float(k) * 6.0) / 12.0, id = floor(cell);
              float clock = uTime * (1.7 + noise(vec2(id, float(k) * 31.0))) + id * 0.37;
              float t = fract(clock), a = noise(vec2(id * 3.0 + float(k), floor(clock)));
              if (a > uRain * 0.75) continue;
              for (int s = -1; s < 2; s++) {
                vec2 at = vec2(float(s) * (3.0 + 6.0 * a) * t, (22.0 + 26.0 * fract(a * 7.0) - 6.0 * abs(float(s))) * t * (1.0 - t));
                spark += smoothstep(1.5, 0.4, length(vec2((cell - id - 0.5) * 12.0, above / u) - at)) * (1.0 - t);
              }
            }
            col += (soft(gl_FragCoord.xy / uRes, 4.0) * 0.8 + 0.12) * min(spark, 1.0) * 0.8 * here;
          }
          if (d > 1.0) continue;
          vec2 e = vec2(1.0, 0.0);
          vec2 n = normalize(vec2(box(p + e.xy, b, r) - box(p - e.xy, b, r), box(p + e.yx, b, r) - box(p - e.yx, b, r)) + 1e-5);
          float t = clamp(-d / min(12.0 * u, min(b.x, b.y) * 0.9), 0.0, 1.0);
          // Only the rim bends the view, a little.
          vec2 bend = -n * (1.0 - t) * (1.0 - t) * 16.0 * u;
          // A ripple runs through the glass from where a bird was ticked.
          vec2 away = px - uRipple.xy; float dist = length(away) + 0.001;
          float ring = uRipple.w * exp(-pow((dist - uRipple.z * 900.0 * u) / (46.0 * u), 2.0)) * exp(-uRipple.z * 1.7);
          bend += away / dist * ring * 46.0 * u;
          vec2 at = (px + bend) / uRes; at.y = 1.0 - at.y;
          vec3 g = soft(at, 3.4);
          // Clear tinted glass: just enough milk by day, or smoke by night, to read on.
          float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
          g = mix(vec3(l), g, 1.15);
          vec3 pale = mix(g, vec3(0.95, 0.975, 1.0), 0.23 + 0.22 * smoothstep(0.48, 0.18, dot(g, vec3(0.30, 0.59, 0.11))));
          // Smoke thickens over anything bright (the Earth by day), so the text keeps its contrast.
          vec3 deep = g * 0.36 / (1.0 + max(l, 0.0) * 3.3) + vec3(0.003, 0.006, 0.012);
          g = mix(pale, deep, uDark);
          // Light runs along the rim: strongest toward the light, and again where it leaves on the far side.
          float toward = dot(n, uLight.xy);
          float line = smoothstep(1.9 * u, 0.3 * u, -d);
          float glow = smoothstep(9.0 * u, 0.0, -d);
          float hit = pow(max(toward, 0.0), 2.0) + 0.55 * pow(max(-toward, 0.0), 3.0);
          float near = exp(-length(px - uPointer) / (190.0 * u));
          vec3 shine = mix(uTint, vec3(1.0), 0.45) * uLight.z;
          g += shine * line * (0.16 + 0.95 * hit + 0.85 * near) + shine * glow * glow * (0.20 * hit + 0.22 * near);
          g += shine * near * near * 0.045;
          g += shine * ring * 0.34;
          col = mix(col, g, here * smoothstep(0.7, -0.7, d));
        }
        col = clamp(col, 0.0, 1.0);
        col = mix(12.92 * col, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
        outColor = vec4(col + (noise(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
      }`,
  });

  constructor() {
    super('GlassPass');
    this.needsSwap = false;
    this.fullscreenMaterial = this.draw;
  }

  override setSize(w: number, h: number): void {
    this.uniforms.uRes.value.set(w, h);
    this.soft.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }

  override render(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget | null): void {
    if (!input) return;
    this.kept = input.texture;
    if (this.keep) return;
    this.soften(renderer, input.texture);
    this.pour(renderer, input.texture);
  }

  override setDepthTexture(depth: THREE.Texture): void {
    this.depth = depth;
  }

  /** Makes the blurred copies the glass looks through. */
  soften(renderer: THREE.WebGLRenderer, scene: THREE.Texture): void {
    this.shrink.uniforms.uScene!.value = scene;
    this.fullscreenMaterial = this.shrink;
    renderer.setRenderTarget(this.soft);
    renderer.render(this.scene, this.camera);
  }

  /** Draws the scene with its windows on the page. */
  pour(renderer: THREE.WebGLRenderer, scene: THREE.Texture): void {
    this.uniforms.uScene.value = scene;
    this.uniforms.uSoft.value = this.soft.texture;
    this.fullscreenMaterial = this.draw;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  override dispose(): void {
    this.soft.dispose();
    this.shrink.dispose();
    super.dispose();
  }
}
