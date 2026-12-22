import * as THREE from 'three';

import { FALLING, JAG } from './fog';
import type { GlassPass } from './glass';
import { Screen, SCREEN_VERTEX } from './mend';
import type { Sky } from './sky';

/** Seconds a new picture of the sky takes to come through the old one. */
const FADE = 1.4;
/** Seconds in which a copy of the clouds slides along before it starts over. */
const SLIDE = 18;

/**
 * The sky as a picture, for devices that cannot draw the real one many times a second. The whole
 * scene is drawn now and then, and what moves is laid over that picture for almost nothing: clouds
 * that drift, birds, rain, lightning, and the glass.
 */
export class Plate {
  /** The picture; its alpha is 0 on the land, and in the sky from 0.5 to 1 where clouds are thick. */
  private readonly picture = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  private readonly alive = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  private readonly lay = new Screen(
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ConstantAlphaFactor,
      blendDst: THREE.OneMinusConstantAlphaFactor,
      uniforms: { uScene: { value: null }, uDepth: { value: null }, uClouds: { value: null } },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: `precision highp float; precision highp sampler2D; in vec2 vUv; uniform sampler2D uScene, uDepth, uClouds; out vec4 c;
        void main() {
          vec3 col = texture(uScene, vUv).rgb;
          float cloud = clamp(texture(uClouds, vUv).a, 0.0, 1.0), sky = step(1.0, texture(uDepth, vUv).r);
          if (sky < 0.5) {
            // A star has a depth, as the land has, but nothing around it: a cloud goes over it.
            vec2 t = 4.0 / vec2(textureSize(uScene, 0));
            vec2 a = vUv + vec2(t.x, 0.0), b = vUv - vec2(t.x, 0.0), d = vUv + vec2(0.0, t.y), e = vUv - vec2(0.0, t.y);
            sky = step(1.0, min(min(texture(uDepth, a).r, texture(uDepth, b).r), min(texture(uDepth, d).r, texture(uDepth, e).r)));
            vec3 near = (texture(uScene, a).rgb + texture(uScene, b).rgb + texture(uScene, d).rgb + texture(uScene, e).rgb) * 0.25;
            col = mix(col, near, sky * smoothstep(0.02, 0.3, cloud));
          }
          c = vec4(clamp(col, 0.0, 8.0), sky * (0.5 + 0.5 * cloud));
        }`,
    }),
  );
  private readonly uniforms = {
    uPicture: { value: this.picture.texture },
    uBirds: { value: null as THREE.Texture | null },
    uSoft: { value: null as THREE.Texture | null },
    uSun: { value: new THREE.Vector2() },
    uPhase: { value: 0 },
    uDrift: { value: 0 },
    uNight: { value: 0 },
    uSkyline: { value: 0.4 },
    uExposure: { value: 1 },
    uMist: { value: 0 },
    aspect: { value: 1 },
    texelSize: { value: new THREE.Vector2(1, 1) },
    rain: { value: 0 },
    snow: { value: 0 },
    slant: { value: 0.1 },
    clock: { value: 0 },
    flash: { value: 0 },
    bolt: { value: 0 },
    boltAt: { value: 0.5 },
    seed: { value: 0 },
  };
  private readonly live = new Screen(
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: SCREEN_VERTEX,
      fragmentShader: /* glsl */ `precision highp float; in vec2 vUv; out vec4 c;
        uniform sampler2D uPicture, uBirds, uSoft; uniform vec2 uSun, texelSize;
        uniform float uPhase, uDrift, uNight, uSkyline, uExposure, uMist, aspect;
        uniform float rain, snow, slant, clock, flash, bolt, boltAt, seed;
        ${JAG}
        ${FALLING}
        vec3 blown(vec4 here, float by) {
          // Clouds swell a little as they go, and do not slide like a sheet.
          vec4 s = texture(uPicture, vUv + vec2(by, 0.16 * abs(by) * sin(vUv.x * 9.0 + clock * 0.11) * cos(vUv.y * 13.0 - clock * 0.07)));
          // By night only thick clouds go: the stars between them, and behind a haze, hold still.
          float cloud = smoothstep(0.62, 0.85, max(here.a, s.a));
          return mix(here.rgb, s.rgb, smoothstep(0.46, 0.5, s.a) * mix(1.0, cloud, uNight));
        }
        void main() {
          vec4 here = texture(uPicture, vUv);
          vec3 col = here.rgb;
          float up = max(vUv.y - uSkyline, 0.0);
          // Two copies of the clouds slide along, and each jumps back while only the other shows.
          float far = uDrift * smoothstep(0.0, 0.4, up) * smoothstep(0.10, 0.36, length((vUv - uSun) * vec2(aspect, 1.0)));
          if (here.a > 0.48 && far > 0.0001) {
            float a = fract(uPhase), b = fract(uPhase + 0.5);
            col = mix(blown(here, far * (0.5 - b)), blown(here, far * (0.5 - a)), 1.0 - abs(a * 2.0 - 1.0));
          }
          if (flash > 0.001) {
            vec2 from = (vec2(boltAt, uSkyline + 0.34) - vUv) * vec2(aspect, 1.0);
            float fall = exp(-dot(from, from) * 4.0), l = dot(col, vec3(0.2126, 0.7152, 0.0722));
            const vec3 blue = vec3(0.62, 0.72, 1.0);
            col += here.a > 0.4 ? blue * flash * (0.10 + 0.8 * l + 0.45 * fall) : (col * 2.0 + blue * 0.03) * flash * (0.5 + fall);
            float y = (vUv.y - uSkyline + 0.02) / 0.36;
            if (here.a > 0.4 && bolt > 0.001 && y > 0.0 && y < 1.0) {
              float x = (vUv.x - boltAt) * aspect, main = abs(x - jag(y, seed) * (1.3 - y));
              col += blue * bolt * (smoothstep(0.0024, 0.0004, main) * 2.0 + exp(-main * 55.0) * 0.3) * smoothstep(1.0, 0.8, y);
            }
          }
          vec4 bird = texture(uBirds, vUv);
          col = mix(col, (1.0 - exp(-bird.rgb / max(bird.a, 1e-3) * uExposure * 1.1)), bird.a * (1.0 - uMist * 0.6));
          if (rain + snow > 0.01) {
            vec3 light = textureLod(uSoft, vec2(vUv.x, min(uSkyline + 0.12, 0.95)), 5.0).rgb * 1.2 + 0.02;
            col = mix(col, light, falling(vec2(vUv.x * aspect, vUv.y)));
          }
          c = vec4(col, 1.0);
        }`,
    }),
  );
  private shown = 0;
  private source: THREE.Texture | null = null;
  /** There is a picture to look at. */
  ready = false;
  /** The blurred copies were lost with a change of size. */
  stale = false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly sky: Sky,
    private readonly glass: GlassPass,
  ) {
    glass.keep = true;
    sky.apart = true;
    this.uniforms.uBirds.value = sky.birds.texture;
    this.uniforms.uSoft.value = glass.soft.texture;
  }

  get fading(): boolean {
    return this.source != null;
  }

  /** Asks for everything `draw` needs once, for `Stage.prepare`. */
  warm(): void {
    this.lay.draw(this.renderer, this.picture);
    this.glass.soften(this.renderer, this.picture.texture);
    this.live.draw(this.renderer, this.alive);
    this.glass.pour(this.renderer, this.alive.texture);
  }

  /** The buffers were made anew: a picture that was fading in is gone. */
  resized(): void {
    this.stale = true;
    this.source = null;
  }

  /** The scene that was drawn last becomes the picture. Nothing else may be drawn until it is in. */
  take(): void {
    this.source = this.glass.kept;
    this.lay.material.uniforms.uScene!.value = this.source;
    this.lay.material.uniforms.uDepth!.value = this.glass.depth;
    this.lay.material.uniforms.uClouds!.value = this.sky.cloudMap;
    this.shown = 0;
    const { width, height } = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.picture.width !== width || this.picture.height !== height) {
      this.picture.setSize(width, height);
      this.alive.setSize(width, height);
      this.ready = false;
    }
  }

  draw(dt: number): void {
    if (this.source) {
      const next = this.ready ? Math.min(1, this.shown + dt / FADE) : 1;
      // Each step covers its part of what is left, so together they make an even fade.
      this.lay.material.blendAlpha = next >= 1 ? 1 : (next - this.shown) / (1 - this.shown);
      this.lay.draw(this.renderer, this.picture);
      this.glass.soften(this.renderer, this.picture.texture);
      this.shown = next;
      this.ready = true;
      if (next >= 1) this.source = null;
      this.stale = false;
    }
    if (this.stale) {
      this.glass.soften(this.renderer, this.picture.texture);
      this.stale = false;
    }
    const { sky, uniforms: u } = this;
    sky.drawBirds();
    const wind = sky.wind;
    if (!sky.still) {
      u.uPhase.value = (u.uPhase.value + dt / SLIDE) % 1;
      u.clock.value += dt;
    }
    u.uDrift.value = sky.still ? 0 : 0.08 * Math.min(1.5, Math.max(0.8, wind / 14));
    u.uNight.value = sky.night;
    u.uSun.value.set(sky.sunAt.x, sky.sunAt.y);
    u.uSkyline.value = sky.skyline;
    u.uExposure.value = sky.openness;
    u.uMist.value = sky.mist;
    u.aspect.value = sky.camera.aspect;
    u.texelSize.value.set(1 / this.alive.width, 1 / this.alive.height);
    u.rain.value = sky.still ? 0 : sky.rainHere;
    u.snow.value = sky.still ? 0 : sky.snowHere;
    u.slant.value = Math.min(0.5, Math.max(0.03, wind / 110));
    u.flash.value = sky.strike.flash;
    u.bolt.value = sky.altitude < 2000 ? sky.strike.bolt : 0;
    u.boltAt.value = sky.strike.at;
    u.seed.value = sky.strike.seed;
    this.live.draw(this.renderer, this.alive);
    this.glass.pour(this.renderer, this.alive.texture);
  }

  dispose(): void {
    this.picture.dispose();
    this.alive.dispose();
    this.lay.dispose();
    this.live.dispose();
  }
}
