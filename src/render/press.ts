import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANE_W } from '../contracts.ts';
import type { Entity, Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { patch, rim } from './materials.ts';
import { BEND, NOISE, PARS } from './vfx/glsl.ts';

/** The Smith's press: the mark on the road, the slab that falls on it, and the way out beside it. */
const smooth = THREE.MathUtils.smoothstep, clock = { value: 0 }, /** 1 = as it lies there, more = flaring. */ glow = { value: 1 };
export const forgeTime = (t: number) => { clock.value = t % 600; };
export const forgeHeat = (k: number) => { glow.value = k; };
/** Liquid light (violet in the Crystal Cave): a dark skin that keeps tearing over the light. What falls draws out into threads. */
export function molten(m: THREE.Material, gain = 1) {
  if (m.userData.hot) return; m.userData.hot = true;
  patch(m, 'molten' + gain, s => {
    s.uniforms.uHot = clock; s.uniforms.uHeat = glow; s.vertexShader = 'varying vec3 vHot; varying float vFall;\n' + s.vertexShader.replace('#include <project_vertex>', 'vHot = transformed; vFall = 1. - smoothstep(.2, .7, abs(normal.y));\n#include <project_vertex>');
    s.fragmentShader = `varying vec3 vHot; varying float vFall; uniform float uHot, uHeat;
      float hh(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
      float hn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0,1);
        return mix(mix(mix(hh(i),hh(i+e.yxx),f.x),mix(hh(i+e.xyx),hh(i+e.yyx),f.x),f.y),mix(mix(hh(i+e.xxy),hh(i+e.yxy),f.x),mix(hh(i+e.xyy),hh(i+e.yyy),f.x),f.y),f.z); }
      ` + s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 p = vHot * vec3(9., mix(9., 1.7, vFall), 9.); p.y += uHot * mix(1.2, 5.5, vFall);
        float n = hn(p) * .6 + hn(p * 2.3 + 7.) * .4, facing = abs(dot(normal, normalize(vViewPosition)));
        outgoingLight = mix(vec3(.36, .07, .56), mix(vec3(.88, .32, 1.15), vec3(1.25, .88, 1.45), smoothstep(.5, .8, n)), smoothstep(.24, .54, n) * mix(1., smoothstep(.1, .75, facing), vFall)) * uHeat * ${gain.toFixed(2)}; }
        #include <opaque_fragment>`);
  });
}

const VERT = /* glsl */`${PARS} varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vP=position; vec4 mvPosition=modelViewMatrix*vec4(position,1.); ${BEND} gl_Position=projectionMatrix*mvPosition; }`;
/** Premultiplied: glows a little and covers a little, so it reads on the hot and on the dark parts of the road. */
const soft = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, road = true) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: road, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { t: clock, ...uniforms }, vertexShader: VERT, fragmentShader: NOISE + fragmentShader });
const HALF = T.pressHalf, W = 1.1;

