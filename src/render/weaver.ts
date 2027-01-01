import * as THREE from 'three';
import { LANE_W } from '../contracts.ts';
import type { Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { cracked } from './hornet.ts';
import { Befriend } from './befriend.ts';
import { limbs, type Limb } from './limb.ts';
import { rim } from './materials.ts';
import { BEND, PARS } from './vfx/glsl.ts';

const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const A = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), FLASH = new THREE.Color('#ffc4ee'), WARM = new THREE.Color(1.3, 1.0, 0.74);
const rot = (o: THREE.Object3D | undefined, x: number, y: number, z: number) => { if (o) o.rotation.set(x, y, z); };
const arm = (x: number, y: number, z: number, k: number) => { A.x += (x - A.x) * k; A.y += (y - A.y) * k; A.z += (z - A.z) * k; };
const VERT = /* glsl */`${PARS} varying vec2 vP; varying vec2 vU;
  void main(){ vP=vec2(position.x,position.y+position.z); vU=uv; vec4 mvPosition=modelViewMatrix*vec4(position,1.); ${BEND} gl_Position=projectionMatrix*mvPosition; }`;
/** Premultiplied: glows a little and covers a little. */
const soft = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms, vertexShader: VERT, fragmentShader });

/** Says "duck": a see-through band hangs over all three lanes where the sweep will meet him, arrows pushing down, clear air below. */
export class SweepMark {
  private o = new THREE.Group(); private u = { uA: { value: 0 }, uT: { value: 0 } };
  constructor(parent: THREE.Object3D) {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.9).translate(0, 2.15, 0), soft(/* glsl */`varying vec2 vP, vU; uniform float uA, uT;
      void main(){ float x=(fract(vP.x/${LANE_W.toFixed(1)}+.5)-.5)*${LANE_W.toFixed(1)}, y=vP.y-1.2, side=smoothstep(3.8,3.3,abs(vP.x)), up=smoothstep(1.9,.5,y);
        float f=fract(y*1.15-abs(x)*.85+uT*2.2), arrow=smoothstep(.12,.2,f)*smoothstep(.56,.48,f)*smoothstep(.72,.6,abs(x)), edge=smoothstep(.1,.03,y);
        float a=(edge*.95+arrow*.6*up+.16*up)*side*uA; gl_FragColor=vec4(mix(vec3(1.,.24,.70),vec3(1.,.72,.90),edge*.6)*a,a*.7); }`, this.u));
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 3).rotateX(-Math.PI / 2).translate(0, 0.05, 0), soft(/* glsl */`varying vec2 vP, vU; uniform float uA, uT;
      void main(){ float a=smoothstep(0.,.4,vU.y)*smoothstep(1.,.6,vU.y)*smoothstep(3.8,3.2,abs(vP.x))*uA*.13; gl_FragColor=vec4(vec3(1.,.2,.66)*a,a); }`, this.u));
    band.renderOrder = 4; road.renderOrder = 2; this.o.add(road, band); this.o.visible = false; parent.add(this.o);
  }
  /** `rel` = metres ahead of the hero, `a` = 0..1. */
  set(rel: number, a: number, time: number) { this.o.visible = a > 0.01; this.o.position.z = -rel; this.u.uA.value = a; this.u.uT.value = time; }
}

