import * as THREE from 'three';
import { bend, BEND_PARS, BEND_APPLY } from './bend.ts';
import { Forge } from './foundry.ts';
import { Nest } from './hive.ts';

/**
 * Everything behind and below the road: painted sky (sunset with the hive, night with the moon and the Weaver, or morning and storm over a sea of clouds), mist, embers, and the haze that ties
 * the world to them. Must be imported before any material compiles (it extends three's fog shader).
 */
export interface Mood {
  /** Sky, from the top down to the horizon. */
  zenith: string; mid: string; low: string; horizon: string;
  /** Distance haze away from the sun; toward the sun it turns into `horizon`. */
  haze: string; fogNear: number; fogFar: number;
  cloud: string; mistLit: string; mistDark: string;
  sun: string; sunI: number; /** Visible sun: 1 = full disc, 0 = already set. */ disc: number;
  fill: string; fillI: number; hemi: number; env: number;
  /** 0..1 size and strength of the hive and the queen on the horizon. */ threat: number;
  stars: number; /** Teal glow behind the boss. */ aura: number; embers: number;
  /** Grade: multipliers for the dark and the bright parts of the picture. */
  shadows: string; lights: string; contrast: number;
  /** 0 = sunset family (sun, planets, hive), 1 = night family (big moon, broken skyline, Weaver). The moon and the Weaver are for the night only. */ night: number;
  /** Centre (sky plane one unit ahead), radius and brightness of the moon. */ moonX: number; moonY: number; moonR: number; moonI: number; /** Light around it. */ halo: string;
  /** 1 = the Weaver sits in her web in front of the moon, 0 = she has climbed down behind the skyline. `threat` is her size. */ weaver: number;
  /** 1 = harbour family (small sun, islands, sea of clouds). There `cloud` and `halo` are the lit and the shaded side of what hangs in the sky. */ port: number;
  /** 0..1 thunderheads closing in from both sides. */ storm: number; /** 0..1 they join into a ring around an open circle. */ eye: number;
  /** Size of that open circle. */ open: number; /** 0..1 the Queen's fury: more clouds glow from inside, the ring turns faster, embers rise beside the road. */ fury: number;
  /** 1 = the Foundry's family: a lake of molten metal below, the great forge far ahead. */ lava: number;
  /** 1 = the Hive's family: stolen turquoise light running through the comb below, the captured Great Turbine far ahead. */ nest: number;
  /** 0..1 the end of the story: the Great Turbine breaks free, and the light goes home. */ free: number;
}
/** The sunset family keeps the opening night's moon, unseen, so a change of level only fades it in. */
const DAY = { night: 0, moonX: 0.085, moonY: 0.165, moonR: 0.13, moonI: 1, halo: '#8fa3b8', weaver: 1, port: 0, storm: 0, eye: 0, open: 1, fury: 0, lava: 0, nest: 0, free: 0 };
const NIGHT = { ...DAY, night: 1, disc: 0, aura: 0, embers: 0 };
/** The Foundry: dusk over a lake of fire. The road and the air stay cool, the light comes from below and from the end of the road. */
const FORGE = { ...DAY, lava: 1, disc: 0, threat: 0, stars: 0.6, aura: 0 };
/** The Hive: cool and dark, lit from below by the light the Swarm has stolen. Magenta stays for danger. */
const NEST = { ...DAY, nest: 1, disc: 0, threat: 0, aura: 0 };
const PORT = { ...DAY, port: 1, threat: 0, stars: 0, aura: 0, embers: 0 };
export const MOODS: Record<'city' | 'siege' | 'hive' | 'victory' | 'moon' | 'silk' | 'lair' | 'dawn' | 'harbor' | 'storm' | 'eye' | 'wrath' | 'clear' | 'forge' | 'furnace' | 'afterglow' | 'comb' | 'depths' | 'throne' | 'frenzy' | 'sunrise', Mood> = {
  city: {
    ...DAY, zenith: '#1c4c62', mid: '#3a7686', low: '#c98a80', horizon: '#ffae5c', haze: '#a98489', fogNear: 34, fogFar: 235,
    cloud: '#ffc096', mistLit: '#5a9496', mistDark: '#20505a', sun: '#ffcf9c', sunI: 2.8, disc: 1, fill: '#a9c6ea', fillI: 1.25, hemi: 0.95, env: 0.62,
    threat: 0.15, stars: 0.25, aura: 0, embers: 0, shadows: '#7a8494', lights: '#867f74', contrast: 0.2,
  },
  siege: {
    ...DAY, zenith: '#1b3558', mid: '#375a7c', low: '#9a6684', horizon: '#ff9440', haze: '#7d5f86', fogNear: 30, fogFar: 215,
    cloud: '#e08a86', mistLit: '#49828c', mistDark: '#1a4252', sun: '#ffbd88', sunI: 2.6, disc: 0, fill: '#8fb0ee', fillI: 1.3, hemi: 0.9, env: 0.6,
    threat: 0.55, stars: 0.7, aura: 0, embers: 0, shadows: '#787f98', lights: '#887e74', contrast: 0.22,
  },
  hive: {
    ...DAY, zenith: '#0a1c38', mid: '#0f3a52', low: '#1d5a68', horizon: '#3f8f92', haze: '#3a4a72', fogNear: 26, fogFar: 190,
    cloud: '#2f7280', mistLit: '#7a5490', mistDark: '#2a2450', sun: '#ffc09a', sunI: 2.0, disc: 0, fill: '#7fb4e6', fillI: 1.35, hemi: 0.9, env: 0.6,
    threat: 0.6, stars: 1, aura: 1, embers: 1, shadows: '#747e98', lights: '#857f78', contrast: 0.24,
  },
  victory: {
    ...DAY, zenith: '#125a78', mid: '#3f8c9c', low: '#eda284', horizon: '#ffc468', haze: '#b9969a', fogNear: 38, fogFar: 245,
    cloud: '#ffd4ac', mistLit: '#62b2b2', mistDark: '#1a5f6c', sun: '#ffd8a8', sunI: 3.1, disc: 1, fill: '#b4cdea', fillI: 1.3, hemi: 1.0, env: 0.66,
    threat: 0.45, stars: 0.15, aura: 0, embers: 0, shadows: '#7c8492', lights: '#867f75', contrast: 0.2,
  },
  moon: {
    ...NIGHT, zenith: '#0e2838', mid: '#1f4353', low: '#406473', horizon: '#8a9bb0', haze: '#5d6b88', fogNear: 34, fogFar: 235,
    cloud: '#6b8a9a', mistLit: '#868eb0', mistDark: '#2c3a56', sun: '#f3e8d0', sunI: 2.3, fill: '#a9b6d8', fillI: 1.25, hemi: 0.95, env: 0.62,
    threat: 0.25, stars: 0.8, shadows: '#7a8492', lights: '#847f77', contrast: 0.2,
  },
  silk: {
    ...NIGHT, zenith: '#1c2b40', mid: '#414f68', low: '#696d87', horizon: '#a09eb4', haze: '#747991', fogNear: 26, fogFar: 195,
    cloud: '#8f91a8', mistLit: '#9793ac', mistDark: '#424a62', sun: '#ece2d6', sunI: 2.1, fill: '#b0b2da', fillI: 1.3, hemi: 0.95, env: 0.62,
    threat: 0.65, stars: 0.4, shadows: '#7c8094', lights: '#857f7a', contrast: 0.2, moonX: 0.06, moonY: 0.175, moonR: 0.15, moonI: 0.86, halo: '#a49fc0',
  },
  lair: {
    ...NIGHT, zenith: '#0b1622', mid: '#232938', low: '#463e4e', horizon: '#7e6870', haze: '#4d4a59', fogNear: 28, fogFar: 200,
    cloud: '#564c62', mistLit: '#6e6674', mistDark: '#292835', sun: '#f0dcc8', sunI: 2.1, fill: '#a4a8d6', fillI: 1.35, hemi: 0.95, env: 0.62,
    threat: 1, stars: 0.6, shadows: '#7a7c92', lights: '#867e78', contrast: 0.22, moonX: 0, moonY: 0.165, moonR: 0.225, halo: '#987284', weaver: 0,
  },
  /** The night family's victory. */
  dawn: {
    ...NIGHT, zenith: '#3c6680', mid: '#7f9aab', low: '#cfa9a4', horizon: '#f4c598', haze: '#b0a0ac', fogNear: 38, fogFar: 245,
    cloud: '#efc6b4', mistLit: '#aaa4bc', mistDark: '#50607a', sun: '#ffdcb4', sunI: 2.7, fill: '#b8c8e4', fillI: 1.3, hemi: 1.0, env: 0.66,
    threat: 0.5, stars: 0.1, shadows: '#7c8492', lights: '#867f75', contrast: 0.2, moonX: 0.03, moonY: 0.15, moonR: 0.15, moonI: 0.5, halo: '#f0cdb0', weaver: 0,
  },
  harbor: {
    ...PORT, zenith: '#427f90', mid: '#7ba9ad', low: '#dcc1b0', horizon: '#f0d0b0', haze: '#cdb6ae', fogNear: 34, fogFar: 235,
    cloud: '#f0dccb', mistLit: '#ecd6c6', mistDark: '#94849f', sun: '#ffe2bc', sunI: 2.7, disc: 1, fill: '#bfcbd8', fillI: 1.25, hemi: 0.95, env: 0.62,
    shadows: '#7c8492', lights: '#857f76', contrast: 0.2, halo: '#a99bb0',
  },
  storm: {
    ...PORT, zenith: '#46545c', mid: '#6d787e', low: '#a5968f', horizon: '#e2c8ac', haze: '#8e838b', fogNear: 28, fogFar: 205,
    cloud: '#93828f', mistLit: '#ab9ca8', mistDark: '#5a4e5e', sun: '#eadccf', sunI: 2.15, disc: 0, fill: '#b4bac8', fillI: 1.3, hemi: 0.92, env: 0.62,
    shadows: '#7a8094', lights: '#857f79', contrast: 0.22, halo: '#443a47', storm: 1,
  },
  /** The Hornet hovers inside the ring: the opening stays the palest thing in a dark sky. */
  eye: {
    ...PORT, zenith: '#4a5d66', mid: '#728a8e', low: '#a59c98', horizon: '#c9b3a4', haze: '#6c616d', fogNear: 28, fogFar: 200,
    cloud: '#6a5f66', mistLit: '#83787f', mistDark: '#403a43', sun: '#eedccd', sunI: 2.1, disc: 0, fill: '#b2b8ca', fillI: 1.35, hemi: 0.92, env: 0.62,
    shadows: '#7a7e94', lights: '#867f78', contrast: 0.22, halo: '#2b252f', storm: 1, eye: 1, open: 1.28,
  },
  /** Her third phase: the storm closes in. */
  wrath: {
    ...PORT, zenith: '#3f444f', mid: '#686c77', low: '#8d7c84', horizon: '#aa8f8d', haze: '#5b5058', fogNear: 27, fogFar: 192,
    cloud: '#5c5159', mistLit: '#6e636b', mistDark: '#352f37', sun: '#ecd3c8', sunI: 2.05, disc: 0, fill: '#b0b2ca', fillI: 1.38, hemi: 0.92, env: 0.62,
    shadows: '#7b7c8e', lights: '#867e79', contrast: 0.22, halo: '#272228', storm: 1, eye: 1, open: 1.08, fury: 1, embers: 0.8,
  },
  /** The harbour's victory: the storm is gone. */
  clear: {
    ...PORT, zenith: '#4a8a98', mid: '#8fb6b0', low: '#ecbf94', horizon: '#f8c988', haze: '#d6b49c', fogNear: 38, fogFar: 245,
    cloud: '#f8dfc0', mistLit: '#f2d6b4', mistDark: '#a68a98', sun: '#ffdcaa', sunI: 3.0, disc: 1, fill: '#c4cdd8', fillI: 1.3, hemi: 1.0, env: 0.66,
    shadows: '#7e8490', lights: '#877f74', contrast: 0.2, halo: '#b8a2ac',
  },
  forge: {
    ...FORGE, zenith: '#12283a', mid: '#2c4a5e', low: '#7d5058', horizon: '#ff9a50', haze: '#5f5264', fogNear: 32, fogFar: 220,
    cloud: '#b5604c', mistLit: '#7d4640', mistDark: '#2a1a28', sun: '#ffc592', sunI: 2.6, fill: '#9fbce8', fillI: 1.35, hemi: 0.95, env: 0.62,
    embers: 0.8, shadows: '#767e94', lights: '#887f74', contrast: 0.22,
  },
  /** Deep in the works, and the Smith's fight. */
  furnace: {
    ...FORGE, zenith: '#101d30', mid: '#29384e', low: '#693f4c', horizon: '#ff8644', haze: '#4f4356', fogNear: 32, fogFar: 205,
    cloud: '#8f4648', mistLit: '#6e3a3a', mistDark: '#241622', sun: '#ffc592', sunI: 2.4, fill: '#9fbce8', fillI: 1.35, hemi: 0.95, env: 0.62,
    embers: 1, shadows: '#767e94', lights: '#887f74', contrast: 0.22,
  },
  /** The Foundry's victory. */
  afterglow: {
    ...FORGE, zenith: '#12283a', mid: '#2c4a5e', low: '#7d5058', horizon: '#ff9a50', haze: '#5f5264', fogNear: 32, fogFar: 220,
    cloud: '#b5604c', mistLit: '#7d4640', mistDark: '#2a1a28', sun: '#ffc592', sunI: 2.9, fill: '#9fbce8', fillI: 1.35, hemi: 0.95, env: 0.62,
    embers: 0.8, shadows: '#767e94', lights: '#887f74', contrast: 0.22,
  },
  /** The way in: the open edge of the comb, in the last warm light of the city behind. */
  comb: {
    ...NEST, zenith: '#0c1a34', mid: '#2a4a62', low: '#a07078', horizon: '#ffb473', haze: '#6a6478', fogNear: 32, fogFar: 225,
    cloud: '#d08e80', mistLit: '#4a6f7c', mistDark: '#231c36', sun: '#ffc592', sunI: 2.75, fill: '#a3c4ea', fillI: 1.35, hemi: 0.95, env: 0.62,
    embers: 0.25, stars: 0.8, shadows: '#767e94', lights: '#867f77', contrast: 0.22,
  },
  /** Inside, between the walls. */
  depths: {
    ...NEST, zenith: '#0b1330', mid: '#17304a', low: '#2c5a6c', horizon: '#6fc6bd', haze: '#34445f', fogNear: 30, fogFar: 205,
    cloud: '#3a5f74', mistLit: '#265f6c', mistDark: '#181430', sun: '#ffdcb8', sunI: 2.35, fill: '#a0c0ea', fillI: 1.38, hemi: 0.95, env: 0.62,
    embers: 0.35, stars: 0.5, shadows: '#767d95', lights: '#867f78', contrast: 0.22,
  },
  /** Before the Queen: the glow behind her is the light of the whole city. */
  throne: {
    ...NEST, zenith: '#0a1130', mid: '#15304a', low: '#26606e', horizon: '#78d6ca', haze: '#30405c', fogNear: 30, fogFar: 205,
    cloud: '#356074', mistLit: '#256472', mistDark: '#181230', sun: '#ffdcb8', sunI: 2.4, fill: '#a0c0ea', fillI: 1.38, hemi: 0.95, env: 0.62,
    embers: 0.5, stars: 0.3, aura: 1, shadows: '#767d95', lights: '#867f78', contrast: 0.23,
  },
  /** Her last phases: the comb goes dark and plum, only the glow behind her stays. */
  frenzy: {
    ...NEST, zenith: '#120e2c', mid: '#2a2446', low: '#4a4668', horizon: '#74c0bc', haze: '#40375a', fogNear: 28, fogFar: 192,
    cloud: '#5a466c', mistLit: '#2b5466', mistDark: '#20102c', sun: '#ffd6bc', sunI: 2.35, fill: '#a4b8ea', fillI: 1.4, hemi: 0.95, env: 0.62,
    embers: 0.8, stars: 0.2, aura: 0.9, shadows: '#787a95', lights: '#877f78', contrast: 0.24,
  },
  /** The end of the story: the light goes home and the sun comes up over Robot City. */
  sunrise: {
    ...NEST, free: 1, zenith: '#4488a0', mid: '#c4b4a8', low: '#ffb98c', horizon: '#ffd484', haze: '#d2a898', fogNear: 38, fogFar: 245,
    cloud: '#ffdcb4', mistLit: '#e8b890', mistDark: '#6a5a72', sun: '#ffdcaa', sunI: 3.1, disc: 1, fill: '#b8cdea', fillI: 1.32, hemi: 1.0, env: 0.66,
    embers: 0.7, stars: 0.05, shadows: '#7e8492', lights: '#877f74', contrast: 0.2,
  },
};
/** Oli's fairy-tale grade: every sky leans toward pastel pink, peach and lilac. The road and what stands on it keep their colours. */
const FAIRY: [keyof Mood, string, number][] = [['zenith', '#6a4a9a', 0.35], ['mid', '#b27cc4', 0.32], ['low', '#ff9ec4', 0.3], ['horizon', '#ffc2a8', 0.18],
  ['haze', '#c99ac4', 0.3], ['cloud', '#ffc8e2', 0.35], ['mistLit', '#c8a2da', 0.28], ['mistDark', '#4a3468', 0.2], ['fill', '#d4bcf2', 0.2], ['halo', '#d8b0e0', 0.25]];
