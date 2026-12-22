import {
  AerialPerspectiveEffect,
  getECIToECEFRotationMatrix,
  getMoonDirectionECEF,
  getSunDirectionECEF,
  getSunLightColor,
  PrecomputedTexturesGenerator,
  type PrecomputedTextures,
  StarsGeometry,
  StarsMaterial,
} from '@takram/three-atmosphere';
import {
  CLOUD_SHAPE_DETAIL_TEXTURE_SIZE,
  CLOUD_SHAPE_TEXTURE_SIZE,
  CloudsEffect,
} from '@takram/three-clouds';
import {
  ArrayBufferLoader,
  DataTextureLoader,
  DEFAULT_STBN_URL,
  Ellipsoid,
  Geodetic,
  parseUint8Array,
  radians,
  STBNLoader,
} from '@takram/three-geospatial';
import {
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  type Pass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';
import * as THREE from 'three';

import { FAIR, type Weather } from '@/domain/weather/weather';

import { compiled } from './compile';
import { Falling, Fog, JAG } from './fog';
import { Land } from './ground';
import { Mend } from './mend';

const { clamp, lerp, smoothstep, radToDeg } = THREE.MathUtils;

/** Until the page says where you are: Belgium. */
const PLACE = { lat: 50.5, lon: 4.6 };
const FAR = 4e5;

/** Rounds of clouds that make a picture, and how many are enough to look at while the rest follow. */
const ROUNDS = 16;
const ROUGH = 4;
/** Only the eye of someone who moves the pointer sways. */
const NO_SWAY = new THREE.Vector2();

/** A picture with nothing in it. */
const NOTHING = new THREE.DataTexture(new Uint8Array(4), 1, 1);
NOTHING.needsUpdate = true;

/** The part of the screen below the horizon. */
const LAND = 1 / 3;

/** Sun altitude in degrees, then how much light the eye lets in. Real daylight falls a millionfold by night. */
const EXPOSURE: [number, number][] = [
  [-9, 260],
  [-6, 130],
  [-3, 46],
  [0, 19],
  [4, 11],
  [12, 8.5],
  [60, 8],
];

function between(table: [number, number][], x: number): number {
  const first = table[0],
    last = table[table.length - 1];
  if (!first || !last) return 0;
  if (x <= first[0]) return first[1];
  for (let i = 1; i < table.length; i++) {
    const a = table[i - 1],
      b = table[i];
    if (a && b && x <= b[0])
      return Math.exp(lerp(Math.log(a[1]), Math.log(b[1]), (x - a[0]) / (b[0] - a[0])));
  }
  return last[1];
}

/**
 * What the eye adds: exposure, the sun's disc and the rays it sends through gaps in the clouds, a
 * ceiling on glare, and the blue, nearly colorless sight of night.
 */
class Eye extends Effect {
  readonly at = new THREE.Vector4(0, 0, 0, 0);
  readonly sun = new THREE.Color();
  constructor() {
    super(
      'Eye',
      `uniform float exposure, night, disc, skyline, air, flash, bolt, boltAt, seed;
      uniform vec4 at; // sun on screen: uv, radius, 1 when in front of us
      uniform vec3 sun;
      uniform sampler2D cloudMap, birdMap;
      ${JAG}
      float open(vec2 p) { return smoothstep(skyline - 0.004, skyline + 0.012, p.y) * (1.0 - smoothstep(0.0, 0.97, texture2D(cloudMap, clamp(p, 0.001, 0.999)).a)); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec4 birds = texture2D(birdMap, uv);
        vec3 c = max(inputColor.rgb, 0.0) * exposure;
        vec2 ratio = vec2(aspect, 1.0);
        vec2 away = (at.xy - uv) * ratio;
        float dist = length(away);
        if (at.w > 0.0) {
          float haze = 0.0;
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec2 stepUv = (at.xy - uv) / 28.0;
          for (int i = 0; i < 28; i++) {
            vec2 p = uv + stepUv * (float(i) + jitter);
            float near = length((at.xy - p) * ratio);
            haze += open(p) * exp(-near * 7.0);
          }
          float shaft = haze / 28.0 * exp(-dist * 1.9) * at.w;
          c += sun * shaft * mix(2.1, 0.4, night) * air;
          if (depth >= 1.0) {
            float seen = open(at.xy) * 0.35 + open(uv) * 0.65;
            c += sun * 90.0 * disc * seen * seen * smoothstep(at.z, at.z * 0.72, dist);
          }
        }
        if (flash > 0.001) {
          vec2 from = (vec2(boltAt, skyline + 0.34) - uv) * ratio;
          float fall = exp(-dot(from, from) * 4.0);
          float cloud = texture2D(cloudMap, uv).a;
          vec3 blue = vec3(0.62, 0.72, 1.0);
          if (depth >= 1.0) c += blue * flash * (cloud * (0.25 + 1.9 * fall) + 0.2 * fall);
          // The land shows for a moment what it looks like by day, through a little lit rain.
          else c = c * (1.0 + flash * (3.0 + 6.0 * fall)) + vec3(0.8, 0.88, 1.0) * flash * (0.02 + 0.05 * fall);
          float y = (uv.y - skyline + 0.02) / 0.36;
          if (depth >= 1.0 && bolt > 0.001 && y > 0.0 && y < 1.0) {
            float x = (uv.x - boltAt) * aspect;
            float main = abs(x - jag(y, seed) * (1.3 - y));
            // One branch leaves it halfway down.
            float side = y < 0.55 ? abs(x - jag(0.55, seed) * 0.75 - (jag(y, seed + 3.0) - jag(0.55, seed + 3.0)) - (0.55 - y) * 0.24) : 1.0;
            float line = smoothstep(0.0022, 0.0004, main) + 0.5 * smoothstep(0.0016, 0.0003, side) * smoothstep(0.12, 0.3, y);
            float glow = exp(-main * 55.0) * 0.5;
            c += blue * bolt * (line * 16.0 + glow) * smoothstep(1.0, 0.8, y);
          }
        }
        c = c * (1.0 - birds.a) + birds.rgb * exposure;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c *= min(1.0, 60.0 / max(l, 1e-4));
        vec3 dark = mix(vec3(l), c, 0.35) * vec3(0.50, 0.74, 1.28);
        // Warm lamps keep their color.
        dark = mix(dark, c, smoothstep(0.25, 0.8, (c.r - c.b) / max(c.r, 1e-4)));
        outputColor = vec4(mix(c, dark, night), 1.0);
      }`,
      {
        attributes: EffectAttribute.DEPTH,
        uniforms: new Map<string, THREE.Uniform>([
          ['exposure', new THREE.Uniform(10)],
          ['night', new THREE.Uniform(0)],
          ['disc', new THREE.Uniform(1)],
          ['skyline', new THREE.Uniform(0)],
          ['air', new THREE.Uniform(1)],
          ['flash', new THREE.Uniform(0)],
          ['bolt', new THREE.Uniform(0)],
          ['boltAt', new THREE.Uniform(0.5)],
          ['seed', new THREE.Uniform(0)],
          ['cloudMap', new THREE.Uniform(null)],
          ['birdMap', new THREE.Uniform(null)],
        ]),
      },
    );
    this.uniforms.set('at', new THREE.Uniform(this.at));
    this.uniforms.set('sun', new THREE.Uniform(this.sun));
  }
  put(name: string, value: unknown): void {
    const u = this.uniforms.get(name);
    if (u) u.value = value;
  }
}

/** Limits drawing to one upright strip of a target. */
function strip(target: THREE.WebGLRenderTarget, i: number, of: number): void {
  const x = Math.floor((target.width * i) / of);
  target.scissor.set(x, 0, Math.floor((target.width * (i + 1)) / of) - x, target.height);
  target.scissorTest = true;
}

/** A little more depth and color than the neutral film curve gives. */
class Grade extends Effect {
  constructor() {
    super(
      'Grade',
      `void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
      vec3 c = inputColor.rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(mix(vec3(l), c, 1.32), 0.0);
      c = mix(c, c * c * (3.0 - 2.0 * min(c, 1.0)), 0.32) * 1.10;
      outputColor = vec4(c, 1.0);
    }`,
    );
  }
}

/** A physically based sky: atmosphere, ray-marched clouds, sun rays, the real sun, moon and stars. */
export class Sky {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(52, 1, 40, FAR);
  /** Birds are drawn apart, with smooth edges, and laid over the finished clouds. */
  readonly air = new THREE.Scene();
  /** Birds fly with the viewer, so they have an eye of their own that never moves. */
  readonly airEye = new THREE.PerspectiveCamera(52, 1, 0.5, 400);
  readonly birds = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  readonly composer: EffectComposer;
  /** The scene that `parts` drew last. */
  readonly fresh = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  readonly clouds: CloudsEffect;
  /** Toward the light that rules now, in scene axes, and its color as seen from the camera. */
  readonly light = new THREE.Vector3(0, 1, 0);
  readonly lightColor = new THREE.Color(1, 1, 1);
  /** Sun or moon alone, without the light of the sky. */
  private readonly direct = new THREE.Color(1, 1, 1);
  /** 0 by day, 1 by night. */
  night = 0;
  private byMoon = false;
  private lid = 1;
  private lastTime = 0;
  private lamps = 0;
  private skylight = 0;
  /** Meters above the ground, and how far the view looks up, in radians. */
  altitude = 400;
  pitch = 0.2;
  /** Where the sun or moon stands across the view, 0 to 1. */
  lightAt = 0.34;
  sunAltitude = 0;
  ready = false;
  /** What the last drawing found out: the horizon on screen, the sun, the eye, the mist. */
  skyline = 0.4;
  readonly sunAt = new THREE.Vector2();
  openness = 1;
  mist = 0;
  private alone = false;
  private readonly aerial: AerialPerspectiveEffect;
  private readonly eye = new Eye();
  private readonly fog = new Fog();
  private readonly falling = new Falling(this.fog.strip.texture);
  private readonly mend = new Mend();
  private readonly bloom: BloomEffect;
  /** The weather outside, and what the sky shows of it now: it changes over some seconds. */
  weather: Weather = FAIR;
  private readonly now: Weather = { ...FAIR };
  /** Lightning: its light, the bolt itself, where across the view (0 to 1) and its shape. */
  readonly strike = { flash: 0, bolt: 0, at: 0.5, seed: 0 };
  private settle = true;
  private readonly landLight = new THREE.Color();
  /** Nothing moves (the reader asked for less motion): no falling rain then. */
  still = false;
  private clock = 0;
  private readonly toECEF = new THREE.Matrix4();
  private readonly fromECEF = new THREE.Matrix4();
  private readonly origin = new THREE.Vector3();
  /** There once the sky is ready. */
  private land!: Land;
  private readonly moon: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private stars: THREE.Points<StarsGeometry, StarsMaterial> | null = null;
  private textures: PrecomputedTextures | null = null;
  private atmosphere: PrecomputedTexturesGenerator | null = null;
  private heading: number | null = null;
  /** 0 until the first look at the clock. */
  private exposure = 0;
  private level: CloudsEffect['qualityPreset'] | null = null;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    renderer.toneMapping = THREE.NoToneMapping;
    this.clouds = new CloudsEffect(this.camera);
    this.clouds.coverage = 0.29;
    // Cumulus a little higher than the default, so there is open air under them.
    const [low, middle] = this.clouds.cloudLayers;
    if (low && middle) {
      low.altitude = 1200;
      middle.altitude = 1450;
    }
    this.clouds.localWeatherVelocity.set(0.00042, 0.00006);
    this.clouds.shapeDetailVelocity.set(0.0004, 0, 0);
    this.aerial = new AerialPerspectiveEffect(this.camera, {
      sky: true,
      sun: false,
      moon: false,
      ground: true,
    });
    this.setPlace(PLACE.lat, PLACE.lon);
    this.clouds.events.addEventListener('change', this.link);
    // The clouds take turns in two buffers.
    this.mend.source = () => this.clouds.atmosphereOverlay?.map ?? null;

    this.moon = this.makeMoon();
    this.scene.add(this.moon);
    this.quality = 'high';
    this.composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 4,
    });
    // Only whole screens are drawn there: nothing to smooth, and four times the memory to fill.
    this.composer['outputBuffer'].samples = 0;
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(
      new EffectPass(this.camera, this.clouds, this.mend, this.aerial, this.eye),
    );
    const bloom = (this.bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 1.1,
      luminanceSmoothing: 0.9,
      intensity: 0.5,
      radius: 0.78,
    }));
    this.composer.addPass(
      new EffectPass(
        this.camera,
        this.fog,
        this.falling,
        bloom,
        new ToneMappingEffect({ mode: ToneMappingMode.AGX }),
        new Grade(),
      ),
    );
    this.eye.put('birdMap', this.birds.texture);
    this.fog.put('birdMap', this.birds.texture);
    void this.load();
  }

  /** How far the horizon sinks below eye level, in radians: more the higher you are. */
  private get dip(): number {
    return -Math.acos(6371000 / (6371000 + this.altitude));
  }

  /** The tilt that keeps the land in the lowest third of the screen: it looks down while climbing. */
  get levelPitch(): number {
    return this.dip + Math.atan((1 - 2 * LAND) * Math.tan(radians(this.camera.fov / 2)));
  }

  /** 1 below the clouds, 0 above them. */
  get under(): number {
    return 1 - smoothstep(this.altitude, 1300, 2200);
  }

  /** Rain that reaches the windows: none above the clouds. */
  get rainHere(): number {
    return this.now.rain * this.under;
  }

  get snowHere(): number {
    return this.now.snow * this.under;
  }

  get depth(): THREE.Texture | null {
    return this.mend.depth;
  }

  /** The clouds that were drawn last; alpha is how thick they are. */
  get cloudMap(): THREE.Texture {
    return this.mend.target.texture;
  }

  get wind(): number {
    return this.now.wind;
  }

  /** Birds, rain and lightning are laid over the sky by someone else. */
  set apart(on: boolean) {
    this.alone = on;
    const map = on ? NOTHING : this.birds.texture;
    this.eye.put('birdMap', map);
    this.fog.put('birdMap', map);
  }

  /** The next drawing shows how things are now, without easing into it. */
  jump(): void {
    this.exposure = 0;
    this.lid = 1;
    this.heading = null;
    this.settle = true;
  }

  /** Stands the scene somewhere on Earth: the sun, the moon and the stars follow. */
  setPlace(lat: number, lon: number): void {
    new Geodetic(radians(lon), radians(lat)).toECEF(this.origin);
    Ellipsoid.WGS84.getNorthUpEastFrame(this.origin, this.toECEF);
    this.fromECEF.copy(this.toECEF).invert();
    this.clouds.worldToECEFMatrix.copy(this.toECEF);
    this.aerial.worldToECEFMatrix.copy(this.toECEF);
    this.stars?.material.worldToECEFMatrix.copy(this.toECEF);
    this.heading = null;
  }

  set quality(q: CloudsEffect['qualityPreset']) {
    if (q === this.level) return;
    this.level = q;
    this.clouds.qualityPreset = q;
    // Half resolution, smoothed over time: sharper than the built-in quarter-resolution upscaling.
    this.clouds.temporalUpscale = false;
    this.clouds.resolutionScale = 0.5;
    this.clouds.clouds.minTransmittance = 1e-3;
    // Nearly half the cost of a frame, and the eye draws rays of its own.
    this.clouds.lightShafts = false;
  }

  private readonly link = () => {
    const { atmosphereOverlay: overlay } = this.clouds;
    this.aerial.overlay = overlay ? { ...overlay, map: this.mend.target.texture } : null;
    this.eye.put('cloudMap', overlay ? this.mend.target.texture : null);
    this.aerial.shadow = this.clouds.atmosphereShadow;
    this.aerial.shadowLength = this.clouds.atmosphereShadowLength;
  };

  private async load(): Promise<void> {
    const manager = new THREE.LoadingManager();
    const done = new Promise<void>((ok) => {
      manager.onLoad = ok;
    });
    const volume = (url: string, size: number) =>
      new DataTextureLoader(
        THREE.Data3DTexture,
        parseUint8Array,
        {
          width: size,
          height: size,
          depth: size,
          format: THREE.RedFormat,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          wrapS: THREE.RepeatWrapping,
          wrapT: THREE.RepeatWrapping,
          wrapR: THREE.RepeatWrapping,
          colorSpace: THREE.NoColorSpace,
        },
        manager,
      ).load(url);
    // Gzipped by the build: servers do not compress .bin files by themselves.
    const unzip = async (url: string) => {
      const zipped = (await fetch(url)).body?.pipeThrough(new DecompressionStream('gzip'));
      return URL.createObjectURL(await new Response(zipped).blob());
    };
    const shape = unzip('/scene/sky/shape.z');
    const flat = (url: string) => {
      const t = new THREE.TextureLoader(manager).load(url);
      t.minFilter = THREE.LinearMipMapLinearFilter;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.NoColorSpace;
      return t;
    };
    this.land = await Land.make(this.renderer);
    this.scene.add(this.land.group);
    // Computed here in a moment, instead of an 8 MB download.
    const atmosphere = (this.atmosphere = new PrecomputedTexturesGenerator(this.renderer));
    await compiled(this.renderer, () => atmosphere.update());
    const textures = await atmosphere.update();
    // The noise comes from the library's own address: without it (offline), plain noise does.
    const stbn: THREE.Data3DTexture = new STBNLoader(manager).load(
      DEFAULT_STBN_URL,
      undefined,
      undefined,
      () => {
        const noise = new Uint8Array(128 * 128 * 64).map(() => Math.random() * 256);
        stbn.image = { data: noise, width: 128, height: 128, depth: 64 };
        stbn.format = THREE.RedFormat;
        stbn.wrapS = stbn.wrapT = stbn.wrapR = THREE.RepeatWrapping;
        stbn.needsUpdate = true;
      },
    );
    Object.assign(this.clouds, textures, {
      localWeatherTexture: flat('/scene/sky/local_weather.png'),
      turbulenceTexture: flat('/scene/sky/turbulence.png'),
      shapeTexture: volume(await shape, CLOUD_SHAPE_TEXTURE_SIZE),
      shapeDetailTexture: volume('/scene/sky/shape_detail.bin', CLOUD_SHAPE_DETAIL_TEXTURE_SIZE),
      stbnTexture: stbn,
    });
    Object.assign(this.aerial, textures, { stbnTexture: stbn });
    const stars = await new ArrayBufferLoader(manager).loadAsync('/scene/sky/stars.bin');
    const material = new StarsMaterial({
      ...textures,
      background: true,
      pointSize: 2.2,
      intensity: 1,
    });
    material.worldToECEFMatrix.copy(this.toECEF);
    this.stars = new THREE.Points(new StarsGeometry(stars), material);
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
    await done;
    this.textures = textures;
    this.ready = true;
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h, false);
    const px = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.birds.setSize(px.x, px.y);
    this.fresh.setSize(px.x, px.y);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.airEye.aspect = w / h;
    this.airEye.updateProjectionMatrix();
  }

  /** Puts the sun, moon and stars where they are at that moment. */
  setTime(date: Date): void {
    const sun = getSunDirectionECEF(date).transformDirection(this.fromECEF);
    const moon = getMoonDirectionECEF(date, new THREE.Vector3(), this.origin).transformDirection(
      this.fromECEF,
    );
    const sunAlt = radToDeg(Math.asin(sun.y));
    const moonAlt = radToDeg(Math.asin(moon.y));
    this.sunAltitude = sunAlt;
    this.night = smoothstep(-sunAlt, 7, 10.5);
    // By night the moon plays the sun's part, through a much darker lens. The eye blinks as they change
    // places: a second or two, and none at the start.
    if (this.exposure === 0) this.byMoon = sunAlt < -9;
    const swap = this.byMoon !== sunAlt < -9;
    const passed = Math.min(0.05, (performance.now() - this.lastTime) / 1000);
    this.lastTime = performance.now();
    this.lid = clamp(this.lid + (swap ? -passed : passed) / 1.1, 0, 1);
    if (swap && (this.lid === 0 || this.still)) this.byMoon = !this.byMoon;
    const { byMoon } = this;
    this.light.copy(byMoon ? moon : sun);
    if (byMoon && moonAlt < 8) this.light.setY(Math.sin(radians(8))).normalize();
    const open = byMoon ? 0.95 : between(EXPOSURE, sunAlt);
    this.exposure = open * Math.max(this.still ? 1 : smoothstep(this.lid, 0, 1), 0.001);
    // What shines by itself is set against how wide the eye is open.
    this.lamps = (0.95 * smoothstep(-sunAlt, 1, 8)) / open;
    // After sunset the sky still lights the land, with nothing direct.
    this.skylight = byMoon ? 0 : (4.2 * smoothstep(-sunAlt, -5, 1)) / open;
    const dir = this.light.clone().transformDirection(this.toECEF);
    this.clouds.sunDirection.copy(dir);
    this.aerial.sunDirection.copy(dir);
    this.eye.put(
      'disc',
      byMoon
        ? 0
        : 1 -
            Math.max(
              this.now.rain,
              this.now.fog,
              this.now.snow,
              smoothstep(this.now.clouds, 0.72, 0.98),
            ),
    );
    this.moon.visible = moonAlt > -1;
    this.moon.position.copy(moon).multiplyScalar(FAR * 0.8);
    this.moon.lookAt(0, 0, 0);
    this.moon.scale.setScalar(FAR * 0.8 * Math.tan(radians(0.5)) * 2);
    this.moon.material.uniforms.uSun?.value.copy(sun);
    this.moon.material.uniforms.uPower?.value.setScalar(
      lerp(0.17, 8.5, smoothstep(-sunAlt, 0, 9)) / open,
    );
    if (this.stars) {
      this.stars.setRotationFromMatrix(
        getECIToECEFRotationMatrix(date).premultiply(this.fromECEF.clone().setPosition(0, 0, 0)),
      );
      this.stars.material.sunDirection.copy(dir);
      this.stars.material.intensity = (150 * smoothstep(-sunAlt, 3, 10.5)) / open;
      this.stars.visible = sunAlt < -3;
    }
    // The view keeps the light a little left of center, between the two windows.
    const target =
      Math.atan2(this.light.z, this.light.x) +
      Math.atan(
        (0.5 - this.lightAt) * 2 * this.camera.aspect * Math.tan(radians(this.camera.fov / 2)),
      );
    if (this.heading == null) this.heading = target;
    const turn = Math.atan2(Math.sin(target - this.heading), Math.cos(target - this.heading));
    this.heading += turn * 0.06;
  }

  render(dt: number, sway = NO_SWAY): void {
    this.arrange(dt, sway);
    if (!this.alone) this.drawBirds();
    this.composer.render(dt);
  }

  /**
   * Draws the scene into `fresh` like `render`, but in small parts, each a step of the generator, so
   * that the page and what moves on it get their turn in between. `strips` tells in how many parts to
   * cut the clouds and the whole screens. What the last picture is made of is only written over while
   * `free`. A step gives true when there is a picture: for a `rough` one also halfway.
   */
  *parts(
    dt: number,
    rough: boolean,
    strips: () => { clouds: number; screens: number },
    free: () => boolean,
  ): Generator<boolean, void> {
    const { composer, clouds } = this;
    const [land, air, film] = composer.passes;
    const from = composer['inputBuffer'],
      to = composer['outputBuffer'];
    if (!land || !air || !film) return;
    while (!free()) yield false;
    this.arrange(dt, NO_SWAY);
    for (const pass of composer.passes) pass.enabled = pass === land;
    composer.render(dt);
    for (const pass of composer.passes) pass.enabled = true;
    yield false;
    for (let round = 1; round <= ROUNDS; round++) {
      yield* this.gather(round === 1 ? dt : 0, round, strips().clouds);
      if (round !== ROUNDS && !(rough && round === ROUGH)) continue;
      while (!free()) yield false;
      clouds['updateAtmosphereComposition']();
      clouds.uniforms.get('cloudsBuffer')!.value = clouds.cloudsPass.outputBuffer;
      yield* this.sweep(air, from, to, 0, strips().screens);
      // The strip of light in the fog follows over time: here there is only one drawing for it.
      yield* this.sweep(film, to, this.fresh, 1, strips().screens);
      yield true;
    }
  }

  /** One more look at the same clouds: all of them together make a smooth picture. */
  private *gather(dt: number, round: number, strips: number): Generator<boolean, void> {
    const { clouds, renderer } = this,
      pass = clouds.cloudsPass;
    // The library draws its clouds in one go. This is its `CloudsPass.update`, cut up.
    pass.update = (_, frame) => {
      pass.currentMaterial.uniforms.frame.value = frame;
      pass.resolveMaterial.uniforms.frame.value = frame;
      pass.copyCameraSettings(this.camera);
      pass['copyShadow']();
    };
    clouds.update(renderer, this.composer['inputBuffer'], dt);
    delete (pass as Partial<typeof pass>).update;
    yield false;
    const target = pass['currentRenderTarget'];
    for (let i = 0; i < strips; i++) {
      strip(target, i, strips);
      pass.currentPass.render(renderer, null, target);
      target.scissorTest = false;
      yield false;
    }
    const { temporalAlpha } = pass.resolveMaterial.uniforms,
      usual = temporalAlpha.value;
    temporalAlpha.value = 1 / round;
    pass.resolvePass.render(renderer, null, pass['resolveRenderTarget']);
    temporalAlpha.value = usual;
    pass['copyReprojection']();
    pass['swapBuffers']();
  }

  /** A pass over the whole screen, in strips. */
  private *sweep(
    pass: Pass,
    from: THREE.WebGLRenderTarget,
    to: THREE.WebGLRenderTarget,
    dt: number,
    strips: number,
  ): Generator<boolean, void> {
    const { renderer, clouds } = this;
    for (let i = 0; i < strips; i++) {
      strip(to, i, strips);
      if (i === 0) {
        clouds.update = () => undefined; // they are there already
        pass.render(renderer, from, to, dt);
        delete (clouds as Partial<typeof clouds>).update;
      } else {
        renderer.setRenderTarget(to);
        renderer.render(pass['scene'], pass['camera']);
      }
      to.scissorTest = false;
      yield false;
    }
  }

  /** Points the camera and tells every part of the scene how things are now. */
  private arrange(dt: number, sway: THREE.Vector2): void {
    const h = (this.heading ?? 0) + sway.x * 0.035;
    const p = this.pitch - sway.y * 0.02;
    this.camera.position.set(0, this.altitude, 0);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(
      Math.cos(h) * Math.cos(p),
      this.altitude + Math.sin(p),
      Math.sin(h) * Math.cos(p),
    );
    this.camera.updateMatrixWorld();
    if (this.textures) {
      getSunLightColor(
        this.textures.transmittanceTexture,
        this.camera.position.clone().applyMatrix4(this.toECEF),
        this.clouds.sunDirection,
        this.lightColor,
      );
      this.direct.copy(this.lightColor);
      this.lightColor.r += 0.62 * this.skylight;
      this.lightColor.g += 0.68 * this.skylight;
      this.lightColor.b += 0.85 * this.skylight;
    }
    this.bring(dt);
    // Under a closed sky no light comes straight from the sun: the land goes flat and dim.
    const { clouds, rain, snow, fog } = this.now;
    const gloom = Math.max(smoothstep(clouds, 0.7, 1) * 0.75, rain, snow * 0.8, fog);
    this.land.uniforms.uLamp.value = this.lamps;
    this.land.uniforms.uWet.value = rain;
    this.land.uniforms.uSnow.value = this.now.whiteGround;
    // Clouds let light through without the color of a low sun.
    const gray = new THREE.Color().setScalar(
      this.lightColor.r * 0.21 + this.lightColor.g * 0.72 + this.lightColor.b * 0.07,
    );
    this.land.update(
      dt,
      this.camera,
      this.heading ?? 0,
      this.light,
      this.landLight
        .copy(this.lightColor)
        .lerp(gray, gloom)
        .multiplyScalar(1 - 0.3 * gloom),
      this.night,
      gloom,
    );
    this.openness = clamp(this.exposure, 0.02, 400);
    this.eye.put('exposure', this.openness);
    this.eye.put('night', this.night);
    const on = this.light
      .clone()
      .multiplyScalar(1e5)
      .add(this.camera.position)
      .project(this.camera);
    const skyline = 0.5 + Math.tan(this.dip - p) / Math.tan(radians(this.camera.fov / 2)) / 2;
    this.skyline = skyline;
    this.eye.put('skyline', skyline);
    this.fog.put('skyline', skyline);
    // Rain and fog stay under the clouds: climb, and you leave them below.
    const { under } = this;
    this.fog.put(
      'density',
      Math.exp(-this.altitude / 1700) * (1 + 1.6 * rain + 2.2 * snow + 11 * fog * fog),
    );
    this.mist = under * Math.max(fog, rain * 0.42, snow * 0.6);
    this.fog.put('mist', this.mist);
    const deck = under * Math.max(smoothstep(clouds, 0.72, 0.98), rain, snow, fog * 0.8);
    this.fog.put('deck', deck);
    this.fog.put('night', clamp(this.night, 0, 1));
    this.fog.put('dusk', smoothstep(-this.sunAltitude, 1, 5));
    this.fog.put('ceiling', lerp(0.09, 0.5, smoothstep(this.sunAltitude, -5, 12)));
    // The glow comes from the clouds behind that ceiling by day; at night from the lamps below it.
    this.bloom.intensity = 0.5 * (1 - deck * (1 - clamp(this.night, 0, 1)));
    this.fog.put('gray', 1 - under * (0.34 * rain + 0.2 * smoothstep(clouds, 0.8, 1)));
    this.fog.put('drift', this.clock * this.now.wind * 0.0009);
    const falls = !this.still && !this.alone;
    this.falling.put('rain', falls ? rain * under : 0);
    this.falling.put('snow', falls ? snow * under : 0);
    this.falling.put('slant', clamp(this.now.wind / 110, 0.03, 0.5));
    this.falling.put('clock', (this.clock += dt));
    this.eye.put('flash', this.alone ? 0 : this.strike.flash);
    this.eye.put('bolt', this.alone ? 0 : this.strike.bolt * under);
    this.eye.put('boltAt', this.strike.at);
    this.eye.put('seed', this.strike.seed);
    // Rays need air to show in, and it thins out with height.
    this.eye.put('air', Math.exp(-this.altitude / 6500) * (1 - Math.max(gloom * under, deck)));
    const ahead = this.light.dot(this.camera.getWorldDirection(new THREE.Vector3()));
    this.eye.at.set(on.x / 2 + 0.5, on.y / 2 + 0.5, 0.0062, smoothstep(ahead, 0.05, 0.4));
    this.sunAt.set(this.eye.at.x, this.eye.at.y);
    const c = this.direct,
      peak = Math.max(c.r, c.g, c.b, 1e-4);
    this.eye.sun.setRGB(c.r / peak, c.g / peak, c.b / peak);
  }

  drawBirds(): void {
    this.renderer.setRenderTarget(this.birds);
    this.renderer.setClearColor(0, 0);
    this.renderer.clear();
    this.renderer.render(this.air, this.airEye);
    this.renderer.setRenderTarget(null);
  }

  /** Moves the shown weather toward the real one. */
  private bring(dt: number): void {
    const k = this.settle ? 1 : 1 - Math.exp(-dt / 3);
    if (dt > 0) this.settle = false;
    for (const key of ['clouds', 'rain', 'snow', 'fog', 'wind', 'whiteGround'] as const)
      this.now[key] += (this.weather[key] - this.now[key]) * k;
    const { clouds, rain, snow } = this.now;
    this.clouds.coverage = lerp(0.12, 0.42, clouds) + 0.08 * Math.max(rain, snow);
    const drift = clamp(this.now.wind / 12, 0.4, 5);
    this.clouds.localWeatherVelocity.set(0.00042 * drift, 0.00006 * drift);
  }

  private makeMoon() {
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { uSun: { value: new THREE.Vector3() }, uPower: { value: new THREE.Vector3() } },
      vertexShader: `out vec2 vP; out mat3 vM;
        void main() { vP = position.xy * 2.0; vM = mat3(modelMatrix); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `precision highp float; in vec2 vP; in mat3 vM; uniform vec3 uSun, uPower; out vec4 c;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
        void main() {
          float r = dot(vP, vP); if (r > 1.0) discard;
          vec3 k = vec3(vP, sqrt(1.0 - r));
          vec3 N = normalize(vM[0]) * k.x + normalize(vM[1]) * k.y + normalize(vM[2]) * k.z;
          float seas = n(vP * 2.1 + 3.0) * 0.6 + n(vP * 4.7) * 0.3 + n(vP * 13.0) * 0.1;
          float albedo = mix(0.55, 1.0, smoothstep(0.38, 0.62, seas));
          c = vec4(uPower * albedo * smoothstep(-0.04, 0.25, dot(N, uSun)) * vec3(1.0, 0.96, 0.88), 1.0);
        }`,
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  }

  dispose(): void {
    this.composer.dispose();
    this.birds.dispose();
    this.fresh.dispose();
    this.atmosphere?.dispose();
  }
}
