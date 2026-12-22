import { Effect, EffectAttribute } from 'postprocessing';
import * as THREE from 'three';

/** Draws one shader over a whole target. */
export class Screen {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh;
  constructor(readonly material: THREE.ShaderMaterial) {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }
  draw(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget): void {
    const before = renderer.getRenderTarget(),
      clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
    renderer.autoClear = clear;
  }
  dispose(): void {
    this.quad.geometry.dispose();
    this.material.dispose();
  }
}

export const SCREEN_VERTEX = `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/**
 * The clouds are drawn at half resolution, so along a tree or a tower they run out a few pixels too
 * early and the bright sky behind them shines through as an outline. Here each pixel near such an
 * edge takes its cloud from a little further away, on its own side of the edge.
 */
export class Mend extends Effect {
  readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  /** The clouds as they come. */
  source: () => THREE.Texture | null = () => null;
  private readonly screen = new Screen(
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uMap: { value: null },
        uDepth: { value: null },
        uPx: { value: new THREE.Vector2() },
      },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: /* glsl */ `precision highp float; precision highp sampler2D;
        in vec2 vUv; uniform sampler2D uMap, uDepth; uniform vec2 uPx; out vec4 c;
        float sky(vec2 p) { return step(1.0, texture(uDepth, p).r); }
        void main() {
          c = texture(uMap, vUv);
          float here = sky(vUv), same = 0.0;
          vec2 dir[8];
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 0.7853982;
            dir[i] = vec2(cos(a), sin(a)) * uPx;
            same += 1.0 - abs(sky(vUv + dir[i] * 5.0) - here);
          }
          if (same > 7.5) return;
          vec4 sum = vec4(0.0); float n = 0.0;
          for (int i = 0; i < 8; i++) for (int k = 0; k < 2; k++) {
            float r = k == 0 ? 6.0 : 12.0;
            // The spot itself and what lies around it must be on this side.
            float ok = (1.0 - abs(sky(vUv + dir[i] * r) - here)) * (1.0 - abs(sky(vUv + dir[i] * (r + 5.0)) - here))
              * (1.0 - abs(sky(vUv + dir[i] * (r - 3.0)) - here));
            float w = ok / r;
            sum += texture(uMap, vUv + dir[i] * r) * w; n += w;
          }
          if (n > 0.0) c = sum / n;
        }`,
    }),
  );

  constructor() {
    super(
      'Mend',
      `void mainImage(const in vec4 i, const in vec2 uv, const in float depth, out vec4 o) { o = i; }`,
      {
        attributes: EffectAttribute.DEPTH,
      },
    );
  }

  get depth(): THREE.Texture | null {
    return this.screen.material.uniforms.uDepth!.value as THREE.Texture | null;
  }

  override setDepthTexture(depth: THREE.Texture): void {
    this.screen.material.uniforms.uDepth!.value = depth;
  }

  override setSize(w: number, h: number): void {
    this.target.setSize(w, h);
    (this.screen.material.uniforms.uPx!.value as THREE.Vector2).set(1 / w, 1 / h);
  }

  override update(renderer: THREE.WebGLRenderer): void {
    const source = this.source();
    if (!source) return;
    this.screen.material.uniforms.uMap!.value = source;
    this.screen.draw(renderer, this.target);
  }

  override dispose(): void {
    this.target.dispose();
    this.screen.dispose();
    super.dispose();
  }
}