for (const m of Object.values(MOODS)) for (const [k, c, a] of FAIRY) (m as unknown as Record<string, string>)[k] = '#' + new THREE.Color(m[k] as string).lerp(new THREE.Color(c), a).getHexString();

/** Horizontal direction of the sun, shared by sky, fog, mist and (in stage.ts) the light. */
export const SUN_SKY = new THREE.Vector3(0.17, 0.082, -1).normalize();
const SUN_H = 'vec2(.1676,-.9859)';

// ---- haze: three's fog, plus warm light toward the sun, extra haze on the scenery beside the road, and mist below it.
// Plain objects on purpose: three clones colours and vectors per material, but shares anything it does not recognise.
const mistU = { x: 0, y: 0, z: 0, w: 1 }, glowU = { x: 0, y: 0, z: 0, w: 1 };
for (const s of Object.values(THREE.ShaderLib) as { uniforms: Record<string, unknown> }[]) if (s.uniforms?.fogColor) { s.uniforms.uMist = { value: mistU }; s.uniforms.uGlow = { value: glowU }; }
const C = THREE.ShaderChunk as Record<string, string>;
C.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth; varying vec3 vFogW;
#endif`;
C.fog_vertex = `#ifdef USE_FOG
  vFogDepth = -mvPosition.z; { vec3 fr = mvPosition.xyz * mat3(viewMatrix); float fz = min(0., mvPosition.z + 6.); vFogW = vec3(fr.x, fr.y + cameraPosition.y + uBend.y * fz * fz, fr.z); }
#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; uniform float fogNear, fogFar; uniform vec4 uMist, uGlow; varying float vFogDepth; varying vec3 vFogW;
#endif`;
C.fog_fragment = `#ifdef USE_FOG
  { float mf = smoothstep(-2.6, -8.4, vFogW.y); gl_FragColor.rgb = mix(gl_FragColor.rgb, uMist.rgb, mf);
    float az = pow(max(dot(normalize(vFogW.xz + vec2(0., 1e-4)), ${SUN_H}), 0.), 9.);
    float ff = smoothstep(fogNear, fogFar, vFogDepth); ff = max(ff, 1. - (1. - ff) * (1. - .34 * smoothstep(7., 40., abs(vFogW.x)) * smoothstep(12., 60., vFogDepth)));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, uGlow.rgb, az * uGlow.w), ff); }
#endif`;

