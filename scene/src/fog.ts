import { Effect, EffectAttribute } from 'postprocessing';
import * as THREE from 'three';

import { Screen, SCREEN_VERTEX } from './mend';

/**
 * Haze and fog. They take their color from the sky just above the horizon, so far land melts into
 * the light it stands in. That color is first gathered into a narrow strip, from sky only and
 * smoothed sideways and over time: towers and treetops in the way leave no stripes in it.
 */
export class Fog extends Effect {
  readonly strip = new THREE.WebGLRenderTarget(32, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  private first = true;
  private readonly screen = new Screen(
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      uniforms: {
        uMap: { value: null },
        uDepth: { value: null },
        uLine: { value: 0 },
        uRate: { value: 1 },
      },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: /* glsl */ `precision highp float; precision highp sampler2D;
        in vec2 vUv; uniform sampler2D uMap, uDepth; uniform float uLine, uRate; out vec4 c;
        void main() {
          vec3 sum = vec3(0.0), wide = vec3(0.0); float n = 0.0, m = 0.0;
          for (int y = 0; y < 10; y++) for (int x = 0; x < 25; x++) {
            float side = (float(x) - 12.0) / 12.0, up = float(y) / 9.0;
            // Close by, and as a second choice from the whole width and higher up.
            vec2 a = clamp(vec2(vUv.x + side * 0.11, uLine + 0.012 + up * up * 0.16), 0.002, 0.998);
            vec2 b = clamp(vec2(0.5 + side * 0.5, uLine + 0.08 + up * 0.3), 0.002, 0.998);
            float w = exp(-side * side * 2.5 - up * 1.6) * step(1.0, texture(uDepth, a).r);
            sum += min(texture(uMap, a).rgb, vec3(1.4)) * w; n += w;
            float v = step(1.0, texture(uDepth, b).r);
            wide += min(texture(uMap, b).rgb, vec3(1.4)) * v; m += v;
          }
          // Few open spots count for little, so the color never jumps from one column to the next.
          sum += wide / max(m, 1.0) * 6.0; n += 6.0 * step(0.5, m);
          c = vec4(sum / max(n, 0.001), n > 0.0 ? uRate : 0.0);
        }`,
    }),
  );

  constructor() {
    super(
      'Fog',
      `uniform sampler2D birdMap, strip; uniform float skyline, density, mist, deck, gray, drift, night, dusk, ceiling;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float lumps(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        outputColor = inputColor;
        float amount;
        vec3 haze = texture2D(strip, vec2(uv.x, 0.5)).rgb;
        float lift = 1.0;
        if (deck > 0.004) {
          // A closed sky is lit all over, wherever the sun stands, and the eye gets used to it.
          vec3 all = vec3(0.0);
          for (int i = 0; i < 6; i++) all += texture2D(strip, vec2((float(i) + 0.5) / 6.0, 0.5)).rgb / 6.0;
          haze = mix(haze, all, deck * 0.9);
          float now = dot(haze, vec3(0.2126, 0.7152, 0.0722));
          lift = mix(1.0, clamp(ceiling / max(now, 1e-3), 0.5, 5.0), deck * (1.0 - night));
          haze *= lift;
        }
        // Fog and a closed sky scatter light until it has little color left.
        haze = mix(haze, vec3(0.94, 0.985, 1.05) * dot(haze, vec3(0.2126, 0.7152, 0.0722)), max(mist * 0.6, deck * 0.88)) * gray;
        float up = max(uv.y - skyline, 0.0);
        if (depth >= 1.0 && deck > 0.004) {
          // A gray ceiling, seen flat from below: lumps shrink toward the horizon and melt there.
          vec2 p = vec2((uv.x - 0.5) * aspect, 1.0) / (up + 0.10) * 0.55 + vec2(drift, 0.0);
          float n = lumps(p) * 0.5 + lumps(p * 2.3 + 7.0) * 0.28 + lumps(p * 5.1 + 3.0) * 0.14 + lumps(p * 11.0) * 0.08;
          n = mix(0.5, n, smoothstep(0.0, 0.22, up));
          vec3 lid = haze * mix(1.04, 0.60, smoothstep(0.0, 0.62, up)) * (0.62 + 0.76 * smoothstep(0.2, 0.8, n));
          // No sunlit cloud shines through it.
          outputColor.rgb = mix(min(outputColor.rgb, haze * mix(20.0, 1.3, sqrt(deck))), lid, deck * 0.93 * (1.0 - texture2D(birdMap, uv).a));
        }
        if (depth >= 1.0) {
          // Thick fog also swallows the sky, the low part first.
          amount = mist * exp(-up * mix(9.0, 0.7, mist));
        } else {
          if (deck > 0.004) {
            // Under a closed sky no low sun sets the air alight: the glow it would lay over the land
            // goes, more of it the more air lies in between, and nothing outshines the sky.
            float far = 1.0 - exp(getViewZ(depth) / 900.0);
            outputColor.rgb *= mix(1.0, max(lift, 1.0), 0.8);
            float l = dot(outputColor.rgb, vec3(0.2126, 0.7152, 0.0722)), h = dot(haze, vec3(0.2126, 0.7152, 0.0722));
            float held = l / (1.0 + l / max(h * 0.75, 1e-4));
            vec3 dull = mix(outputColor.rgb * held / max(l, 1e-4), vec3(0.94, 0.985, 1.05) * held, 0.25 + 0.7 * far);
            outputColor.rgb = mix(outputColor.rgb, dull, deck * (1.0 - dusk) * (1.0 - texture2D(birdMap, uv).a));
          }
          if (density < 0.003) return;
          amount = min(1.0 - exp(-pow(-getViewZ(depth) * density / 5200.0, 1.45)), 0.985);
        }
        amount *= 1.0 - texture2D(birdMap, uv).a;
        if (amount < 0.004) return;
        outputColor.rgb = mix(outputColor.rgb, haze, amount);
      }`,
      {
        attributes: EffectAttribute.DEPTH,
        uniforms: new Map<string, THREE.Uniform>([
          ['birdMap', new THREE.Uniform(null)],
          ['strip', new THREE.Uniform(null)],
          ['skyline', new THREE.Uniform(0)],
          ['density', new THREE.Uniform(1)],
          ['mist', new THREE.Uniform(0)],
          ['deck', new THREE.Uniform(0)],
          ['gray', new THREE.Uniform(1)],
          ['night', new THREE.Uniform(0)],
          ['dusk', new THREE.Uniform(0)],
          ['ceiling', new THREE.Uniform(0.4)],
          ['drift', new THREE.Uniform(0)],
        ]),
      },
    );
    this.put('strip', this.strip.texture);
  }

  put(name: string, value: unknown): void {
    const u = this.uniforms.get(name);
    if (u) u.value = value;
    if (name === 'skyline') this.screen.material.uniforms.uLine!.value = value;
  }

  override setDepthTexture(depth: THREE.Texture): void {
    this.screen.material.uniforms.uDepth!.value = depth;
  }

  override update(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, dt = 0): void {
    const u = this.screen.material.uniforms;
    u.uMap!.value = input.texture;
    u.uRate!.value = this.first ? 1 : 1 - Math.exp(-dt * 5);
    this.first = false;
    this.screen.draw(renderer, this.strip);
  }

  override dispose(): void {
    this.strip.dispose();
    this.screen.dispose();
    super.dispose();
  }
}

