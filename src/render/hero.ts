import * as THREE from 'three';
import type { Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { contactShadow, rim } from './materials.ts';

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
/** Oli's rig (scripts/unicorn_glb.py). F = front, B = back (hind), L/R = her own side. */
const LEGS = ['legFL', 'shinFL', 'hoofFL', 'legFR', 'shinFR', 'hoofFR', 'legBL', 'shinBL', 'hoofBL', 'legBR', 'shinBR', 'hoofBR'] as const;
const NODES = ['hips', 'neck', 'head', 'horn', ...LEGS, 'tailAnchor', 'maneAnchor', 'hornTip'] as const;
type N = (typeof NODES)[number];
type Pose = Partial<Record<N, [number, number, number]>>;
const up = (p: Pose, k: N, x: number, y: number, z: number) => { const a = (p[k] ??= [0, 0, 0]); a[0] = x; a[1] = y; a[2] = z; };
/** One leg in a pose: thigh, shin and hoof pitch (positive swings the hoof forward), plus a little spread. */
const leg = (p: Pose, end: 'F' | 'B', side: 'L' | 'R', thigh: number, shin: number, hoof = 0, spread = 0) => {
  const s = side === 'L' ? -1 : 1; up(p, `leg${end}${side}` as N, thigh, 0, s * spread); up(p, `shin${end}${side}` as N, shin, 0, 0); up(p, `hoof${end}${side}` as N, hoof, 0, 0);
};
const legs = (p: Pose, end: 'F' | 'B', thigh: number, shin: number, hoof = 0, spread = 0) => { leg(p, end, 'L', thigh, shin, hoof, spread); leg(p, end, 'R', thigh, shin, hoof, spread); };
const WARM = '#FFB45A';
/** Pastel rainbow, the same five colours as her mane. */
const RAINBOW = ['#FF86C2', '#FFB27A', '#FFE27A', '#72E3D8', '#B49BFF'];
/** Gallop: where each leg is in the stride, as a fraction of a beat. Hind legs lead, the fronts follow half a beat later. */
const PHASE: Record<string, number> = { BL: 0, BR: 0.12, FL: 0.5, FR: 0.62 };

/** Procedural animation: poses are blended by weights that chase the simulation state. */
export class Hero {
  root = new THREE.Group(); private body = new THREE.Group(); private n = {} as Record<N, THREE.Object3D>;
  private w = { air: 0, slide: 0, strike: 0, shield: 0, hurt: 0, ultra: 0, fly: 0, won: 0 }; private flip = 0; private squash = 0; private squashV = 0; private yaw = 0; private roll = 0; private restHips = 0; private glide = 0; private trail!: Trail;
  /** Poses are written in place every frame; order here is blend order, later wins. */
  private R: Pose = {}; private AIR: Pose = {}; private SL: Pose = {}; private SH: Pose = {}; private STK: [Pose, Pose] = [{}, {}]; private UL: Pose = {}; private HU: Pose = {}; private WN: Pose = {}; private GR: Pose = {}; /** On the wind. */ private FL: Pose = {};
  /** Menu: 0 = running ahead, 1 = turned to us and waving us along. */ greet = 0;
  private poses: Pose[] = []; private weights = [0, 0, 0, 0, 0, 0, 0, 0, 0]; private shadow = contactShadow(1.3, 2.1, 0.62);
  private bubble: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private tail: Ribbon; private mane: Ribbon; private horn: THREE.MeshStandardMaterial | null = null; private hornGlow = 0.9;
  private arc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private q = new THREE.Quaternion(); private back = new THREE.Vector3(0, 0, 1);
  constructor(scene: THREE.Scene, model: THREE.Object3D) {
    scene.add(this.root); this.root.add(this.body); this.body.add(model);
    for (const k of NODES) this.n[k] = model.getObjectByName(k) ?? new THREE.Object3D();
    this.restHips = this.n.hips.position.y;
    const mats = new Set<THREE.Material>(); model.traverse((o: any) => { if (o.isMesh) for (const m of [o.material].flat()) mats.add(m); });
    for (const m of mats) {
      if (m.name === 'hornGlow') { this.horn = m as THREE.MeshStandardMaterial; this.hornGlow = this.horn.emissiveIntensity || 0.9; continue; }
      if (!/shine|eye/.test(m.name)) rim(m, WARM, m.name === 'coat' ? 0.95 : 0.6, 2.4); // the hero's GLB owns these materials, nobody else shares them
    }
    scene.add(this.shadow);
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.45, 40, 24), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { a: { value: 0 }, t: { value: 0 }, hit: { value: 0 } },
      vertexShader: `varying vec3 vN,vV,vP; void main(){ vP=position; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }`,
      // the middle stays glass-clear so the hero never washes out; all the colour lives in a hex-tiled edge that shifts through the rainbow
      fragmentShader: `varying vec3 vN,vV,vP; uniform float a,t,hit;
        float hex(vec2 p){ p=abs(p); return max(dot(p,normalize(vec2(1.,1.73))),p.x); }
        vec3 hue(float h){ return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }
        void main(){ float e=1.-abs(dot(normalize(vN),normalize(vV))); float edge=smoothstep(.72,1.,e), zone=smoothstep(.34-hit*.3,.8,e);
          vec2 q=vec2(atan(vP.x,-vP.z)*4.6,vP.y*3.4); vec2 r=vec2(1.,1.73),h=r*.5; vec2 A=mod(q,r)-h,B=mod(q-h,r)-h; vec2 g=dot(A,A)<dot(B,B)?A:B; float line=smoothstep(.41,.485,hex(g))*smoothstep(1.36,1.1,abs(vP.y));
          float sweep=.75+.25*sin(vP.y*5.-t*9.);
          vec3 rb=mix(hue(fract(vP.y*.22+atan(vP.x,-vP.z)*.08+t*.15)),vec3(1.),.35);
          vec3 c=mix(vec3(.85,.42,.78),rb*1.25,max(line,edge*edge))+vec3(.5,.35,.3)*hit*line;
          gl_FragColor=vec4(c,clamp(edge*.72+line*zone*sweep*.85+zone*.1,0.,.95)*a); }` }));
    this.bubble.position.y = 1.0; this.root.add(this.bubble);
    this.arc = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.55, 32, 1, -0.7, 2.1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffa8e4').multiplyScalar(2), transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.arc.rotation.x = -Math.PI / 2 + 0.25; this.root.add(this.arc);
    // the flowing tail and mane: two verlet ribbons in her rainbow
    this.tail = new Ribbon(scene, 9, 0.105, 0.045, 0.13, 5.5); // slim enough that her hind legs stay visible from behind
    this.mane = new Ribbon(scene, 8, 0.1, 0.1, 0.17, 2.5);
    this.trail = new Trail(scene);
    // fixed poses, set once
    const { SL, SH, HU } = this;
    // lying low like a cat about to pounce: legs folded under, neck stretched out, horn first
    up(SL, 'hips', 0.02, 0, 0); up(SL, 'neck', -0.5, 0, 0); up(SL, 'head', 0.3, 0, 0); up(SL, 'horn', 0, 0, 0); legs(SL, 'F', 1.45, -2.6, 0.4); legs(SL, 'B', 1.5, -2.75, 0.3);
    // shield: a small rear, front hooves up, chin tucked
    up(SH, 'hips', 0.16, 0, 0); up(SH, 'neck', 0.15, 0, 0); up(SH, 'head', -0.15, 0, 0); up(SH, 'horn', 0, 0, 0); legs(SH, 'F', 0.6, -1.1, 0.2); legs(SH, 'B', -0.15, -0.1, 0);
    up(HU, 'hips', 0.18, 0, 0); legs(HU, 'F', 0.5, -0.3, 0, 0.25); legs(HU, 'B', -0.4, -0.2, 0, 0.25); up(HU, 'horn', 0, 0, 0);
    this.poses = [this.AIR, this.FL, SL, SH, this.STK[0], this.UL, HU, this.WN, this.GR];
  }
  land() { this.squashV = -8.5; } jump() { this.squashV = 6; } bounce() { this.flip = 1; this.squashV = 7; } shieldHit() { this.bubble.material.uniforms.hit.value = 1; }
  bark() { this.squashV = 3; }

  update(dt: number, sim: Sim, time: number, speed: number, menu: boolean) {
    const w = this.w, dead = sim.phase === 'dead', won = sim.phase === 'won';
    const st = !menu && sim.strikeT < 0.3 ? 1 : 0, sh = !menu && sim.shielding ? 1 : 0;
    w.air = damp(w.air, sim.airborne ? 1 : 0, sim.airborne ? 26 : 34, dt); w.slide = damp(w.slide, sim.sliding ? 1 : 0, 24, dt);
    w.strike = damp(w.strike, st, st ? 60 : 15, dt); w.shield = damp(w.shield, sh, sh ? 45 : 16, dt);
    w.hurt = damp(w.hurt, dead || sim.hurtT < 0.35 ? 1 : 0, 16, dt); w.ultra = damp(w.ultra, !menu && sim.ultraOn ? 1 : 0, sim.ultraOn ? 38 : 14, dt);
    w.won = damp(w.won, won ? 1 : 0, 6, dt);
    const fu = !menu && sim.flying ? sim.world - sim.flyAt : -1, down = fu > T.flyBeats - T.flyFall ? 1 : 0; w.fly = damp(w.fly, fu >= 0 && !down ? 1 : 0, down ? 9 : fu >= 0 ? 16 : 20, dt); this.glide = damp(this.glide, fu > 0.75 && !down ? 1 : 0, 6, dt);
    // stretch in the last moments of a fall, so the squash on touchdown has something to spend
    if (down && sim.y < 1.2) this.squashV += (1.2 - sim.y) * 40 * dt;
    if (sim.airborne && sim.vy < 0 && sim.y < 0.9 && !this.flip) this.squashV += (0.9 - sim.y) * 62 * dt;
    this.squashV += (-this.squash * 420 - this.squashV * 20) * dt; this.squash += this.squashV * dt;
    this.root.position.set(sim.x, sim.y, -w.strike * 0.85 + w.ultra * 0.35);
    const vx = sim.lane * 2.4 - sim.x; this.yaw = damp(this.yaw, -vx * 0.26, 22, dt); this.roll = damp(this.roll, -vx * 0.2, 18, dt);
    this.body.rotation.set(0, this.yaw, this.roll); const q = THREE.MathUtils.clamp(this.squash, -0.35, 0.35); this.body.scale.set(1 - q * 0.6, 1 + q, 1 - q * 0.6);
    if (this.flip > 0) this.flip = Math.max(0, this.flip - dt / 0.48);
    this.body.position.y = 0; const fl = this.flip > 0 ? (1 - this.flip) * Math.PI * 2 : 0;
    // the fan spins her like a top on the way up; then she lies on the wind and rocks
    const tw = fu >= 0 && fu < 1.15 ? 1 - (1 - fu / 1.15) ** 2.4 : 1, G = this.glide; this.body.rotation.y += tw < 1 ? tw * Math.PI * 2 * (sim.lane > 0 ? 1 : -1) : 0; this.body.rotation.z += G * (Math.sin(time * 2.7) * 0.10 + Math.sin(time * 1.3) * 0.05) - vx * 0.07 * G; this.body.rotation.x = -fl; if (fl) { this.body.position.y = 0.95 - Math.cos(fl) * 0.95; }

    // gallop: hind legs push, fronts reach; the body rocks like a rocking horse and the neck rocks against it
    const p = sim.world * Math.PI * 2, brace = 1 - w.ultra * 0.45, run = (menu ? 0.8 : 1) * brace;
    const { R, AIR, UL, HU, FL, WN, GR } = this;
    up(R, 'hips', Math.sin(p + 0.4) * 0.09 * run, 0, 0); up(R, 'neck', -0.08 + Math.sin(p + 1.2) * 0.13 * run, 0, 0); up(R, 'head', 0.04 - Math.sin(p + 1.6) * 0.1 * run, 0, 0); up(R, 'horn', 0, 0, 0);
    for (const k of ['FL', 'FR', 'BL', 'BR'] as const) {
      const a = p - PHASE[k] * Math.PI * 2, front = k[0] === 'F', s = Math.sin(a), c = Math.cos(a), lift = Math.max(0, c);
      leg(R, k[0] as 'F' | 'B', k[1] as 'L' | 'R', (front ? 0.06 : -0.08) + s * (front ? 0.78 : 0.72) * run, -(0.12 + lift * (front ? 1.45 : 1.1)) * run, (front ? 0.35 : 0.2) * lift * run);
    }
    // rising: fronts tucked, hinds stretched back; falling: fronts reach for the road, hinds tuck under
    const rise = THREE.MathUtils.clamp(sim.vy / 9, -1, 1), u = Math.max(0, rise), f = Math.max(0, -rise);
    up(AIR, 'hips', 0.22 * u - 0.16 * f, 0, 0); up(AIR, 'neck', -0.15 + 0.18 * u, 0, 0); up(AIR, 'head', 0.1 - 0.18 * f, 0, 0);
    if (sim.slamming) { up(AIR, 'hips', -0.45, 0, 0); legs(AIR, 'F', 0.35, 0, 0); legs(AIR, 'B', -0.8, -0.2, 0); up(AIR, 'neck', -0.3, 0, 0); }
    else { legs(AIR, 'F', 1.05 - f * 0.65, -2.1 + f * 1.7, 0.3); legs(AIR, 'B', -0.6 + f * 1.1, -0.25 - f * 1.0, 0.1); }
    if (down) { legs(AIR, 'F', 0.35, -0.2, 0); legs(AIR, 'B', 0.25, -0.35, 0); up(AIR, 'head', 0.15, 0, 0); }
    // on the wind: thrown up with legs together, then flat out like a glider, fronts reaching ahead and hinds trailing
    const wob = Math.sin(time * 5.3) * 0.09, wob2 = Math.sin(time * 4.1 + 1) * 0.09, up1 = 1 - G;
    up(FL, 'hips', 0.1 * up1 - G * 0.08, 0, 0); up(FL, 'neck', -0.1 * up1 - G * 0.35, G * wob2 * 0.5, 0); up(FL, 'head', 0.15 * up1 + G * 0.32, 0, 0);
    leg(FL, 'F', 'L', 0.6 * up1 + G * (1.35 + wob), -1.2 * up1 - G * 0.1, 0.2, G * 0.08); leg(FL, 'F', 'R', 0.6 * up1 + G * (1.35 - wob), -1.2 * up1 - G * 0.1, 0.2, G * 0.08);
    leg(FL, 'B', 'L', -0.3 * up1 - G * (1.3 + wob2), -0.6 * up1 - G * 0.1, 0, G * 0.06); leg(FL, 'B', 'R', -0.3 * up1 - G * (1.3 - wob2), -0.6 * up1 - G * 0.1, 0, G * 0.06);
    // horn jab: neck down and forward, the horn leading, tipped a little to the side of the strike
    const L = sim.strikeHand > 0, k = Math.min(1, sim.strikeT / 0.07), S = this.STK[L ? 0 : 1], g = L ? 1 : -1;
    up(S, 'hips', -0.12, 0, 0); up(S, 'neck', -0.62, g * 0.22 * k, 0); up(S, 'head', -0.45, g * 0.15 * k, g * 0.12 * k); legs(S, 'F', 0.45, -0.15, 0); legs(S, 'B', -0.45, -0.1, 0);
    this.poses[4] = S;
    // the rainbow beam: feet planted wide, neck low, the horn aimed straight down the road, trembling with the recoil
    const jit = Math.sin(time * 80) * 0.03;
    up(UL, 'hips', -0.06 + jit * 0.5, 0, 0); up(UL, 'neck', -0.32 + jit, 0, 0); up(UL, 'head', -0.55 - jit, 0, 0); legs(UL, 'F', 0.45, -0.05, -0.1, 0.12); legs(UL, 'B', -0.38, -0.2, 0, 0.1);
    up(HU, 'neck', 0.35, 0, 0); up(HU, 'head', -0.3, Math.sin(time * 30) * 0.3, Math.sin(time * 26) * 0.25);
    // won: she rears up, pawing the air, and tosses her head
    const paw = Math.sin(time * 8);
    up(WN, 'hips', 0.72, 0, 0); up(WN, 'neck', 0.15, 0, 0); up(WN, 'head', 0.1 + paw * 0.1, 0, 0); up(WN, 'horn', 0, 0, 0);
    leg(WN, 'F', 'L', 1.15 + paw * 0.35, -1.5 - paw * 0.3); leg(WN, 'F', 'R', 1.15 - paw * 0.35, -1.5 + paw * 0.3); legs(WN, 'B', -0.72, -0.05, 0.05);
    // "come on!": turned to us, she nods and waves one front hoof
    const sw = Math.sin(time * 9); up(GR, 'neck', 0.1, 0, 0); up(GR, 'head', 0.1 + sw * 0.14, 0, sw * 0.08); leg(GR, 'F', 'R', 1.25 + sw * 0.25, -1.05 + sw * 0.45, 0.2);
    const W = this.weights; W[0] = w.air; W[1] = w.fly; W[2] = w.slide; W[3] = w.shield; W[4] = w.strike; W[5] = w.ultra; W[6] = w.hurt; W[7] = w.won; W[8] = menu ? this.greet : 0;
    for (const key of NODES) {
      const r = R[key]; if (!r) continue; let x = r[0], y = r[1], z = r[2];
      for (let i = 0; i < 9; i++) { const a = W[i], o = this.poses[i][key]; if (o && a > 0.001) { x += (o[0] - x) * a; y += (o[1] - y) * a; z += (o[2] - z) * a; } }
      this.n[key].rotation.set(x, y, z);
    }
    // up and down with each bound; lying low when sliding; lifted onto her hind legs when rearing
    const bound = (Math.cos(p * 1) * 0.5 + 0.5) * 0.08 - 0.03;
    this.n.hips.position.y = this.restHips + bound * brace * (1 - w.air) * (1 - w.slide) * (1 - w.won) - w.slide * this.restHips * 0.62 - w.ultra * 0.05 + w.won * 0.3;
    this.n.hips.position.z = w.won * 0.3;
    // the horn brightens while she charges and fires
    if (this.horn) this.horn.emissiveIntensity = this.hornGlow * (1 + w.ultra * 3.5 + w.strike * 0.8 + w.shield * 0.6);
    // grounded: the patch under her tightens and fades with height
    const hgt = Math.min(1, sim.y / 2.2); this.shadow.position.set(sim.x, 0.02, this.root.position.z + 0.05); this.shadow.scale.set((1 + w.slide * 0.2) * (1 - hgt * 0.55), 1, (1 + w.slide * 0.2) * (1 - hgt * 0.55)); this.shadow.material.opacity = 0.62 * (1 - hgt * (0.72 - w.fly * 0.2));
    // horn swoosh
    const sa = sim.strikeT / 0.2; this.arc.visible = !menu && sa < 1; if (this.arc.visible) { this.arc.position.set(0, 1.15, -0.55); this.arc.rotation.z = (L ? 1 : -1) * (0.9 - sa * 1.6) + 0.2; this.arc.scale.setScalar(0.9 + sa * 0.45); this.arc.material.opacity = (1 - sa) ** 2 * (0.8 - w.fly * 0.45); }
    // shield bubble
    const bu = this.bubble.material.uniforms; bu.a.value = w.shield; bu.t.value = time; bu.hit.value = damp(bu.hit.value, 0, 9, dt); this.bubble.visible = w.shield > 0.02; this.bubble.scale.setScalar(0.75 + w.shield * 0.25 + bu.hit.value * 0.12);
    const blink = !menu && sim.phase === 'run' && sim.invulnT > 0 && sim.hurtT < T.invuln + 0.3 && !sim.ultraOn; this.root.visible = !blink || Math.floor(time * 14) % 2 === 0; this.shadow.visible = !menu || this.root.visible;
    this.trail.update(this.n.hoofFL, this.n.hoofFR, G * (this.root.visible ? 1 : 0), speed, time);
    // the wind blows from her nose to her tail, also when she turns round to face us in the menu
    const rdt = Math.min(dt, 1 / 30), gust = w.ultra; this.root.getWorldQuaternion(this.q); this.back.set(0, 0, 1).applyQuaternion(this.q).setY(0).normalize();
    this.tail.update(this.n.tailAnchor, this.back, rdt, time, speed, gust, this.root.visible);
    this.mane.update(this.n.maneAnchor, this.back, rdt, time + 1.7, speed, gust, this.root.visible);
  }
}