// ---- shared shader bits
const HAZE = /* glsl */`uniform vec3 uHaze; uniform vec4 uGlow;
  vec3 hazeAt(vec2 h){ return mix(uHaze, uGlow.rgb, pow(max(dot(normalize(h + vec2(0., 1e-4)), ${SUN_H}), 0.), 9.) * uGlow.w); }`;
/** Tileable noise: r = soft fbm, g = billows (round tops, creased valleys). */
function noiseTexture() {
  const N = 256, d = new Uint8Array(N * N * 4); let s = 1234567; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const octave = (n: number) => { const g = Float32Array.from({ length: n * n }, rnd), f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10); return (x: number, y: number) => {
    const X = x * n / N, Y = y * n / N, i = Math.floor(X), j = Math.floor(Y), u = f(X - i), v = f(Y - j), a = (p: number, q: number) => g[(p % n) + (q % n) * n];
    return (a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - v) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * v; }; };
  const o = [4, 8, 16, 32, 64].map(octave), b = [5, 10, 20, 40].map(octave);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let f = 0, g = 0, a = 0.5; for (const k of o) { f += a * k(x, y); a *= 0.5; } a = 0.55; for (const k of b) { g += a * (1 - Math.abs(k(x, y) * 2 - 1) ** 1.3); a *= 0.45; }
    const i = (x + y * N) * 4; d[i] = Math.min(255, f / 0.97 * 255); d[i + 1] = Math.min(255, g * 255); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** Shared by the painted sky and the cloud sea: port_sea.webp (four cloud banks, two islands) and port_sky.webp (thunderhead, ring), grey, premultiplied. */
const GLOW = 'vec3(.46,.13,.37)', SEA = { n: 170, len: 215 }; // dull magenta inside storm clouds; the sea: most cards, metres of road they cover