/** The Weaver: hangs across the road in a frame of silk, drops on a lane, rakes the whole road with her legs. */
export class Weaver {
  /** Waist height at rest; lower once she is angry. */ HOME = 7.6;
  readonly muzzle = new THREE.Vector3(); readonly face = new THREE.Vector3(0, 7, -T.bossRel); /** Distance to the hero as drawn. */ get rel() { return this.s.rel; }
  private friend?: Befriend;
  private W: Record<string, THREE.Object3D | undefined> = {}; private B: Record<string, THREE.Vector3> = {}; private legs: Limb[]; private mats: { m: THREE.MeshStandardMaterial; c: THREE.Color; e: number }[] = [];
  /** As drawn: distance, height, sideways speed and how much each of her moods shows. */
  private s = { t: 0, on: false, age: 0, rel: 0, y: 0, x: 0, vx: 0, hit: 0, up: 0, dive: 0, sw: 0, web: 0, ph: 0, fury: 0 }; private rake: { beat: number; side: number; d: number } | null = null;
  private fury = { value: 0 }; private ropes: THREE.Mesh[] = []; private mark: SweepMark; private wind: THREE.Mesh; private wu = { uA: { value: 0 }, uF: { value: 0 }, uS: { value: 1 } };
  constructor(readonly o: THREE.Object3D, parent: THREE.Object3D) {
    o.traverse(n => { this.W[n.name] = n; this.B[n.name] = n.position.clone(); }); this.legs = limbs(o, ['1', '2', '3', '4'], 'leg');
    const tune = (m: THREE.MeshStandardMaterial) => { if (m.name === 'hide' || m.name === 'gold') rim(m, '#C9B8FF', m.name === 'hide' ? 0.45 : 1.15, 2.4); if (m.name === 'hide') m.color.copy(WARM).multiplyScalar(0.8); /* a jellyfish of shadow: only a thin glow on her edge */ if (m.name === 'eye') m.emissiveIntensity *= 0.72; if (m.emissive) this.mats.push({ m, c: m.emissive.clone(), e: m.emissiveIntensity }); };
    const seen = new Set<THREE.MeshStandardMaterial>(); o.traverse((m: any) => { if (m.isMesh) { seen.add(m.material); if (m.material.name !== 'hide' || /brow|jaw/.test(m.name + m.parent.name)) m.castShadow = false; } });
    // the abdomen and the trunk crack when she is angry, so their shell is a material of its own
    let shell: THREE.MeshStandardMaterial | null = null;
    for (const n of ['abdomen', 'body', 'head']) for (const m of [this.W[n], ...(this.W[n]?.children ?? [])] as any[]) if (m?.isMesh && m.material.name === 'hide') m.material = shell ??= m.material.clone() as THREE.MeshStandardMaterial;
    for (const m of seen) tune(m); if (shell) { (shell as THREE.MeshStandardMaterial).userData = {}; tune(shell); cracked(shell, this.fury, 0.8); }
    // two strands on each side, from below the road up into the dark: she holds on to them, and the road runs between
    const silk = new THREE.MeshStandardMaterial({ color: '#DAD0E6', emissive: '#8E84B0', emissiveIntensity: 0.6, roughness: 0.6 });
    for (const g of [1, -1]) {
      const pts = STRANDS.map(([x0, y0, x1, y1, z]) => { const p: number[] = [], r = 0.15, N = 14, M = 6, idx: number[] = []; for (let i = 0; i <= N; i++) { const u = i / N, x = g * (x0 + (x1 - x0) * u - Math.sin(u * Math.PI) * 0.5), y = y0 + (y1 - y0) * u; for (let j = 0; j < M; j++) { const a = j / M * Math.PI * 2, k = r * (1 + 0.45 * Math.sin(i * 2.1 + x0)); p.push(x + Math.cos(a) * k, y, z + Math.sin(a) * k); } } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; idx.push(a, a + M, b, b, a + M, b + M); } return { p, idx }; });
      const geo = new THREE.BufferGeometry(), pos: number[] = [], ix: number[] = []; for (const q of pts) { const o0 = pos.length / 3; pos.push(...q.p); ix.push(...q.idx.map(i => i + o0)); } geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(ix); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, silk); m.frustumCulled = false; parent.add(m); this.ropes.push(m);
    }
    this.mark = new SweepMark(parent);
    this.wind = new THREE.Mesh(new THREE.RingGeometry(4.4, 7.7, 72, 1, Math.PI, Math.PI).rotateX(-Math.PI / 2), soft(/* glsl */`varying vec2 vP, vU; uniform float uA, uF, uS;
      void main(){ float r=length(vP), a=atan(vP.x,vP.y), behind=(a-uF)*uS, k=smoothstep(-.03,.05,behind)*exp(-behind*1.9)*smoothstep(4.4,7.3,r)*smoothstep(7.7,7.45,r);
        k*=(.55+.45*sin(r*17.))*uA; gl_FragColor=vec4(vec3(1.,.62,.90)*k,k*.45); }`, this.wu)); this.wind.frustumCulled = false; this.wind.visible = false; this.wind.renderOrder = 5; parent.add(this.wind);
  }
  /** Shown or hidden with everything that belongs to her. */
  set visible(v: boolean) { this.o.visible = v; for (const r of this.ropes) r.visible = v; if (!v) { this.s.on = false; this.mark.set(0, 0, 0); this.wind.visible = false; } }
  /** `shot` = beats until she fires, `snap` = 1 at the moment of firing, fading to 0. */
  update(sim: Sim, time: number, shot: number, snap: number) {
    const b = sim.boss!, s = this.s, { W, B, o } = this, dt = clamp(sim.time - s.t, 0, 0.1); s.t = sim.time; // the hit-stop holds her too
    const dying = b.state === 'dying', d = dying ? b.t : 0, mad = b.state === 'rage' ? b.t : 9, angry = b.phase > 0;
    if (!s.on) { Object.assign(s, { on: true, age: 0, rel: b.rel, y: 34, x: b.x, vx: 0, hit: 0, up: 0, dive: 0, sw: 0, web: b.rel, fury: 0 }); this.rake = null; } s.age += dt;
    const to = (a: number, c: number, k: number) => a + (c - a) * (1 - Math.exp(-k * dt)), L = b.lunge, u = L ? 1 - (L.beat - sim.world) / T.lungeLead : 0, road = L ? L.d - sim.dist : 99;
    s.fury = to(s.fury, dying || (angry && mad > 0.6) ? 1 : 0, 3); const w = s.fury; s.ph += dt * (1 + w * 0.55); const ph = s.ph; this.HOME = angry ? 6.9 : 7.6; const H = this.HOME;
    const h = Math.max(0, 1 - b.hitT / 0.5), kick = dying ? 0 : h * h, near = smooth(14 - s.rel, 0, 9); if (b.hitT < 0.05 && near > 0.2 && !this.rake) s.hit = 1; s.hit = to(s.hit, 0, 1.9);
    // the rake: legs drawn far to one side, held there at head height, then across; the longest is over him on the beat
    if (b.sweep && this.rake?.beat !== b.sweep.beat) this.rake = { beat: b.sweep.beat, side: Math.floor(b.sweep.beat / 5) & 1 ? 1 : -1, d: b.sweep.d }; if (this.rake && (b.state !== 'fight' || sim.world > this.rake.beat + 1.1)) this.rake = null;
    const R = this.rake, v = R ? sim.world - R.beat : -9, ru = R ? clamp(1 + v / T.sweepLead, 0, 1) : 0, rs = R ? R.side : 1, rq = clamp((v + 0.3) / 0.6, 0, 1), ra = rq * rq * (3 - 2 * rq); s.sw = R ? smooth(ru, 0.02, 0.36) * (1 - smooth(v, 0.4, 1.05)) : to(s.sw, 0, 9); const lean = s.sw * mix(1, -0.8, ra), coil = R ? smooth(ru, 0.6, 0.86) * (1 - ra) : 0;
    // swoop: rears up, drops along her thread, meets the lane well before the punch, and rides it in
    const rear = L ? smooth(u, 0, 0.2) * (1 - smooth(u, 0.3, 0.48)) : 0, fall = L ? smooth(u, 0.32, 0.74) : 0;
    if (L) { const k = Math.min(1, u / 0.76); s.rel = to(s.rel, mix(T.bossRel, road + 0.9, k ** 2.3), 40); } else if (R && v < 0.15) s.rel = to(s.rel, mix(T.bossRel, T.sweepRel, ru ** 1.5), 30); else s.rel = to(s.rel, b.rel, s.rel < b.rel - 0.5 ? (s.hit > 0.2 ? 3.6 : R ? 3 : 5.5) : 14);
    const away = !L && !R && !dying && s.rel < 16 ? 1 : 0; s.up = to(s.up, L && road < 0.4 ? 1 : away * (s.hit > 0.2 ? 0.25 : 1), s.hit > 0.2 ? 3 : away || L ? 9 : 3.4); s.dive = L ? fall : to(s.dive, 0, 7);
    if (!L && !R && s.rel > T.bossRel - 2) s.web = to(s.web, s.rel, 8); s.web = Math.max(s.web, T.bossRel - 1);
    // entrance: a dead drop out of the dark, the thread catches her, and she opens up at him. Fury: the thread snaps, she falls, her legs catch her
    const drop0 = s.age < 0.85 ? 27 * (1 - (s.age / 0.85) ** 1.8) : -3.2 * Math.exp(-3.4 * (s.age - 0.85)) * Math.sin(8.5 * (s.age - 0.85)), falling = s.age < 0.85 ? 1 : 1 - smooth(s.age, 0.85, 1.02);
    const cut = Math.max(0, mad < 9 ? mad - 0.25 : 0), slip = mad < 9 ? smooth(mad, 0.2, 0.32) * (1 - smooth(mad, 0.68, 0.8)) : 0, plunge = mad >= 9 ? 0 : 0.7 - (cut < 0.46 ? 14 * cut * cut : 0.7 + 2.26 * Math.exp(-3.6 * (cut - 0.46)) * Math.cos(9.5 * (cut - 0.46)));
    const roar = dying ? 0 : Math.max(smooth(s.age, 1.35, 1.6) * (1 - smooth(s.age, 2.5, 3.1)) * (angry ? 0 : 1), mad < 9 ? smooth(mad, 1.12, 1.32) * (1 - smooth(mad, 2.1, 2.7)) : 0);
    const breath = Math.sin(ph * 1.4), ch = shot < 1.4 && !dying && !L && !R ? 1 - Math.max(0, shot) / 1.4 : 0, open = ch * ch * (3 - 2 * ch), S = mix(mix(1.67, 1.14, s.dive), 1.32, s.sw);
    const vx = (b.x - s.x) / Math.max(dt, 1e-3); s.x = b.x; s.vx = to(s.vx, clamp(vx, -9, 9), 5);
    // death: convulses, the silk lets go on one side, then the other; she crashes on the road, curls up and rolls over the edge into the mist
    const side = s.x < 0 ? -1 : 1, throe = smooth(d, 0, 0.16), snap1 = Math.max(0, d - 0.42), snap2 = Math.max(0, d - 0.82), drop = Math.min(1, snap2 / 0.42), hung = 1 - drop, land = d > 1.24 ? d - 1.24 : 0, curl = smooth(d, 1.5, 1.95), off = smooth(d, 1.8, 3.0), lurch = dying ? (smooth(snap1, 0, 0.16) + Math.sin(snap1 * 15) * Math.exp(-snap1 * 5) * 0.25) : 0;
    if (!dying) { const goal = H + rear * 1.6 + s.up * 8 - s.dive * (H - 2.9) * (1 - s.up * 0.8) - s.sw * (H - 6.7); s.y = s.age < 2.2 || mad < 9 ? H + drop0 * (s.age < 2.2 ? 1 : 0) + plunge : to(s.y, goal, L ? 26 : 10); }
    const shake = (dying ? throe * hung * 0.3 : 0) + kick * 0.22 + roar * 0.07, bob = (1 - s.dive) * (1 - s.sw) * (breath * 0.24 + Math.sin(ph * 0.77) * 0.16), bounce = land ? Math.sin(Math.min(1, land / 0.34) * Math.PI) * 0.8 : 0;
    o.visible = !(dying && d > 3);
    o.position.set(s.x + Math.sin(time * 71) * shake + side * (lurch * 1.6 * hung + off * 11) + rs * lean * 1.5, (dying ? mix(s.y + throe * 1.1 - lurch * 1.3, 2.75, drop * drop) + bounce + off * off * 7 /* set free, she floats up and away */ : s.y + bob + kick * 0.5) + Math.cos(time * 83) * shake * 0.6, -s.rel - kick * 1.6 - throe * 1.4 + snap * 0.6 + roar * 2.4 - coil * 0.7);
    o.rotation.set(-0.04 - rear * 0.42 - s.dive * 0.62 - s.sw * 0.12 - roar * 0.2 - falling * 0.3 + slip * 0.35 - kick * 0.2 - s.hit * (dying ? 0.15 : 0.28) - throe * 0.25 * hung + drop * 0.1 + snap * 0.12 + s.up * 0.35 * (1 - s.hit), rs * lean * 0.42, clamp(-s.vx * 0.035, -0.3, 0.3) - rs * lean * 0.2 + Math.sin(ph * 0.95) * 0.05 * (1 - s.dive) + s.hit * Math.sin(b.hitT * 9) * 0.45 - side * (lurch * 0.5 * hung + off * 3.4) + Math.sin(d * 11) * throe * hung * 0.12 + slip * Math.sin(mad * 13) * 0.14);
    o.scale.setScalar(S * (1 + kick * 0.05 + roar * 0.05)); const flat = land ? Math.exp(-land * 7) * 0.3 : 0, brake = Math.exp(-Math.abs(s.age - 0.95) * 9) * 0.16 + (mad < 9 ? Math.exp(-Math.abs(mad - 0.78) * 9) * 0.16 : 0); W.body?.scale.set(1 + flat - brake * 0.6, 1 - flat + brake, 1 + flat - brake * 0.6); o.updateMatrixWorld(true);
    if (W.thread) { const gone = dying ? snap1 : cut; W.thread.quaternion.copy(o.quaternion).invert(); W.thread.position.y = B.thread.y + gone * 10 + gone * gone * 60; W.thread.visible = gone < 0.8 && !(angry && mad >= 9); W.thread.rotation.z += Math.sin(time * 40) * Math.min(1, gone) * 0.3; }
    this.ropes.forEach((r, i) => { const g = i ? -1 : 1, gone = dying ? (g === side ? snap2 : snap1) : 0; r.visible = gone < 0.7; r.position.set(0, gone * gone * 70 + drop0 * 0.02, -s.web); r.rotation.z = Math.sin(time * 38) * (kick * 0.004 + (mad < 9 ? Math.exp(-Math.abs(mad - 0.85) * 5) * 0.012 : 0) + roar * 0.002) - g * gone * 0.6; });
    rot(W.abdomen, Math.sin(ph * 1.4 - 1) * 0.05 + open * 0.14 - snap * 0.2 + kick * 0.2 + s.dive * 0.12 - rear * 0.1 - roar * 0.12 + slip * 0.3 + s.sw * 0.1, 0, Math.sin(ph * 0.95 - 0.7) * 0.05 + rs * lean * 0.14 + w * Math.max(0, Math.sin(time * 2.3) * Math.sin(time * 5.1) - 0.45) * Math.sin(time * 47) * 0.18); const swell = 1 + breath * 0.014 + open * 0.05 - snap * 0.04 + roar * 0.04; W.abdomen?.scale.set(swell, 2 - swell, swell);
    // face: she keeps her eyes on him; the brows do the talking
    const look = clamp(Math.atan2(sim.x - s.x, Math.max(6, s.rel)) * 1.3, -0.5, 0.5) - rs * lean * 0.36, shock = Math.max(kick, s.hit > 0.25 ? 1 : 0, throe * (1 - curl), slip), blink = Math.pow(Math.max(0, Math.sin(time * 1.15)), 60);
    rot(W.head, 0.04 - open * 0.2 + snap * 0.35 - rear * 0.1 + s.dive * 0.42 + s.sw * 0.16 - roar * 0.12 - shock * 0.3 + breath * 0.025, look * (1 - shock), Math.sin(ph * 1.05) * 0.05 + w * 0.05 * Math.sin(time * 3.1) + rs * lean * 0.16); rot(W.crown, -shock * 0.12, 0, w * 0.16 + Math.sin(ph * 1.05 - 0.6) * 0.03); if (W.crown) W.crown.position.y = B.crown.y + shock * 0.3 + kick * 0.25;
    const brow = 0.16 + 0.1 * Math.max(open, rear, s.dive, s.sw, roar) - shock * 0.55; for (const [n, g] of [['browL', 1], ['browR', -1]] as const) { rot(W[n], 0, 0, g * (brow + w * 0.12)); if (W[n]) W[n]!.position.y = B[n].y + shock * 0.3 - blink * 0.32 - 0.09 - Math.max(open, s.dive, s.sw, roar) * 0.05; }
    const bite = open * 0.42 + snap * 0.25 + rear * 0.5 + s.dive * 0.55 + s.sw * 0.45 + shock * 0.45 + falling * 0.5 + roar * (0.85 + Math.sin(time * 31) * 0.1) + Math.max(0, Math.sin(ph * 2.7)) * 0.09; rot(W.jawL, -bite * 0.3, 0, bite); rot(W.jawR, -bite * 0.3, 0, -bite); if (W.spit) { W.spit.scale.setScalar(Math.max(0.001, open * (1.05 + Math.sin(time * 38) * 0.08) * (1 - snap))); W.spit.position.z = B.spit.z + open * 0.25; }
    const reach = Math.max(6.6, s.rel - 0.15), cross = R ? rs * (5.4 + 2 * coil + ra * 1.6) * (1 - 2 * ra) + sim.x * (1 - (2 * rq - 1) ** 2) : 0;
    for (let i = 0; i < this.legs.length; i++) {
      const g = i & 1 ? -1 : 1, n = i >> 1, l = this.legs[i], p = ph * 1.9 + i * 1.7, free = clamp(Math.max(falling * 1.2, s.up, s.hit, throe * (1 - land * 4), slip, kick * 0.3, n === 1 ? roar : roar * 0.55), 0, 1), raking = R && g === rs && n < 3 ? s.sw : 0;
      if (!n) { // arms: knead the air, open wide as a shot builds, reach for him in the swoop
        A.set(2.65 + Math.sin(p) * 0.18, -1.0 + Math.sin(p * 1.3) * 0.3, 2.95 + Math.cos(p) * 0.25); arm(3.7, 0.9 + Math.sin(time * 30) * 0.05, 2.5, open); arm(1.5, -1.3, 4.0, snap); arm(3.4, 3.2, 1.9, Math.max(rear, falling)); arm(3.9, 1.9 + Math.sin(time * 33) * 0.07, 3.0, roar); arm(2.45, 0.1, 3.1, s.dive * (1 - s.up)); arm(3.6, 2.3 + Math.sin(time * 26 + i) * 0.4, 0.8, Math.max(kick, s.hit * 0.9, throe, slip)); arm(0.9, -0.9, 1.6, curl); A.x *= g;
      } else { // feet hold the silk on both sides of the road and let go one at a time for a new grip; close to him they hold the kerbs
        const step = Math.pow(Math.max(0, Math.sin(sim.world * Math.PI * (1 + w * 0.5) + i * 2.4)), 6) * (1 - roar), kerb = smooth(s.web - s.rel, 1, 6), y0 = [0.7, 3.4, 7.2][n - 1] + step * 0.9;
        const [sx0, sy0, sx1, sy1, sz] = STRANDS[n === 3 ? 1 : 0], f = (y0 - sy0) / (sy1 - sy0); N.set(g * (sx0 + (sx1 - sx0) * f - Math.sin(f * Math.PI) * 0.5), y0, -s.web + sz);
        A.set(g * (5.4 + (n === 2 ? 0.5 : 0)), 0.62 + step * 0.9 + rear * (n === 1 ? 1.6 : 0.5), o.position.z + (n === 1 ? 2 : n === 2 ? -0.7 : -3.4) + step * 0.5 + s.dive * 0.8); N.lerp(A, kerb);
        if (land) N.lerp(A.set(o.position.x + g * (6.2 + n * 0.5), 0.25, o.position.z + (2 - n) * 3.4), 1 - curl); o.worldToLocal(N); A.copy(N);
        const wave = Math.sin(time * (free > 0.6 ? 13 : 2.2) - n * 1.1 + (i & 1)); arm(g * (6.1 + wave * 0.3), mix(-2.4, 0.7, s.hit) + falling * 4.5 + roar * (n === 1 ? 6.2 : 2) + wave * 0.9 * (1 - roar * 0.8) - n * 0.4, (n - 2) * -1.8 + roar * 2 + wave * 0.4, land ? 0 : free); arm(g * 0.75, -2.6 + Math.sin(time * 34 + i) * 0.12, (2 - n) * 0.5, curl);
      }
      if (raking > 0.001) { // arm first, needles after it, one behind the other
        const x = cross + rs * (n - 1) * 1.5 * (n ? 1 : 0.8), low = mix(6, n ? 1.5 + (n - 1) * 0.25 : 2.5, smooth(ru, 0.3, 0.76)) + smooth(v, 0.3, 0.9) * 4; N.set(x, low, -s.rel + mix(4.5, Math.sqrt(Math.max(9, reach * reach - Math.min(30, x * x) * 0.55)) - (n ? (n - 1) * 0.5 : 1.7), smooth(ru, 0.45, 0.84))); o.worldToLocal(N); arm(N.x, N.y, N.z, raking);
      }
      l.reach(A); if (raking > 0.001) { const up = W[`leg${g > 0 ? 'L' : 'R'}${n + 1}`]!; N.copy(A).sub(up.position).normalize(); up.quaternion.premultiply(Q.setFromAxisAngle(N, -rs * 1.0 * raking)); } // knees out to the side, so the leg comes in flat
    }
    const spread = open * 0.5 - snap * 0.4 + rear * 0.6 + s.dive * 0.55 + s.sw * 0.6 + roar * 0.7 + shock * 0.5, flex = Math.sin(ph * 2.4) * 0.1; for (const g of ['L', 'R']) { rot(W['fing' + g], -spread + flex, 0, 0); rot(W['thumb' + g], spread * 0.9 - flex, 0, 0); }
    this.mark.set(R ? R.d - sim.dist : 0, R ? smooth(ru, 0.03, 0.2) * (1 - smooth(v, -0.12, 0.05)) : 0, time);
    { const on = R ? smooth(rq, 0.05, 0.3) * (1 - smooth(v, 0.2, 0.75)) : 0; this.wind.visible = on > 0.01; if (on > 0.01) { this.wind.position.set(0, 1.75, -s.rel); this.wind.scale.setScalar(reach / 7.4); this.wu.uA.value = on * 0.8; this.wu.uF.value = Math.asin(clamp(cross / 7.6, -1, 1)); this.wu.uS.value = rs; } }
    const flash = (b.hitT < 0.14 && !dying ? 1 : 0) + (dying && d < 0.42 && Math.sin(d * 70) > 0.2 ? 0.9 : 0), hot = 1 + w * 0.4 + roar * 0.9 + open * 0.8 + snap * 0.5 + Math.max(rear, s.dive, s.sw) * 0.3; // eyes and the heart of the diamond say what is coming
    this.fury.value = (mad < 9 ? smooth(mad, 0.15, 1.2) * (0.7 + roar * 0.8) : w * (0.6 + 0.14 * Math.sin(time * 5) + s.sw * 0.2)) + (dying ? throe * (1 - smooth(d, 1.3, 2.2)) * 0.9 - smooth(d, 1.6, 2.4) * 0.6 : 0);
    (this.friend ??= new Befriend(this.o)).apply(dying ? smooth(d, 0.3, 1.3) : 0);
    for (const x of this.mats) if (flash > 0) { x.m.emissive.copy(x.c).lerp(FLASH, 0.75); x.m.emissiveIntensity = x.c.getHex() ? x.e : 0.26 * flash; } else { x.m.emissive.copy(x.c); x.m.emissiveIntensity = x.e * hot * (1 - curl * 0.8); }
    o.updateMatrixWorld(true); W.muzzle?.getWorldPosition(this.muzzle); W.head?.getWorldPosition(this.face);
  }
}
/** The silk that frames the road: x and y of the lower end, of the upper end, and how far toward the hero. */
const STRANDS = [[7.6, -5, 18.6, 60, 2.2], [9.6, -8, 25, 60, -1.2]];