const FOLDS = 5;
/** Verlet ribbon in her five rainbow colours, one colour per lengthwise band. Narrow at the root, widening into soft folds. */
class Ribbon {
  private mesh: THREE.Mesh; private pts: THREE.Vector3[] = []; private old: THREE.Vector3[] = []; private tmp = new THREE.Vector3(); private anc = new THREE.Vector3();
  constructor(scene: THREE.Object3D, private seg: number, private len: number, private w0: number, private w1: number, private weight: number) {
    const g = new THREE.BufferGeometry(), S = seg; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S * FOLDS * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(S * FOLDS * 3), 3));
    const col = new Float32Array(S * FOLDS * 3), c = new THREE.Color();
    for (let i = 0; i < S; i++) for (let j = 0; j < FOLDS; j++) { c.set(RAINBOW[j]); col.set([c.r, c.g, c.b], (i * FOLDS + j) * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const idx: number[] = []; for (let i = 0; i < S - 1; i++) for (let j = 0; j < FOLDS - 1; j++) { const a = i * FOLDS + j, b = a + FOLDS; idx.push(a, a + 1, b, a + 1, b + 1, b); } g.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.5, emissive: '#5a3050', emissiveIntensity: 0.35 });
    rim(m, '#fff0f8', 0.35, 2.6);
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.castShadow = true; scene.add(this.mesh);
    for (let i = 0; i < S; i++) { this.pts.push(new THREE.Vector3(0, 1.2, i * len)); this.old.push(this.pts[i].clone()); }
  }
  update(anchor: THREE.Object3D, back: THREE.Vector3, dt: number, time: number, speed: number, blast: number, visible: boolean) {
    const a = anchor.getWorldPosition(this.anc), P = this.pts, O = this.old, seg = this.len;
    if (P[0].distanceToSquared(a) > 9) P.forEach((p, i) => { p.copy(a).addScaledVector(back, i * seg); O[i].copy(p); });
    P[0].copy(a); O[0].copy(a); const wind = 13 + speed * 1.5 + blast * 46, d2 = dt * dt;
    for (let i = 1; i < P.length; i++) {
      const p = P[i], o = O[i], vx = (p.x - o.x) * 0.945, vy = (p.y - o.y) * 0.945, vz = (p.z - o.z) * 0.945, u = i / P.length; o.copy(p);
      const sway = (Math.sin(time * 7.5 - i * 0.7) * 9 + Math.sin(time * 3.1) * 3) * u * d2;
      p.x += vx + sway * back.z + wind * back.x * d2; p.y += vy + (-this.weight + blast * 9 + Math.sin(time * 11 - i * 0.85) * (12 + blast * 16)) * d2; p.z += vz - sway * back.x + wind * back.z * d2;
    }
    for (let k = 0; k < 3; k++) for (let i = 1; i < P.length; i++) { const d = this.tmp.subVectors(P[i], P[i - 1]), l = d.length() || 1e-4; d.multiplyScalar((l - seg) / l); if (i === 1) P[i].sub(d); else { P[i].addScaledVector(d, -0.5); P[i - 1].addScaledVector(d, 0.5); } if (P[i].y < 0.08) P[i].y = 0.08; }
    const g = this.mesh.geometry, pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.length; i++) {
      const u = i / (P.length - 1), wd = this.w0 + (this.w1 - this.w0) * Math.min(1, u * 1.35), tw = Math.sin(time * 5 - i * 0.55) * 0.3 * u, ct = Math.cos(tw), st = Math.sin(tw);
      for (let j = 0; j < FOLDS; j++) { const v = (j / (FOLDS - 1)) * 2 - 1, fold = Math.cos(v * 4.4 + Math.sin(time * 4 - i * 0.5) * 0.7) * 0.036 * (0.35 + u), x = v * wd; pos.setXYZ(i * FOLDS + j, P[i].x + ct * x - st * fold, P[i].y + st * x + ct * fold, P[i].z + (1 - v * v) * 0.06 * u); }
    }
    pos.needsUpdate = true; g.computeVertexNormals(); this.mesh.visible = visible;
  }
}
/** Two thin threads of sparkle drawn off her front hooves while she glides. */
class Trail {
  private readonly N = 16; private hist: THREE.Vector3[][] = [[], []]; private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private p = new THREE.Vector3();
  constructor(scene: THREE.Object3D) {
    const N = this.N, g = new THREE.BufferGeometry(), uv = new Float32Array(N * 8), idx: number[] = [];
    for (let h = 0; h < 2; h++) for (let i = 0; i < N; i++) { const k = (h * N + i) * 2; uv.set([0, i / (N - 1), 1, i / (N - 1)], k * 2); if (i) idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    for (const h of this.hist) for (let i = 0; i < N; i++) h.push(new THREE.Vector3());
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { a: { value: 0 }, t: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; uniform float a,t; vec3 hue(float h){ return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); } void main(){ float x=1.-abs(v.x*2.-1.), k=x*smoothstep(0.,.08,v.y)*pow(clamp(1.-v.y,0.,1.),1.4)*(.75+.25*sin(v.y*22.-t*30.))*a*.6; gl_FragColor=vec4(mix(hue(fract(v.y*.9-t*.5)),vec3(1.),.45)*k,k*.6); }' }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  update(l: THREE.Object3D, r: THREE.Object3D, a: number, speed: number, t: number) {
    const N = this.N, u = this.mesh.material.uniforms; [l, r].forEach((o, h) => { const H = this.hist[h], q = H.pop()!; o.getWorldPosition(this.p); q.copy(this.p); H.unshift(q); if (!this.mesh.visible) for (const p of H) p.copy(q); });
    u.a.value = a; u.t.value = t; this.mesh.visible = a > 0.02; if (!this.mesh.visible) return; const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let h = 0; h < 2; h++) for (let i = 0; i < N; i++) { const p = this.hist[h][i], w = 0.028 + i * 0.004, k = (h * N + i) * 2, z = p.z + i * Math.min(0.3, speed / 60); pos.setXYZ(k, p.x - w, p.y, z); pos.setXYZ(k + 1, p.x + w, p.y + 0.01, z); }
    pos.needsUpdate = true;
  }
}