export type MoodState = { c: Record<string, THREE.Color>; n: Record<string, number> };
export function moodState(m: Mood): MoodState { const s: MoodState = { c: {}, n: {} }; for (const [k, v] of Object.entries(m)) if (typeof v === 'number') s.n[k] = v; else s.c[k] = new THREE.Color(v); return s; }
export function mixMood(out: MoodState, a: MoodState, b: MoodState, k: number) { for (const i in a.c) out.c[i].copy(a.c[i]).lerp(b.c[i], k); for (const i in a.n) out.n[i] = a.n[i] + (b.n[i] - a.n[i]) * k; }

export class Sky {
  group = new THREE.Group(); ready: Promise<void>;
  private noise = noiseTexture();
  private u = {
    zenith: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, cloud: { value: new THREE.Color() },
    mistLit: { value: new THREE.Color() }, mistDark: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uGlow: { value: glowU },
    sunDir: { value: SUN_SKY }, time: { value: 0 }, scroll: { value: 0 }, uBend: bend, noise: { value: this.noise },
    /** disc, threat, stars, aura */ k: { value: new THREE.Vector4() }, embers: { value: 0 }, aspect: { value: 1 }, px: { value: 900 }, fogFar: { value: 200 },
    /** x, y, radius, brightness */ moonP: { value: new THREE.Vector4() }, halo: { value: new THREE.Color() }, /** family 0..1, Weaver present 0..1 */ night: { value: new THREE.Vector2() }, /** harbour family, storm, eye */ port: { value: new THREE.Vector3() }, /** the Foundry's family */ lava: { value: 0 }, /** the Hive's family, the light set free */ nest: { value: new THREE.Vector2() }, /** size of the opening, fury, angle of the ring */ ring: { value: new THREE.Vector3(1, 0, 0) }, /** cloud sea: cards, metres between them */ sea: { value: new THREE.Vector2(SEA.n, SEA.len / SEA.n) },
    planet: { value: blank() }, hive: { value: blank() }, clouds: { value: blank() }, ruins: { value: blank() }, port_sea: { value: blank() }, port_sky: { value: blank() },
  };
  private dome: THREE.Mesh; private veil: THREE.Mesh; private puffs: THREE.Mesh; private embers: THREE.Points; private sea: THREE.Mesh; private sheet: THREE.Mesh; private simple = false;
  /** The Foundry's lake, fires and smoke. */ readonly forge: Forge; /** The Hive's abyss, its Great Turbine and the last morning. */ readonly nest: Nest;

