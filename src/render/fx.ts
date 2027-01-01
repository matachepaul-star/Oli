import * as THREE from 'three';
import { rim } from './materials.ts';
import { BEND, PARS } from './vfx/glsl.ts';
import { Motes, type Ambient } from './vfx/motes.ts';
import { Shards } from './vfx/shards.ts';
import { SHAPE, Sprites } from './vfx/sprites.ts';

export type ImpactKind = 'bug' | 'machine' | 'hive' | 'shot' | 'boss' | 'gold';
type Pt = { x: number; y: number; z: number };
const R = (a: number, b: number) => a + Math.random() * (b - a);
const cache = new Map<string, THREE.Color>();
const C = (s: string) => { let c = cache.get(s); if (!c) cache.set(s, c = new THREE.Color(s)); return c; };
const pal = (...s: string[]) => s.map(C), pick = (a: THREE.Color[]) => a[Math.floor(Math.random() * a.length)];

/** One line per kind: how many of what. Counts are for power 1 and detail 1. */
interface Recipe { flash: THREE.Color; size: number; ring: THREE.Color; puff: THREE.Color[]; puffs: number; spark: THREE.Color[]; sparks: number; goo: number; plate: THREE.Color[]; plates: number; spikes: number }
const GOO = pal('#6b1fa8', '#8e2bc9', '#a836d8'), IVORY = pal('#f4e6cf', '#f4e6cf', '#d9962e', '#4a4e6a');
const KINDS: Record<ImpactKind, Recipe> = {
  // a shadow cloud bursts into violet smoke and pink-white sparkles, no goo
  bug:     { flash: C('#ff3dc8'), size: 0.95, ring: C('#ff3dc8'), puff: pal('#8a6cd0', '#4a3a7c'), puffs: 9, spark: pal('#ff9be6', '#fff0fb'), sparks: 14, goo: 0, plate: GOO, plates: 0, spikes: 0 },
  machine: { flash: C('#22e3dc'), size: 1.2, ring: C('#7df3ff'), puff: pal('#8d86a0', '#5c5874'), puffs: 6, spark: pal('#22e3dc', '#a8fff8', '#ffc52e'), sparks: 12, goo: 0, plate: IVORY, plates: 12, spikes: 0 },
  hive:    { flash: C('#ff3dc8'), size: 1.05, ring: C('#ff3dc8'), puff: pal('#6b1fa8', '#45187a'), puffs: 6, spark: pal('#ff3dc8', '#ffa8ea'), sparks: 10, goo: 5, plate: GOO, plates: 0, spikes: 10 },
  shot:    { flash: C('#7df3ff'), size: 1.0, ring: C('#7df3ff'), puff: [], puffs: 0, spark: pal('#7df3ff', '#ffffff', '#22e3dc'), sparks: 14, goo: 0, plate: [], plates: 0, spikes: 0 },
  boss:    { flash: C('#ff7ad8'), size: 2.4, ring: C('#ff3dc8'), puff: pal('#8e2bc9', '#5a1c92', '#c23bb0'), puffs: 10, spark: pal('#ffc52e', '#ff3dc8', '#7df3ff'), sparks: 26, goo: 14, plate: GOO, plates: 0, spikes: 12 },
  gold:    { flash: C('#ffc52e'), size: 1.1, ring: C('#ffc52e'), puff: pal('#e8b45a'), puffs: 2, spark: pal('#ffc52e', '#fff0b0'), sparks: 16, goo: 0, plate: pal('#ffc52e', '#d9962e'), plates: 4, spikes: 0 },
};