/** Ivory plates in brass bands on a dark iron ram, white-hot below, on two rods that run up out of the picture. Origin = middle of its hot face. */
function makeSlab(): THREE.Group {
  const g = new THREE.Group(), box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.07) => new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z);
  const cyl = (r: number, h: number, x: number, y: number, z: number, n = 16) => new THREE.CylinderGeometry(r, r, h, n).translate(x, y, z).toNonIndexed();
  const L = HALF * 2, iron: THREE.BufferGeometry[] = [box(2.06, 0.62, L, 0, 0.42, 0, 0.1)], ivory: THREE.BufferGeometry[] = [], brass: THREE.BufferGeometry[] = [];
  for (const z of [-1, 0, 1]) { ivory.push(box(1.9, 0.26, 1.62, 0, 0.84, z * 1.93, 0.1)); iron.push(box(0.9, 0.2, 0.7, 0, 1.0, z * 1.93, 0.06)); }
  for (const z of [-0.965, 0.965, -HALF + 0.09, HALF - 0.09]) { brass.push(box(2.16, 0.74, 0.26, 0, 0.5, z, 0.06)); for (const x of [-0.78, 0.78]) brass.push(cyl(0.1, 0.1, x, 0.9, z)); }
  for (const x of [-0.72, -0.24, 0.24, 0.72]) brass.push(new THREE.SphereGeometry(0.085, 12, 8).translate(x, 0.52, HALF + 0.03).toNonIndexed());
  for (const z of [-1.93, 1.93]) { iron.push(cyl(0.17, 17, 0, 9.5, z)); brass.push(cyl(0.34, 0.42, 0, 1.25, z), cyl(0.25, 0.3, 0, 2.6, z)); }
  const std = (color: string, metalness: number, roughness: number) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const mats: [THREE.BufferGeometry[], THREE.Material][] = [[iron, std('#4b4a60', 0.35, 0.42)], [ivory, std('#f6e8f6', 0.02, 0.5)], [brass, std('#e7b35a', 0.7, 0.32)], [[box(1.94, 0.16, L - 0.24, 0, 0.08, 0, 0.05)], std('#c46cff', 0, 0.6)]];
  for (const [parts, m] of mats) {
    if (parts === mats[3][0]) molten(m); else rim(m, '#ffc8f0', 0.55, 2.4);
    const o = new THREE.Mesh(mergeGeometries(parts.map(p => p.index ? p.toNonIndexed() : p)), m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o);
  }
  return g;
}

interface Slot { id: number; seen: boolean; y: number; gone: number; slab: THREE.Group; mark: THREE.Mesh; cage: THREE.Mesh; u: Record<string, THREE.IUniform>; lock: number; /** 0..1 held up out of the way of a flying hero. */ clear: number; z: number; x: number }
const UP = 15, HOVER = 6.4, /** Under a roof it hangs below the lamps. */ LOW = 5.3;
/** Beats between which the road runs under a roof. */
export const hall = { from: Infinity, to: -Infinity };