  constructor(r: THREE.WebGLRenderer) {
    const U = this.u, load = async (n: 'planet' | 'hive' | 'clouds' | 'ruins' | 'port_sea' | 'port_sky') => {
      try { const t = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/${n}.webp`); t.colorSpace = n === 'planet' || n === 'hive' ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (n.startsWith('port')) t.premultiplyAlpha = true; t.anisotropy = 4; r.initTexture(t); U[n].value = t; }
      catch (e) { console.warn('sky texture', n, e); }
    };
    this.ready = Promise.all([load('planet'), load('hive'), load('clouds'), load('ruins'), load('port_sea'), load('port_sky')]).then(() => {});

    this.dome = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=vec4(p.xy,p.w*.999999,p.w); }`,
      fragmentShader: /* glsl */`varying vec3 vD; uniform vec3 zenith,mid,low,horizon,cloud,mistLit,mistDark,sunC,sunDir; uniform float time,aspect; uniform vec4 k,moonP; uniform vec3 halo; uniform vec2 night,nest; uniform vec3 port,ring; uniform sampler2D noise,planet,hive,clouds,ruins,port_sea,port_sky; ${HAZE}
        float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float box(vec2 u){ vec2 a=step(vec2(0.),u)*step(u,vec2(1.)); return a.x*a.y; }
        float card(vec2 q, vec2 c, vec2 s, vec2 cell){ vec2 u=(q-c)/s+.5; return texture2D(clouds,(clamp(u,0.,1.)+cell)*.5).r*box(u); }
        vec3 moon(vec3 c, vec2 q, vec2 o, float r, float seed){ vec2 p=(q-o)/r; float d2=dot(p,p); if(d2>1.3) return c; vec3 n=vec3(p,sqrt(max(0.,1.-d2)));
          float cr=texture2D(noise,p*(.17-.05*n.z)+seed).g, l=smoothstep(-.45,.95,dot(n,normalize(vec3(.45,-.35,.75))));
          vec3 m=mix(mix(zenith,vec3(.16,.17,.30),.6),vec3(.56,.47,.50),l)*(.50+.62*smoothstep(.42,.86,cr)); return mix(c,m,(1.-smoothstep(.94,1.04,sqrt(d2)))*.94); }
        // ruins.webp, grey: skyline over the top half (3:1), below it the Weaver, her web, the moon's face
        float cell(vec2 u, vec2 o, vec2 s, vec2 gx, vec2 gy){ return box(u)*textureGrad(ruins,o+clamp(u,.004,.996)*s,gx*s,gy*s).r; }
        // harbour: every picture gives [light 0..1, alpha]
        vec2 pic(sampler2D t, vec2 u, vec2 o, vec2 s, vec2 gx, vec2 gy){ vec4 a=textureGrad(t,o+clamp(u,.004,.996)*s,gx*s,gy*s); return vec2(a.r/max(a.a,.02),a.a); }
        vec2 isle(vec2 q, vec2 c, float h, float cell){ vec2 s=vec2(2.,1.)*h, u=(q-c)/s+.5; return pic(port_sea,u,vec2(cell*.5,0.),vec2(.5,1./3.),dFdx(q)/s,dFdy(q)/s)*vec2(1.,box(u)); }
        vec3 bank(vec3 c, vec3 hz, vec2 q, float y, float h, float off, float air){ vec2 u=vec2(q.x/(h*2.)+off,(q.y-y)/h); float id=floor(u.x), r=hash(vec2(id,off*7.+1.)); if(u.y>1.) return c;
          vec2 a=pic(port_sea,vec2(fract(u.x),max(u.y,.18)),vec2(step(.5,fract(r*2.)),1.+step(.5,r))*vec2(.5,1./3.),vec2(.5,1./3.),dFdx(q)/vec2(h*2.,h),dFdy(q)/vec2(h*2.,h)); a.x=mix(.62,a.x,smoothstep(.17,.36,u.y)); a.y=max(a.y,smoothstep(.24,.14,u.y));
          return mix(c,mix(mix(mistDark,mistLit,smoothstep(.30,.95,a.x)),hz,air),a.y); }
        // one storm cloud lights up from inside for a couple of seconds, now here, now there
        float spark(vec2 q, float hw, float seed){ float t=time/7.+seed, n=floor(t), f=fract(t), r=hash(vec2(n,seed*9.+2.)), s=hash(vec2(seed+3.,n)); vec2 p=vec2((fract(r*7.)<.5?-1.:1.)*hw*(.62+.3*s),.03+.26*r); p=(q-p)/(.075+.045*hw);
          return smoothstep(0.,.14,f)*(1.-smoothstep(.14,.5,f))*step(.45,s)*exp(-dot(p,p)*1.6); }
        void main(){
          float air=smoothstep(.5,1.,port.x), day=(1.-smoothstep(0.,.5,night.x))*(1.-smoothstep(0.,.5,port.x)), nite=smoothstep(.5,1.,night.x); // one family leaves before the other enters
          vec3 d=normalize(vD); float e=d.y, ahead=step(d.z,0.);
          float az=pow(max(dot(normalize(d.xz),${SUN_H}),0.),2.5);
          vec3 hz=hazeAt(d.xz), c=mix(mix(low,horizon,.3),horizon,az);
          float wob=(texture2D(noise,vec2(abs(atan(d.x,-d.z))*.35,.3+e*.5)).r-.5)*.05; float h=e+wob*smoothstep(0.,.1,e);
          c=mix(c,low,smoothstep(-.01,.105,h)); c=mix(c,mid,smoothstep(.07,.20,h)); c=mix(c,zenith,smoothstep(.16,.38,h));
          float s=max(dot(d,sunDir),0.); c+=sunC*(pow(s,26.)*.20+pow(s,220.)*.30)*(.35+.65*k.x)*(1.-k.w)*max(day,air*(.55-.3*port.y));
          float disc=smoothstep(.99885+.0006*port.x,.99905+.0005*port.x,s); c=mix(c,mix(vec3(1.25,1.02,.52),vec3(1.06,.94,.76),port.x),disc*k.x);
          // cards live on a plane one unit ahead; the half of the sky behind the camera repeats them, without sun and hive
          vec2 q=vec2(d.x,d.y*1.)/max(abs(d.z),.02); if(ahead<.5) q.x=-q.x; float sx=clamp(aspect/1.35,.42,1.), sz=mix(.45,1.,sx);
          vec2 g=q*46.; vec2 id=floor(g); float rs=hash(id); vec2 sp=(fract(g)-.5)-(vec2(hash(id+7.),hash(id+3.))-.5)*.7;
          c+=vec3(.75,.9,1.)*step(.86,rs)*smoothstep(.075,.0,length(sp))*(.55+.45*sin(time*1.7+rs*90.))*smoothstep(.12,.3,e)*k.z*1.1*(.4+rs);
          c+=vec3(.05,.62,.58)*k.w*ahead*(exp(-dot((q-vec2(0.,.17))*vec2(1.7,2.6),(q-vec2(0.,.17))*vec2(1.7,2.6))*3.2)*.95);
          if(day>0.){ vec3 c0=c;
          c=moon(c,q,vec2(-.274*sx,.292),.037*sz,.1); c=moon(c,q,vec2(-.274*sx+.062*sz,.292-.012*sz),.0135*sz,.6);
          { vec2 u=(q-vec2(.475*sx,.250))/(vec2(.54,.31)*sz)+.5, ux=dFdx(u), uy=dFdy(u); if(box(u)>0.){ vec4 t=textureGrad(planet,u,ux,uy); float dark=smoothstep(.02,.26,dot(t.rgb,vec3(.4,.5,.1)));
              float lum=dot(t.rgb,vec3(.4,.5,.1)); vec3 pc=mix(t.rgb,vec3(lum)*vec3(1.35,.92,.80),.5); c=mix(c,pc*.86,t.a*mix(.16,.66,dark)); } }
          if(day<1.||nest.x>0.) c=mix(c0,c,day*(1.-.8*nest.x*(1.-.4*nest.y))); }
          if(nest.x>0.&&ahead>.5){ vec2 o=q-vec2(0.,.15+.11*nest.y); float r=length(o*vec2(1.,1.08)), a=atan(o.y,o.x), shut=1.-nest.y; // the stolen light drifts in toward the Great Turbine
            float sw=texture2D(noise,vec2(a*.4775+log(r+.02)*.55+time*.004,log(r+.02)*.32+time*.012)).g, fil=smoothstep(.62,.93,sw)*smoothstep(1.15,.18,r)*smoothstep(-.02,.10,q.y);
            c+=nest.x*(vec3(.02,.30,.31)*exp(-r*r*7.)*(.85*shut+.25)+vec3(.02,.26,.27)*fil*(.65*shut+.18)*(1.-.75*k.w)+vec3(.04,.62,.57)*k.w*exp(-dot(o*vec2(1.,1.25),o*vec2(1.,1.25))*7.));
            for(int i=0;i<4;i++){ float f=float(i), R=1.02+.46*f*(1.+.25*sx)-.16*(1.-sx); vec2 p=(q-vec2(0.,-.20))/vec2(.60*R*mix(.62,1.,sx),.62*R); float d=length(p), th=(.050+.030*f)*smoothstep(.02,.95,abs(p.x))*(1.+.18*sin(p.y*17.+f*2.)), e=smoothstep(th,th-.012,abs(d-1.))*step(0.,q.y+.05); // the ribs of the Hive, one behind the other, open at the top
              vec3 rib=mix(mix(vec3(.085,.030,.085),vec3(.02,.24,.27),smoothstep(-.2,-1.,(d-1.)/th)*.8),hz,.30+.42*(1.-f/3.)*(1.-smoothstep(.0,.5,q.y))); c=mix(c,rib,e*nest.x*(.80-.10*(3.-f))*smoothstep(1.,.35,nest.y)); } }
          if(nite>0.){ float R=moonP.z*mix(.62,1.,sx); vec2 p=(q-vec2(moonP.x*sx,moonP.y))/R, px=dFdx(p), py=dFdy(p); float r=length(p), aa=length(px)+1e-4;
            c+=halo*(exp(-max(r-1.,0.)*2.6)*.30+exp(-max(r-1.,0.)*.75)*.16)*moonP.w*nite*ahead;
            float on=(1.-smoothstep(1.-aa,1.+aa,r))*nite*ahead;
            if(on>0.){ float a=cell(p*.5+.5,vec2(2./3.,0.),vec2(1./3.,.5),px*.5,py*.5); vec3 m=mix(vec3(.56,.52,.47),vec3(.93,.86,.71),smoothstep(.66,.93,a)); c=mix(c,m,on*moonP.w); }
            if(ahead>.5&&r<3.){ // the web: dark across the moon, pale silk against the sky
              vec2 u=p/3.3+.5; float w=cell(u,vec2(1./3.,0.),vec2(1./3.,.5),px/3.3,py/3.3); c=mix(c,mix(mix(mid,vec3(.60,.55,.68),.42),vec3(.24,.19,.30),on),w*mix(.5,.62,on)*nite);
              float S=.85+1.05*k.y; vec2 o=vec2(0.,(1.-night.y)*-2.6+.02*sin(time*.6)); u=(p-o)/S+.5; float b=cell(u,vec2(0.),vec2(1./3.,.5),px/S,py/S);
              c=mix(c,mix(vec3(.050,.022,.075),hz,.16*(1.-k.y)),smoothstep(.05,.9,b)*nite*smoothstep(0.,.35,night.y));
              vec2 ey=u-vec2(.5,.375); ey.x=abs(ey.x)-.036; c+=vec3(1.3,.10,.75)*exp(-dot(ey,ey)*9000.)*nite*smoothstep(.3,.8,night.y)*smoothstep(.2,.6,k.y)*(.8+.2*sin(time*1.9)); } }
          float dr=time*.0011; float cl=card(q,vec2(-.02+dr,.215),vec2(.42,.055),vec2(0.,0.))*.8+card(q,vec2(.20+dr*.7,.165),vec2(.36,.045),vec2(1.,0.))+card(q,vec2(-.52+dr*.8,.175),vec2(.55,.07),vec2(0.,1.))*.8
            +card(q,vec2(.70+dr*.5,.115),vec2(.5,.05),vec2(1.,1.))*.8+card(q,vec2(-.22+dr*.6,.118),vec2(.34,.035),vec2(1.,0.))*.7;
          cl*=1.-port.x;
          float hw=clamp(aspect*.69,.385,1.05); // half the width of the view, on the card plane
          if(air>0.){ vec3 c0=c;
            if(port.y<1.){ vec2 a=isle(q,vec2(-.40*sx,.205+.003*sin(time*.21)),.135*sz,0.); c=mix(c,mix(mix(mistDark,mistLit,a.x),mix(hz,mid,.35),.62),a.y*.9);
              a=isle(q,vec2(.03*sx,.150+.002*sin(time*.27+2.)),.055*sz,1.); c=mix(c,mix(mix(mistDark,mistLit,a.x),hz,.72),a.y*.9); a=isle(q,vec2(.56*sx,.185+.003*sin(time*.18+4.)),.075*sz,1.); c=mix(c,mix(mix(mistDark,mistLit,a.x),mix(hz,mid,.2),.70),a.y*.9);
              float ci=card(q,vec2(.12+dr,.300),vec2(.62,.075),vec2(0.,1.))*.8+card(q,vec2(-.42+dr*.8,.335),vec2(.70,.08),vec2(1.,1.))*.7+card(q,vec2(.62+dr*.6,.255),vec2(.6,.06),vec2(1.,0.))*.8+card(q,vec2(-.20+dr*.7,.235),vec2(.40,.035),vec2(0.,0.))*.6; c=mix(c,cloud,min(.7,ci*.62)); }
            if(port.y>0.){ float wide=smoothstep(.385,1.05,hw), S=mix(1.10,1.42,wide)*(1.+.6*(1.-port.z))*ring.x, an=ring.z, cs=cos(an), sn=sin(an); mat2 R=mat2(cs,sn,-sn,cs); vec2 o=q-vec2(0.,mix(.050,.095,wide)); float r=length(o)/S;
              c=mix(c,mix(halo,cloud,.75*texture2D(noise,q*.7+time*.001).g),port.z*smoothstep(.0,.08,q.y)); // no clear sky outside the ring
              float far=1.-port.y, fl=spark(q,hw,0.)+spark(q,hw,.43); if(ring.y>0.) fl=(fl+ring.y*(spark(q,hw,.21)+spark(q,hw,.66)+spark(q,hw,.85)))*(1.-.35*ring.y); vec2 W=vec2(mix(.30,.66,wide),mix(.50,.74,wide));
              for(int i=0;i<4;i++){ float back=i<2?1.:0., sd=mod(float(i),2.)<.5?1.:-1.; vec2 s=W*(back>.5?(sd>0.?vec2(.86,1.55):vec2(.80,1.75)):(sd>0.?vec2(1.):vec2(.90,1.26))); // far pair first, then the near one
                vec2 u=vec2(q.x*sd+hw*mix(1.04,.80,back)+far*W.x*mix(1.1,.8,back)+.008*sin(time*.13+float(i)*2.),q.y+mix(.13,.10,back)-.012*float(i))/s; if(u.x>1.||u.y<0.||u.y>1.) continue;
                vec2 a=pic(port_sky,u,vec2(0.),vec2(.3798,.992),dFdx(q)*sd/s,dFdy(q)/s); vec3 b=mix(halo,cloud,smoothstep(.12,.92,a.x))+${GLOW}*fl*(.35+a.x)*.55; b=mix(b,hz,mix(.10,.42,back)+.35*smoothstep(.35,.0,u.y)); c=mix(c,b,a.y*smoothstep(0.,.3,port.y)); }
              if(port.z>0.){
                vec3 op=mix(horizon,mix(mid,vec3(.48,.60,.61),.4),smoothstep(-.09,.13,o.y/S)); op+=.07*card(q,vec2(-.06+dr*2.,.15),vec2(.5,.09),vec2(1.,0.))+.07*card(q,vec2(.14+dr*2.,.055),vec2(.42,.06),vec2(0.,1.)); c=mix(c,op,port.z*smoothstep(.34,.27,r)); // the open circle, pale behind her
                vec2 u=R*o/S+.5; float rr=r+(texture2D(noise,o*.6+time*.002).r-.5)*.07+(texture2D(noise,u*1.7).r-.5)*.045;
                if(box(u)>0.){ vec2 a=pic(port_sky,u,vec2(.3894,.0078),vec2(.6058,.984),R*dFdx(q)/S,R*dFdy(q)/S); a.y*=smoothstep(.205,.265,rr);
                  vec3 b=mix(halo,cloud,smoothstep(.12,.80,a.x)); b=mix(b,mix(cloud,horizon,.45),smoothstep(.62,1.,a.x)*smoothstep(.32,.22,rr))+${GLOW}*fl*(.35+a.x)*.55; b=mix(b,hz,.10+.3*smoothstep(.10,-.05,q.y)); c=mix(c,b,a.y*smoothstep(0.,.6,port.z)); } } }
            c=mix(c0,c,air); }
          c=mix(c,cloud+sunC*.12*az,min(.8,cl*.85));
          // hive: grows out of the haze with the threat
          float th=k.y; if(day>0.){ float W=.14+.92*th; vec2 u=(q-vec2(0.,-.055))/vec2(W,W*.4125)+vec2(.5,0.), ux=dFdx(u), uy=dFdy(u); if(th>.01&&ahead>.5&&box(u)>0.){ vec4 t=textureGrad(hive,u,ux,uy);
              float hot=smoothstep(.10,.40,t.r-t.g*1.6)*smoothstep(.3,.6,t.b); vec3 body=mix(t.rgb*vec3(.62,.42,.95),hz,mix(.42,.22,th)); body=mix(body,hz,smoothstep(.42,.0,u.y)*.75);
              body+=vec3(1.5,.10,.85)*hot*(.75+.25*sin(time*1.9))*(.6+.8*th); c=mix(c,body,t.a*smoothstep(0.,.14,th)*.94*day);
              vec2 hp=(q-vec2(0.,-.055+W*.4125*.70))/W; c+=vec3(1.,.08,.45)*exp(-dot(hp,hp)*900.)*(.30+.10*sin(time*1.9))*th*day; // her eyes
               } }
          // broken skyline: one card, repeated so it closes the whole horizon
          if(nite>0.&&abs(q.x)<2.2){ vec2 s=vec2(1.08,.30)*mix(.7,1.,sx), u=(q-vec2(0.,-.045))/s+vec2(.5,0.), ux=dFdx(u)*vec2(1.,.5), uy=dFdy(u)*vec2(1.,.5);
            if(u.y<1.){ float b=textureGrad(ruins,vec2(fract(u.x),.504+clamp(u.y,0.,.985)*.496),ux,uy).r*smoothstep(2.2,1.5,abs(q.x));
              vec3 body=mix(zenith,hz,.26+.55*smoothstep(.55,.05,u.y)); c=mix(c,body,b*nite*.94); } }
          c=mix(c,hz,smoothstep(.035,-.045,e)*.92); c=mix(c,mix(mistDark,mistLit,.45),smoothstep(-.09,-.2,e));
          if(air>0.){ vec3 c0=c; float w=time*.0016; // the cloud sea goes on to the horizon
            c=bank(c,hz,q,-.055,.075,w*.5,.74); c=bank(c,hz,q,-.070,.080,.55+w*.6,.64); c=bank(c,hz,q,-.092,.090,.2+w*.8,.54); c=bank(c,hz,q,-.118,.100,.75+w,.44); c=mix(c0,c,air); }
          gl_FragColor=vec4(c,1.); }`,
    }));
    this.dome.renderOrder = 50; this.dome.frustumCulled = false; // last of the opaque objects, so hidden sky costs nothing