/** Pooled effects. Nothing here allocates per frame, adds lights or creates materials after construction. */
export class Fx {
  root = new THREE.Group();
  /** 0..1: particle counts, for weaker laptops. */
  detail = 1;
  /** Where picked-up gold flies to. Set it every frame to the hero's chest. */
  readonly hero: THREE.Vector3;
  private sprites: Sprites; private motes: Motes; private plates: Shards; private goo: Shards; private spikes: Shards;
  private arc: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private arcT = 9; private lineT = 0; private warm = 4;
  constructor(scene: THREE.Scene) {
    scene.add(this.root); this.motes = new Motes(this.root);
    const std = (o: THREE.MeshStandardMaterialParameters, c: string, k: number) => { const m = new THREE.MeshStandardMaterial(o); rim(m, c, k, 2.2); return m; };
    const plate = new THREE.CylinderGeometry(0.42, 0.55, 0.3, 5).rotateY(0.3), spike = new THREE.ConeGeometry(0.26, 1.3, 7, 3), sp = spike.attributes.position;
    for (let i = 0; i < sp.count; i++) { const y = sp.getY(i) / 1.3 + 0.5; sp.setX(i, sp.getX(i) + y * y * 0.32); } spike.computeVertexNormals(); // curved like the hive's thorns
    this.plates = new Shards(this.root, plate, std({ roughness: 0.42, flatShading: true }, '#8ff5ee', 0.25), 72, 26);
    this.goo = new Shards(this.root, new THREE.IcosahedronGeometry(0.5, 2), std({ roughness: 0.14, emissive: '#3a0a5c', emissiveIntensity: 0.5 }, '#ff5fd2', 0.9), 60, 24, true);
    this.spikes = new Shards(this.root, spike, std({ roughness: 0.25, emissive: '#2e0a4a', emissiveIntensity: 0.5 }, '#ff5fd2', 1), 44, 26);
    this.sprites = new Sprites(this.root); this.hero = this.sprites.target;
    this.arc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { f: { value: 1 } },
      vertexShader: `${PARS} varying vec2 vP; void main(){ vP=position.xy; vec4 mvPosition=modelViewMatrix*vec4(position,1.); ${BEND} gl_Position=projectionMatrix*mvPosition; }`,
      fragmentShader: `varying vec2 vP; uniform float f; void main(){
        float r=length(vP), th=atan(vP.y,vP.x)/3.14159; float head=mix(1.05,-.12,1.-(1.-f)*(1.-f)); // sweeps over the top, tail follows
        float q=(th-head)/mix(.35,.75,f), tail=(q>0.&&q<1.)?pow(1.-q,1.6)*smoothstep(0.,.04,q):0.;
        float w=.05+.2*tail, m=.78-w*.35; float b=(1.-smoothstep(w*.15,w,abs(r-m)))*tail*(1.-f*f), edge=smoothstep(.0,.09,r-m)*step(0.,1.-r);
        vec3 c=mix(vec3(.02,.8,.76),vec3(1.,.6,.08),edge); c=mix(c,vec3(1.5),smoothstep(.55,1.,b*tail)*.8); gl_FragColor=vec4(c*b*1.5,b*.55); }`,
    }));
    this.arc.frustumCulled = false; this.arc.renderOrder = 11; this.arc.name = 'fx-punch'; this.root.add(this.arc);
  }

  // ───────── layered impacts
  impact(kind: ImpactKind, pos: Pt, power = 1) {
    const k = KINDS[kind], s = this.sprites, { x, y, z } = pos, n = (c: number) => Math.round(c * (0.35 + 0.65 * this.detail) * Math.min(2, 0.4 + 0.6 * power)), big = Math.sqrt(power), far = kind === 'boss' ? 1.9 : 1;
    s.spawn(SHAPE.flash, x, y, z + 0.5, 0, 0, 0, 0.065, k.flash, 1.5, 0.5, k.size * Math.min(1.5, big), 0, 0, 0, 1, 1.25);
    s.spawn(SHAPE.ring, x, 0.07, z, 0, 0, 0, 0.42, k.ring, 1.1, 0.35, 0.5 * far, 0, 0, 0, 1, 4.6 * big, 0, 1);
    for (let i = n(k.puffs); i-- > 0;) { const a = R(0, 6.28), v = R(1.6, 4.2) * far; s.spawn(SHAPE.puff, x + Math.cos(a) * 0.3, y + R(-0.4, 0.2), z, Math.cos(a) * v, R(0.2, 1.8), Math.sin(a) * v - 5, R(0.32, 0.55), pick(k.puff), 1, 0.85, R(0.24, 0.42) * big * far, -1, 3.2, 0, 1, 2.1, R(-1, 1)); }
    for (let i = n(k.sparks); i-- > 0;) { const a = R(0, 6.28), v = R(8, 19) * far; s.spawn(SHAPE.streak, x, y, z, Math.cos(a) * v, Math.sin(a) * v * 0.75 + 3, -R(0, 14), R(0.18, 0.42), pick(k.spark), 1.7, 0.35, R(0.035, 0.065) * far, 14, 3.2, 0.022, 0.5); }
    for (let i = n(k.goo); i-- > 0;) { const b = this.goo.spawn(pick(GOO), R(0.6, 1.05)), q = R(0.12, 0.36) * big; this.fling(b, pos, 5.5 * far, q); b.s.set(q, q * R(0.9, 1.4), q); }
    for (let i = n(k.plates); i-- > 0;) { const b = this.plates.spawn(pick(k.plate), R(0.7, 1.15)), q = R(0.24, 0.62) * big; this.fling(b, pos, 6.5 * far, q * 0.35); b.s.set(q, q * R(0.6, 1.1), q * R(0.7, 1.1)); }
    for (let i = n(k.spikes); i-- > 0;) { const b = this.spikes.spawn(pick(GOO), R(0.6, 1.05)), q = R(0.32, 0.72) * big * (far > 1 ? 1.5 : 1); this.fling(b, pos, 6.5 * far, q * 0.3); b.s.setScalar(q); }
  }
  /** Outward, up and away from the camera, so pieces clear the view of what comes next. */
  private fling(b: ReturnType<Shards['spawn']>, p: Pt, v: number, rad: number) {
    const a = R(0, 6.28); b.p.set(p.x + R(-0.35, 0.35), p.y + R(-0.35, 0.35), p.z + R(-0.3, 0.3)); b.v.set(Math.cos(a) * v * R(0.4, 1.2), R(0.5, 1.35) * v, Math.sin(a) * v * 0.5 - 14); b.r.set(R(0, 6), R(0, 6), R(0, 6)); b.w.set(R(-13, 13), R(-13, 13), R(-9, 9)); b.rad = rad; b.fade = 0.25;
  }
  /** Turquoise and gold swoosh in front of the fist. hand: 1 sweeps left to right, -1 the other way. */
  punch(x: number, y: number, z: number, hand = 1) {
    this.arcT = 0; this.arc.position.set(x, y + 0.35, z + 0.2); this.arc.rotation.set(-0.95, 0, hand * -0.25); this.arc.scale.set(1.95 * (hand < 0 ? -1 : 1), 1.95, 1.95);
    for (let i = Math.round(3 + 3 * this.detail); i-- > 0;) this.sprites.spawn(SHAPE.streak, x + R(-0.3, 0.3), y + R(-0.2, 0.3), z - 0.3, R(-5, 5), R(-1, 4), -R(10, 20), R(0.12, 0.22), C(i % 2 ? '#22e3dc' : '#ffc52e'), 1.5, 0.3, 0.05, 0, 4, 0.02, 0);
  }
  /** Small gold sparkle at an orb that flies into the hero. */
  pickup(pos: Pt) {
    const s = this.sprites, g = C('#ffc52e'); s.spawn(SHAPE.ring, pos.x, pos.y, pos.z, 0, 0, 0, 0.2, g, 0.8, 0.3, 0.3, 0, 0, 0, 0.3, 3);
    for (let i = Math.round(3 + 4 * this.detail); i-- > 0;) { const a = R(-0.4, 3.54), v = R(5.5, 9); s.spawn(SHAPE.home, pos.x, pos.y, pos.z, Math.cos(a) * v, Math.sin(a) * v, R(0, 3), R(0.26, 0.42), g, 1.5, 0.5, R(0.13, 0.24), 0, 3.4, 0, 0.2, 0.7); }
  }
  ambient(mode: Ambient) { this.motes.set(mode); }

  // ───────── building blocks (kept from the first version)
  burst(p: THREE.Vector3, colors: string[], n: number, power = 9, size = 0.3, fwd = 0) {
    for (let i = Math.round(n * (0.35 + 0.65 * this.detail)); i-- > 0;) { const l = R(0.6, 1.05), b = this.plates.spawn(C(colors[i % colors.length]), l), q = size * R(0.6, 1.4); this.fling(b, p, power * 0.75, q * 0.35); b.v.z = R(-0.7, 0.7) * power - fwd; b.s.set(q, q * R(0.7, 1.2), q); }
  }
  spark(p: THREE.Vector3, colors: string[], n: number, power = 14, size = 0.12, glow = 2.2, fwd = 0) {
    for (let i = Math.max(1, Math.round(n * (0.35 + 0.65 * this.detail))); i-- > 0;) { const a = R(0, 6.28), u = R(-1, 1), h = Math.sqrt(1 - u * u), v = R(0.35, 1) * power; this.sprites.spawn(SHAPE.streak, p.x, p.y, p.z, Math.cos(a) * h * v, u * v, Math.sin(a) * h * v - fwd, R(0.2, 0.45), C(colors[i % colors.length]), glow * 0.75, 0.3, size * 0.4, 6, 3.5, 0.022, 0.35); }
  }
  puff(p: THREE.Vector3, n: number, spread = 2.4, size = 0.4, color = '#cbbfc8') {
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + R(-0.3, 0.3); this.sprites.spawn(SHAPE.puff, p.x + Math.cos(a) * 0.2, p.y + 0.12, p.z + Math.sin(a) * 0.2, Math.cos(a) * spread, R(0.3, 1.2), Math.sin(a) * spread, R(0.28, 0.5), C(color), 0.8, 0.6, size * R(0.45, 0.8), -1, 3, 0, 1, 1.9, R(-1, 1)); }
  }
  ring(p: THREE.Vector3, color: string, size = 3, d = 0.4, flat = false, follow = false) {
    this.sprites.spawn(SHAPE.ring, p.x, p.y, p.z, 0, 0, 0, d, C(color), 1.05, 0.3, size * 0.28, 0, 0, 0, follow ? 0 : 0.25, 3.9, 0, flat ? 1 : 0);
  }
  update(dt: number, scroll: number, speedLines: number) {
    this.lineT = speedLines > 0.02 ? this.lineT + dt * speedLines * 55 * (0.3 + 0.7 * this.detail) : 0;
    while (this.lineT > 1) { this.lineT--; const a = R(0, 6.28), r = R(5.5, 11); this.sprites.spawn(SHAPE.line, Math.cos(a) * r * 1.25, 2.6 + Math.sin(a) * r * 0.8, -R(30, 60), 0, 0, R(85, 120), 0.6, C(Math.random() < 0.6 ? '#8ff5ee' : '#ffffff'), 0.5, 0.12, R(0.018, 0.035), 0, 0, 0.022, 0); }
    this.sprites.update(dt, scroll); this.motes.update(dt, scroll, this.detail);
    this.plates.update(dt, scroll * 0.85); this.goo.update(dt, scroll); this.spikes.update(dt, scroll * 0.85);
    this.arcT += dt; const f = this.arcT / 0.2; this.arc.visible = f < 1 || this.warm-- > 0; if (this.warm < 0) this.warm = 0; this.arc.material.uniforms.f.value = Math.min(1, f); if (f < 1) this.arc.scale.multiplyScalar(1 + dt * 1.6);
  }
}