export class Presses {
  readonly root = new THREE.Group(); private slots: Slot[] = []; private exits: { o: THREE.Mesh; u: { uA: THREE.IUniform; uDir: THREE.IUniform } }[] = [];
  constructor(scene: THREE.Object3D) {
    this.root.name = 'presses'; scene.add(this.root); const slab = makeSlab();
    const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = order; this.root.add(o); return o; };
    const pad = new THREE.PlaneGeometry(W * 2 + 0.1, 1, 1, 24).rotateX(-Math.PI / 2).translate(0, 0, -0.5), box = new THREE.BoxGeometry(W * 2, 1.5, HALF * 2, 1, 1, 8).translate(0, 0.75, 0);
    for (let i = 0; i < 3; i++) {
      const u = { uL: { value: 10 }, uK: { value: 0 }, uLock: { value: 0 }, uA: { value: 0 } };
      // amber and round while it still looks for him: a ring and four loose corners. Magenta and square once it is final: a closed frame, a cross, and a lane that fills up beat by beat
      const mark = add(pad, soft(/* glsl */`varying vec2 vU; uniform float t,uL,uK,uLock,uA;
        float bar(float d,float w){ return smoothstep(w,w-.05,abs(d)); }
        void main(){ float x=(vU.x-.5)*${(W * 2 + 0.1).toFixed(2)}, z=(1.-vU.y)*uL-${HALF.toFixed(2)}, ax=abs(x), az=abs(z), inPad=step(az,${HALF.toFixed(2)}); // z: 0 in the middle of the slab, growing toward him
          float ex=${W.toFixed(2)}-ax, ez=${HALF.toFixed(2)}-az;
          float corner=max(bar(ex-.10,.11)*step(ez,1.15),bar(ez-.17,.18)*step(ex,.62)), r=length(vec2(x,z/2.35)), spin=.55+.45*step(.0,sin(atan(z/2.35,x)*4.+t*5.)), ring=smoothstep(.13,.07,abs(r-.62))*spin, dot_=smoothstep(.2,.12,r);
          float seek=(corner+ring+dot_)*inPad+.22*inPad+(1.-inPad)*step(0.,z)*bar(ex-.08,.10)*step(.45,fract(z*.5-t*.9))*smoothstep(uL-3.,uL-4.5,z)*.8;
          float frame=max(bar(ex-.10,.13),bar(ez-.20,.22))*inPad, cross=smoothstep(.24,.15,abs(ax-az/${HALF.toFixed(2)}*.86))*step(az,2.45)*inPad;
          float beats=uK*3., row=floor((z+${HALF.toFixed(2)})/2.), full=step(row+1.,beats+.02), fill=inPad*(.20+.34*max(full,step(row,beats)*fract(beats)));
          float run=step(${HALF.toFixed(2)},z)*smoothstep(uL-${HALF.toFixed(2)},uL-${(HALF + 2.5).toFixed(2)},z), f=fract(z*.42-t*1.5+ax*.55), chev=smoothstep(.08,.16,f)*smoothstep(.56,.48,f)*step(ax,.95);
          float locked=max(max(frame,cross*.95),fill)+run*(chev*.42+bar(ex-.06,.08)*.7);
          float a=clamp(mix(seek*(.82+.18*sin(t*9.)),locked*(.88+.12*sin(t*20.)),uLock),0.,1.)*uA;
          vec3 c=mix(mix(vec3(1.15,.55,.05),vec3(1.4,.98,.42),clamp(ring+dot_,0.,1.)),mix(vec3(.92,.08,.50),vec3(1.25,.62,.95),clamp(max(frame,cross),0.,1.)*.7),uLock);
          gl_FragColor=vec4(c*a,a*.86); }`, u), 3);
      const cage = add(box, soft(/* glsl */`varying vec2 vU; varying vec3 vP; uniform float t,uLock,uA; void main(){ float top=step(1.49,vP.y)+step(vP.y,.01), cx=${W.toFixed(2)}-abs(vP.x), cz=${HALF.toFixed(2)}-abs(vP.z), post=step(cx,.16)*step(cz,.34), v=clamp(1.-vU.y,0.,1.), a=mix(post*v*.95,v*v*.5+post*v*.6,uLock)*(1.-min(top,1.))*uA*(.85+.15*sin(t*mix(9.,20.,uLock))); gl_FragColor=vec4(mix(vec3(1.3,.70,.12),vec3(1.1,.16,.62),uLock)*a,a*.5); }`, u, false), 4);
      const o = i ? slab.clone(true) : slab; o.visible = false; this.root.add(o); this.slots.push({ id: 0, seen: false, y: UP, gone: 9, slab: o, mark, cage, u, lock: 0, clear: 0, z: 0, x: 0 });
    }
    // while he stands under it: pale arrows on the free lanes beside him
    for (let i = 0; i < 2; i++) {
      const u = { uA: { value: 0 }, uDir: { value: i ? 1 : -1 } }; this.exits.push({ u, o: add(new THREE.PlaneGeometry(LANE_W * 0.95, 3.4, 1, 4).rotateX(-Math.PI / 2), soft(/* glsl */`varying vec2 vU; uniform float t,uA,uDir; void main(){ vec2 p=vec2((vU.x-.5)*uDir,abs(vU.y-.5)); float f=fract(p.x*2.+p.y*1.1-t*1.7), c=smoothstep(.12,.2,f)*smoothstep(.62,.54,f)*smoothstep(.5,.42,p.y)*smoothstep(.5,.4,abs(p.x)), a=c*uA; gl_FragColor=vec4(vec3(.62,1.,.93)*a,a*.8); }`, u), 3) });
    }
  }
  off() { for (const s of this.slots) { s.id = 0; s.gone = 9; s.slab.visible = s.mark.visible = s.cage.visible = false; } for (const x of this.exits) { x.o.visible = false; x.u.uA.value = 0; } }
  update(sim: Sim, dt: number) {
    for (const s of this.slots) s.seen = false; let out: Entity | null = null; const beat = sim.speed / 8; // beats a second, for what goes on after the simulation has let go
    for (const e of sim.entities) {
      if (e.kind !== 'press' || e.state === 'dead' || !e.hop) continue;
      let s = this.slots.find(q => q.id === e.id); if (!s) { s = this.slots.find(q => !q.id && q.gone > 1) ?? this.slots.find(q => !q.id); if (!s) continue; Object.assign(s, { id: e.id, y: UP, lock: 0, clear: 0 }); }
      const left = e.beat - sim.world, z = -(e.d - sim.dist); s.seen = true; s.gone = 0; s.x = e.x; s.z = z; s.lock += ((e.fired ? 1 : 0) - s.lock) * (1 - Math.exp(-dt * 22)); if (e.fired && !e.judged && e.lane === sim.lane && left > 0 && !sim.aloft) out = e;
      const u = s.u, L = HALF * 2 + Math.max(0, -z - HALF) + 1; u.uL.value = L; u.uK.value = THREE.MathUtils.clamp(1 - left / T.pressLock, 0, 1); u.uLock.value = s.lock; u.uA.value = smooth((e.seek ? T.pressLead : T.pressStill) - left, 0, 0.35) * (1 - smooth(-left, 0, 0.12));
      s.mark.visible = s.cage.visible = u.uA.value > 0.01; s.mark.position.set(e.x, 0.06, z + L - HALF); s.mark.scale.z = L; s.cage.position.set(e.x, 0.05, z); s.cage.scale.y = 0.55 + 0.45 * u.uK.value;
      // it comes down out of the dark, hangs there for a moment, draws back, falls
      if (left > 0) { const come = smooth(T.pressLock - left, 0.1, 1.5), draw = smooth(0.75 - left, 0, 0.45), hover = e.beat > hall.from && e.beat < hall.to ? LOW : HOVER, fall = 1 - Math.min(1, left / 0.2); s.y = (UP + (hover - UP) * come + draw * 0.7) * (1 - fall * fall) + Math.sin(sim.time * 47) * 0.03 * come * (1 - fall); }
      else if (e.struck) s.y = Math.max(Math.sin(Math.min(1, -left / 0.25) * Math.PI) * 0.4 + 1.9, s.y + dt * 26); // it struck him and springs back
      else s.y = smooth(-left, T.pressHold - 0.22, T.pressHold + 0.5) * UP + Math.exp(left * 14) * Math.abs(Math.sin(left * 22)) * 0.12;
      s.clear += ((sim.aloft && !e.struck && Math.abs(e.x - sim.x) < 1.6 ? 1 : 0) - s.clear) * (1 - Math.exp(-dt * 14)); s.y += (UP - s.y) * s.clear; // never a slab or its rods through him or the camera up there
      s.slab.visible = s.y < UP - 0.5; s.slab.position.set(e.x, s.y, z);
    }
    for (const s of this.slots) if (!s.seen && s.gone < 9) { // the entity is gone: the slab goes back up while the road carries its place away
      s.id = 0; s.gone += dt; s.y += dt * (10 + s.gone * 40); s.z += dt * beat * 8; s.mark.visible = s.cage.visible = false; s.slab.position.set(s.x, s.y, s.z); s.slab.visible = s.y < UP && s.z < 5; if (!s.slab.visible) s.gone = 9;
    }
    this.exits.forEach((x, i) => {
      const l = sim.lane + (i ? 1 : -1), free = out && Math.abs(l) <= 1 && !sim.entities.some(e => e.kind === 'press' && e.state === 'idle' && e.lane === l && e.beat === out!.beat);
      x.u.uA.value += ((free ? 0.85 : 0) - x.u.uA.value) * (1 - Math.exp(-dt * (free ? 12 : 18))); x.o.visible = x.u.uA.value > 0.02; if (free) x.o.position.set(l * LANE_W, 0.07, -3.2);
    });
  }
}