    // mist: a rolling opaque sheet, a torn veil above it, and soft puffs drifting past the pedestals
    const disc = polar(4, 330, 46, 96);
    const MIST = /* glsl */`uniform sampler2D noise; uniform float time,scroll;
      float roll(vec2 p){ return texture2D(noise,p*.0115+time*.0012).g*.62+texture2D(noise,p.yx*.031-time*.002).g*.28+texture2D(noise,p*.0047).r*.25; }`;
    const sheetV = (y: number, amp: number, sinks = false) => `${BEND_PARS} ${MIST} varying vec3 vW; uniform float lava; uniform vec2 nest; void main(){ vec3 w=position+vec3(cameraPosition.x,0.,cameraPosition.z); w.y=${y.toFixed(2)}+(roll(vec2(w.x,w.z-scroll))-.6)*${amp.toFixed(2)}${sinks ? '-(lava+nest.x)*5.' : ''}; vW=w; vec4 mvPosition=viewMatrix*vec4(w,1.); ${BEND_APPLY} gl_Position=projectionMatrix*mvPosition; }`;
    const sheet = this.sheet = new THREE.Mesh(disc, new THREE.ShaderMaterial({ uniforms: U, fog: false, vertexShader: sheetV(-9.2, 5.5, true), fragmentShader: /* glsl */`varying vec3 vW; uniform vec3 mistLit,mistDark,sunC; uniform float fogFar; ${MIST} ${HAZE}
      void main(){ vec2 p=vec2(vW.x,vW.z-scroll), v=vW.xz-cameraPosition.xz; float d=length(v);
        float n=roll(p), g=n-roll(p+vec2(.75,-2.2)), f=texture2D(noise,p*.085+time*.004).g-.6;
        float lit=clamp((n-.62)*1.3+.40+g*1.7*smoothstep(70.,12.,d)+f*.42*smoothstep(120.,20.,d),0.,1.); vec3 c=mix(mistDark,mistLit,smoothstep(.05,.95,lit));
        float az=pow(max(dot(v/d,${SUN_H}),0.),6.); c+=sunC*pow(lit,3.)*az*.12;
        c=mix(c,hazeAt(v),smoothstep(35.,fogFar*.95,d)*.93); gl_FragColor=vec4(c,1.); }` }));
    sheet.renderOrder = 49;
    this.veil = new THREE.Mesh(disc, new THREE.ShaderMaterial({ uniforms: U, fog: false, transparent: true, depthWrite: false, vertexShader: sheetV(-5.6, 2.2), fragmentShader: /* glsl */`varying vec3 vW; uniform vec3 mistLit,mistDark,sunC; uniform vec3 port; uniform vec2 nest; uniform float fogFar; ${MIST} ${HAZE}
      void main(){ vec2 p=vec2(vW.x+time*.7,vW.z-scroll+time*.35), v=vW.xz-cameraPosition.xz; float d=length(v);
        float n=texture2D(noise,p*.0165).r*.62+texture2D(noise,p.yx*.043+time*.003).g*.38; float a=smoothstep(.47,.74,n)*.62*smoothstep(9.,24.,d)*smoothstep(230.,120.,d)*(1.-port.x)*(1.-.72*nest.x);
        vec3 c=mix(mix(mistDark,mistLit,.55+n*.5),hazeAt(v),smoothstep(30.,fogFar*.9,d)*.85); gl_FragColor=vec4(c,a); }` }));
    this.veil.renderOrder = -9;

