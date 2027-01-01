import * as THREE from 'three';
import { bend } from './bend.ts';
import { LANE_W } from '../contracts.ts';

/** A pit the Shadows have eaten into the road, full of shadow goo. Pools in neighbouring lanes flow into one another. */
const time = { value: 0 };
export const acidTime = (t: number) => { time.value = t; };
const DEEP = 3.5;
const PARS = /* glsl */`
uniform float uT; uniform vec2 uJoin; varying vec2 vP; varying float vX;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
/** Below zero inside the pit. A side that has a neighbour has no edge. */
float pit(vec2 p) {
  float x = abs(p.x) * (p.x < 0. ? 1. - uJoin.x : 1. - uJoin.y); float w = vn(vec2(vX * 1.7 + 9., p.y * 1.7)) * .34 + vn(vec2(vX * 5., p.y * 5. + 3.)) * .1;
  vec2 q = vec2(x, abs(p.y)) - vec2(.42, .75); return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .84 + w;
}
/** Bubbles that swell and burst: brightness of the skin. */
float bub(vec2 p, float k) { vec2 g = p * k, i = floor(g), f = fract(g) - .5; float r = h21(i + k), a = fract(uT * (.35 + r * .5) + r * 7.); vec2 o = (vec2(h21(i + 1.3), h21(i + 7.1)) - .5) * .45; float R = .08 + a * .26, d = length(f - o); return (smoothstep(.055, .0, abs(d - R)) + smoothstep(.07, 0., length(f - o + R * .4)) * .8) * step(.45, r) * smoothstep(1., .88, a); }`;

function surface(l: number, r: number) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => {
    s.uniforms.uBend = bend; s.uniforms.uT = time; s.uniforms.uJoin = { value: new THREE.Vector2(l, r) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; varying float vX;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz; vX = (modelMatrix * vec4(position, 1.)).x;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', /* glsl */`
        float d = pit(vP), lip = pit(vP - vec2(0., .55)); // the liquid lies lower than the road, so the far wall of the pit shows
        float inside = smoothstep(.02, -.02, d), wet = inside * smoothstep(.03, -.03, lip);
        vec2 fl = vec2(vX, vP.y) + vec2(sin(uT * .7 + vP.y * 2.), cos(uT * .6 + vX * 2.)) * .12;
        float n = vn(fl * 2.2 + uT * .25) * .6 + vn(fl * 5. - uT * .35) * .4, foam = smoothstep(-.3, -.02, max(lip, d)), b = min(1., bub(fl, 1.7) + bub(fl + 3.7, 2.9) * .7);
        vec3 rim = mix(vec3(.10, .025, .13), vec3(.30, .07, .32), vn(vec2(vX, vP.y) * 7.)), wall = vec3(.035, .01, .05);
        vec3 liquid = mix(vec3(.10, .03, .24), vec3(.36, .14, .62), smoothstep(.25, .8, n)); liquid = mix(liquid, vec3(.95, .55, 1.), max(foam * .75, b * .85)); // a puddle of shadow, pink where it bubbles
        diffuseColor.rgb = mix(rim, mix(wall, liquid, wet), inside); diffuseColor.a = smoothstep(.26, .12, d + vn(vec2(vX, vP.y) * 6.) * .1);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * wet * .45 + vec3(.35, .12, .55) * inside * (1. - wet) * smoothstep(.3, 0., lip) * .5;');
  };
  m.customProgramCacheKey = () => 'acid'; return m;
}
/** `mask`: 1 = acid in the lane to the left, 2 = to the right. */
export function makeAcid(mask: number): THREE.Group {
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(LANE_W + (mask ? 0 : 0.3), DEEP, 8, 8).rotateX(-Math.PI / 2).translate(0, 0.045, 0);
  const s = new THREE.Mesh(geo, surface(mask & 1, mask >> 1)); s.receiveShadow = true; g.add(s);
  const skin = new THREE.MeshStandardMaterial({ color: '#b784ff', emissive: '#8a4ce0', emissiveIntensity: 0.55, roughness: 0.12, transparent: true, opacity: 0.86 }), dome = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const n of BUBBLES) { const b = new THREE.Mesh(dome, skin); b.name = n; g.add(b); } return g;
}
export const BUBBLES = ['bub0', 'bub1', 'bub2', 'bub3'];
const SPOT = [[-0.45, 0.35, 0.3], [0.4, 0.1, 0.36], [-0.1, -0.35, 0.26], [0.55, 0.62, 0.2]];
/** Bubbles swell out of the pool and burst, each in its own time. */
export function boil(parts: Record<string, THREE.Object3D | undefined>, t: number, seed: number) {
  for (let i = 0; i < 4; i++) { const b = parts[BUBBLES[i]]; if (!b) continue; const a = (t * (0.75 + i * 0.13) + seed * 0.37 + i * 0.29) % 1, [x, z, r] = SPOT[i], k = a < 0.85 ? Math.sqrt(a / 0.85) * r : Math.max(0.001, (1 - (a - 0.85) / 0.05) * r); b.position.set(x, 0.05, z); b.scale.set(k, k * (0.85 + 0.12 * Math.sin(t * 9 + i)), k); b.visible = a < 0.9; }
}