/** Rain and snow at a point of the view, 0 to 0.85. Needs rain, snow, slant, clock and texelSize. */
export const FALLING = /* glsl */ `
      float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float streaks(vec2 p, float size, float tall, float speed, float seed, float wide) {
        p.x += p.y * slant;
        float column = floor(p.x * size), k = h(vec2(column, seed));
        float y = p.y * tall + clock * speed * (0.85 + 0.3 * k) + k * 40.0;
        float each = h(vec2(column + seed * 7.0, floor(y)));
        float x = abs(fract(p.x * size) - 0.5 - (each - 0.5) * 0.6), t = fract(y);
        // Never thinner than a pixel, or it breaks up into dots.
        float w = max(wide, size * texelSize.y * 1.3);
        return wide / w * smoothstep(w, 0.0, x) * smoothstep(0.0, 0.25, t) * smoothstep(1.0, 0.45, t) * step(1.0 - 0.75 * rain, each);
      }
      float flakes(vec2 p, float size, float speed, float seed) {
        p.x += p.y * slant * 2.0 + sin(clock * 0.7 + p.y * 3.0 + seed) * 0.03;
        p = p * size + vec2(seed * 3.7, clock * speed);
        vec2 cell = floor(p); float a = h(cell + seed), b = h(cell + seed + 9.0);
        vec2 at = vec2(0.5) + 0.32 * vec2(sin(clock * (0.6 + a) + a * 6.3), cos(clock * 0.5 + b * 6.3));
        return smoothstep(0.17, 0.0, length(fract(p) - at)) * step(1.0 - 0.7 * snow, a);
      }
      float falling(vec2 p) {
        float a = 0.0;
        if (rain > 0.01) {
          // Drops close by are wide and out of focus, those further off fine and many.
          a += streaks(p, 17.0, 1.1, 4.2, 1.0, 0.11) * 0.07 + streaks(p, 41.0, 1.9, 5.6, 2.0, 0.09) * 0.13;
          a += streaks(p, 83.0, 3.1, 7.0, 3.0, 0.10) * 0.17 + streaks(p, 149.0, 4.7, 8.4, 4.0, 0.14) * 0.17;
          a *= 0.65 + 0.35 * rain;
        }
        if (snow > 0.01) {
          a += flakes(p, 6.0, 0.55, 1.0) * 0.22 + flakes(p, 13.0, 0.75, 2.0) * 0.42;
          a += flakes(p, 24.0, 1.0, 3.0) * 0.6 + flakes(p, 42.0, 1.4, 4.0) * 0.5 + flakes(p, 70.0, 1.9, 5.0) * 0.4;
        }
        return min(a, 0.85);
      }`;