    const M = 88, ig = new THREE.InstancedBufferGeometry(); const base = new THREE.PlaneGeometry(1, 1); ig.index = base.index; ig.attributes.position = base.attributes.position; ig.attributes.uv = base.attributes.uv; ig.instanceCount = M;
    let sd = 77; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const a = new Float32Array(M * 4), b = new Float32Array(M * 2);
    for (let i = 0; i < M; i++) { const far = rnd(); a.set([(i % 2 ? 1 : -1) * (11 + far * 40), -7.0 + rnd() * 2.4 + far * 0.8, i / M * 280, 11 + far * 14 + rnd() * 5], i * 4); b.set([rnd(), 0.5 + rnd() * 0.35], i * 2); }
    ig.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); ig.setAttribute('b', new THREE.InstancedBufferAttribute(b, 2));
    this.puffs = new THREE.Mesh(ig, new THREE.ShaderMaterial({ uniforms: U, fog: false, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`${BEND_PARS} attribute vec4 a; attribute vec2 b; uniform float time,scroll; varying vec2 vUv; varying vec4 vI; varying vec3 vW;
        void main(){ float z=mod(a.z+scroll,280.)-140.; vec3 w=vec3(a.x+sin(time*.11+b.x*40.)*2.5,a.y+sin(time*.23+b.x*20.)*.35,z); vec4 mvPosition=viewMatrix*vec4(w,1.); vW=w; ${BEND_APPLY}
          float d=-mvPosition.z; mvPosition.xy+=position.xy*a.w*vec2(1.,.46); vUv=uv; vI=vec4(b,smoothstep(7.,22.,d)*smoothstep(135.,95.,abs(z)),d); gl_Position=projectionMatrix*mvPosition; }`,
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec4 vI; varying vec3 vW; uniform sampler2D noise; uniform float time,fogFar; uniform vec3 mistLit,mistDark,port; uniform vec2 night,nest; ${HAZE}
        void main(){ vec2 p=vUv*2.-1.; float n=texture2D(noise,vUv*vec2(.42,.22)+vI.x*7.+time*.004).g; float r=1.-smoothstep(.15,1.,length(p*vec2(1.,1.08))+(.62-n)*1.1); r*=smoothstep(1.,.62,length(p)); float al=r*vI.y*vI.z*1.35*mix(1.,smoothstep(1.,.15,length(p)),night.x)*(1.-port.x)*(1.-.62*nest.x); if(al<.004) discard;
          vec3 c=mix(mistDark,mistLit,clamp(.05+vUv.y*1.25+(n-.62)*1.5,0.,1.45)); c=mix(c,hazeAt(vW.xz-cameraPosition.xz),smoothstep(25.,fogFar*.9,vI.w)*.85); gl_FragColor=vec4(c,al); }` }));
    this.puffs.renderOrder = -8;

    // Sea of clouds: painted banks standing one behind the other. Slot 0 is always the farthest, so they are drawn back to front without sorting:
    // as you run, a bank moves on to the next slot and takes its number, which decides its shape and place, along.
    const sg = new THREE.InstancedBufferGeometry(); sg.index = base.index; sg.attributes.position = base.attributes.position; sg.attributes.uv = base.attributes.uv; sg.instanceCount = SEA.n;
    sg.setAttribute('slot', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SEA.n }, (_, i) => i), 1));
    this.sea = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: U, fog: false, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`${BEND_PARS} attribute float slot; uniform float time,scroll; uniform vec2 sea; uniform vec3 port,ring; varying vec2 vUv,vL; varying vec4 vI; varying vec3 vW;
        float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
        void main(){ float id=mod(slot-floor(scroll/sea.y),977.), z=12.-(sea.x-slot)*sea.y+mod(scroll,sea.y), a=h1(id), b=h1(id+.37), c=h1(id+.71), far=pow(a,1.35), side=mod(id,2.)<.5?-1.:1.;
          float w=13.+13.*far+7.*b, d0=smoothstep(30.,150.,-z); vec3 p=vec3(side*(9.5+w*.12+far*(62.+70.*d0))+sin(time*.07+b*40.)*2.2,-9.4+1.9*c+3.4*far+sin(time*.17+c*20.)*.3,z); vW=p; vec4 mvPosition=viewMatrix*vec4(p,1.); ${BEND_APPLY}
          float d=-mvPosition.z; mvPosition.xy+=vec2(position.x,position.y+.5)*vec2(w,w*.54); vUv=vec2(b<.5?uv.x:1.-uv.x,uv.y); vL=vec2(uv.x-.5,uv.y); vI=vec4(vec2(floor(c*1.999),1.+floor(fract(c*7.)*1.999))*vec2(.5,1./3.),smoothstep(6.,20.,d)*smoothstep(12.-sea.x*sea.y,40.-sea.x*sea.y,z),d);
          float t=time/6.+a*5., n=floor(t), f=fract(t); vW.y=port.y*(1.-.4*ring.y)*step(.90-.10*ring.y,h1(id+n*3.1))*smoothstep(0.,.16,f)*(1.-smoothstep(.16,.6,f)); gl_Position=projectionMatrix*mvPosition; }`,
      fragmentShader: /* glsl */`varying vec2 vUv,vL; varying vec4 vI; varying vec3 vW; uniform sampler2D port_sea; uniform float fogFar; uniform vec3 mistLit,mistDark,sunC,port; ${HAZE}
        void main(){ vec4 t=texture2D(port_sea,vI.xy+vUv*vec2(.5,1./3.)); float al=t.a*vI.z*smoothstep(.5,1.,port.x); if(al<.004) discard; float l=t.r/max(t.a,.02); vec2 v=vW.xz-cameraPosition.xz;
          float lit=smoothstep(.34,.96,l)*(.34+.66*smoothstep(.12,.75,vUv.y)), az=pow(max(dot(normalize(v),${SUN_H}),0.),5.); vec3 c=mix(mistDark,mistLit,lit); c+=sunC*lit*lit*(.03+.10*az)*(1.-.7*port.y);
          c+=${GLOW}*vW.y*exp(-dot(vL-vec2(0.,.35),vL-vec2(0.,.35))*14.)*(.3+l)*.7;
          c=mix(c,hazeAt(v),smoothstep(28.,fogFar*.95,vI.w)*.80); gl_FragColor=vec4(c,al); }` }));
    this.sea.renderOrder = -8;

    const E = 110, eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: E * 3 }, rnd), 3));
    this.embers = new THREE.Points(eg, new THREE.ShaderMaterial({ uniforms: U, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`uniform float time,scroll,px,embers; uniform vec3 port; varying float vA; varying float vP; void main(){ vP=port.x; vec3 r=position; float t=time*(.35+r.x*.4)+r.y*30.; vec3 w=vec3((r.x-.5)*46.+sin(t*.9+r.z*30.)*1.6,mod(r.y*15.+time*(.5+r.z*.9),15.)-2.,mod(r.z*70.+scroll*.6,70.)-62.); if(port.x>.5) w.x+=sign(r.x-.5)*6.; // over the clouds they keep clear of the lanes
          vec4 m=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(px*(.05+.07*r.y)/max(1.,-m.z),1.5,px*.012); gl_PointSize*=1.+.8*step(.5,port.x); vA=embers*(.45+.55*sin(t*5.+r.x*40.))*smoothstep(-2.,1.,w.y)*smoothstep(13.,9.,w.y)*smoothstep(3.,9.,-m.z); }`,
      fragmentShader: `varying float vA; varying float vP; uniform vec2 nest; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(mix(mix(vec3(2.1,.85,.22),vec3(1.5,.42,.40),step(.5,vP)),mix(vec3(.25,1.6,1.45),vec3(2.0,1.3,.5),nest.y),nest.x)*smoothstep(.5,.1,d)*max(0.,vA),1.); }` }));
    for (const m of [this.dome, sheet, this.veil, this.puffs, this.sea, this.embers]) { m.frustumCulled = false; this.group.add(m); }
    this.forge = new Forge(U); this.group.add(this.forge.root);
    this.nest = new Nest(U); this.group.add(this.nest.root);
  }
  /** `simple` (low quality) drops the veil and the puffs, and thins out the sea of clouds. */
  setSimple(simple: boolean) { this.simple = simple; const n = simple ? 100 : SEA.n; this.u.sea.value.set(n, SEA.len / n); (this.sea.geometry as THREE.InstancedBufferGeometry).instanceCount = n; this.show(); }
  private show() { const p = this.u.port.value.x; this.veil.visible = this.puffs.visible = !this.simple && p < 1; this.sea.visible = p > 0.5; const l = this.u.lava.value, h = this.u.nest.value.x; this.sheet.visible = l < 1 && h < 1; /* the lake has taken its place */ this.forge.show(l, this.simple); this.nest.show(h, this.simple); }
  resize(aspect: number, pixels: number) { this.u.aspect.value = aspect; this.u.px.value = pixels; }
  apply(m: MoodState, threat: number) {
    const u = this.u, c = m.c, n = m.n;
    for (const i of ['zenith', 'mid', 'low', 'horizon', 'cloud', 'mistLit', 'mistDark'] as const) u[i].value.copy(c[i]);
    u.moonP.value.set(n.moonX, n.moonY, n.moonR, n.moonI); u.halo.value.copy(c.halo); u.night.value.set(n.night, n.weaver); u.port.value.set(n.port, n.storm, n.eye); u.ring.value.x = n.open; u.ring.value.y = n.fury; u.lava.value = n.lava; u.nest.value.set(n.nest, n.free); this.show();
    u.uHaze.value.copy(c.haze); u.sunC.value.copy(c.sun); u.k.value.set(n.disc, threat, n.stars, n.aura); u.embers.value = n.embers; this.embers.visible = n.embers > 0.01; u.fogFar.value = n.fogFar;
    const g = c.horizon.clone().lerp(c.haze, 0.25); glowU.x = g.r; glowU.y = g.g; glowU.z = g.b; glowU.w = 0.85;
    const f = c.mistDark.clone().lerp(c.mistLit, 0.42); mistU.x = f.r; mistU.y = f.g; mistU.z = f.b;
  }
  update(time: number, scroll: number) { const g = this.u.ring.value; g.z += Math.max(0, time - this.u.time.value) * (0.012 + 0.045 * g.y); this.u.time.value = time; this.u.scroll.value = scroll; this.forge.update(scroll); this.nest.update(scroll); this.nest.tick(time); }
}
function blank() { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t as THREE.Texture; }
/** Flat ring grid, dense near the middle, facing up. */
function polar(r0: number, r1: number, rings: number, segs: number) {
  const p: number[] = [], ix: number[] = [];
  for (let i = 0; i <= rings; i++) { const r = r0 * (r1 / r0) ** (i / rings); for (let j = 0; j < segs; j++) { const a = (j + (i % 2) * 0.5) / segs * Math.PI * 2; p.push(Math.sin(a) * r, 0, Math.cos(a) * r); } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const k = (j + 1) % segs, o = i * segs, q = o + segs; if (i % 2) ix.push(o + j, q + j, q + k, o + j, q + k, o + k); else ix.push(o + j, q + j, o + k, o + k, q + j, q + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