/** How far a bolt of lightning strays sideways at a height. */
export const JAG = /* glsl */ `
      float jag(float y, float s) {
        float x = 0.0, a = 0.035, f = 5.0;
        for (int i = 0; i < 5; i++) {
          float q = y * f + s * 17.0 + float(i) * 5.0, k = floor(q);
          x += (mix(fract(sin(k * 78.233 + s) * 43758.5453), fract(sin((k + 1.0) * 78.233 + s) * 43758.5453), fract(q)) - 0.5) * a * 2.0;
          a *= 0.52; f *= 2.3;
        }
        return x;
      }`;

/** Rain and snow in front of the land, lit by the same strip of sky as the fog. */
export class Falling extends Effect {
  constructor(strip: THREE.Texture) {
    super(
      'Falling',
      `uniform sampler2D strip; uniform float rain, snow, slant, clock;
      ${FALLING}
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        outputColor = inputColor;
        if (rain + snow < 0.01) return;
        vec2 p = vec2(uv.x * aspect, uv.y);
        vec3 light = texture2D(strip, vec2(uv.x, 0.5)).rgb;
        light = mix(light, vec3(dot(light, vec3(0.2126, 0.7152, 0.0722))), 0.5) * 1.25 + 0.02;
        if (snow > 0.01) light *= 1.25;
        outputColor.rgb = mix(inputColor.rgb, light, falling(p));
      }`,
      {
        uniforms: new Map<string, THREE.Uniform>([
          ['strip', new THREE.Uniform(strip)],
          ['rain', new THREE.Uniform(0)],
          ['snow', new THREE.Uniform(0)],
          ['slant', new THREE.Uniform(0.1)],
          ['clock', new THREE.Uniform(0)],
        ]),
      },
    );
  }

  put(name: string, value: number): void {
    const u = this.uniforms.get(name);
    if (u) u.value = value;
  }
}
