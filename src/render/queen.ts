import * as THREE from 'three';
import { LANE_W } from '../contracts.ts';
import type { Entity, Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import type { BossFx } from './bossfx.ts';
import { Befriend } from './befriend.ts';
import { limbs, type Limb } from './limb.ts';
import { patch, rim } from './materials.ts';

const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const A = new THREE.Vector3(), O = new THREE.Vector3(), M = new THREE.Matrix4(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), E = new THREE.Euler(), FLASH = new THREE.Color('#ffc4ee'), CYAN = new THREE.Color('#38c8ff'), HOT = new THREE.Color('#ff2fa8');
/** Keeps Noxa violet in the cool teal light of her castle (a warmer tint turned her arms beige). */ const WARM = new THREE.Color(1.2, 0.92, 1.08);
const rot = (o: THREE.Object3D | undefined, x: number, y: number, z: number) => { if (o) o.rotation.set(x, y, z); };
/** World position and talon direction of one hand; `aim` blends poses one over the other. */
interface Hand { p: THREE.Vector3; r: THREE.Vector3; open: number }
/** What breaks off her, and in which rage. */
const BREAKS: [string, number][] = [['tipR', 1], ['pauldR', 1], ['plateL', 2], ['pauldL', 2], ['plateR', 3], ['tipL', 3]];
interface Piece { o: THREE.Object3D; parent: THREE.Object3D; base: THREE.Vector3; at: number; gone: boolean; t: number; v: THREE.Vector3; w: THREE.Vector3 }
/** Seconds of her entrance: out of the clouds, the leap onto the deck, the roar. */
const RISE = 0.85, LEAP = 1.45, ROAR = 2.5;
/** Seconds of her death: the cracks turn turquoise from the heart outward, and here the light she had stolen breaks out; what is left goes dark and falls. */
const FREE = 1.9, TURQ = new THREE.Color('#2ff5e4');

/** The Queen: rears up at the end of the road, holds on to both parapets and leaves the lanes free under her. */
export class Queen {
  /** Height of her chest over the road. */ readonly HOME = 5.9;
  /** Where shots and rays leave, her face and her heart, in the world. */ readonly muzzle = new THREE.Vector3(); readonly face = new THREE.Vector3(0, 9, -T.bossRel); readonly heart = new THREE.Vector3();
  /** Where a blow lands: the face, or the heart once it lies open. */ readonly target = new THREE.Vector3(0, 9, -T.bossRel);
  /** Distance to the hero as drawn. */ rel = 0;
  private friend?: Befriend;
  private W: Record<string, THREE.Object3D | undefined> = {}; private B: Record<string, THREE.Vector3> = {}; private limbs: Limb[]; private pieces: Piece[] = []; private loose = new THREE.Group();
  private mats: { m: THREE.MeshStandardMaterial; c: THREE.Color; e: number; k: 'eye' | 'heart' | 'glow' | 'skin' }[] = [];
  private u = { uHeat: { value: 0.2 }, uCrack: { value: 0 }, uCrackT: { value: 0 }, uFree: { value: 0 }, uAsh: { value: 0 } };
  private hands: Hand[] = [0, 1].map(() => ({ p: new THREE.Vector3(), r: new THREE.Vector3(), open: 0 }));
  private s = { on: false, t: 0, age: 9, y: 0, x: 0, vx: 0, hurt: 0, stage: 0, crack: 0, dive: 0, lean: 0, slam: 9, roar: 9, landed: false, S: 2.08, raged: false, ringed: 0, freed: new THREE.Vector3() };
  private sweep: Entity | null = null; private side = 1; private ln: Entity | null = null;
  constructor(readonly o: THREE.Object3D, scene: THREE.Object3D, readonly fx: BossFx) {
    o.updateMatrixWorld(true); const inv = o.matrixWorld.clone().invert(); o.traverse(n => { this.W[n.name] = n; this.B[n.name] = n.position.clone(); }); this.limbs = limbs(o, ['1'], 'arm'); this.loose.name = 'queen-loose'; scene.add(this.loose);
    const seen = new Set<THREE.MeshStandardMaterial>(), heart = this.B.core ?? new THREE.Vector3(0, -0.14, 0.82);
    o.traverse((m: any) => {
      if (!m.isMesh) return; seen.add(m.material); if (m.geometry.attributes.aRest) return;
      // where each point sits on the whole body at rest: the cracks run on from one part to the next
      const p = m.geometry.attributes.position, r = new Float32Array(p.count * 3); M.multiplyMatrices(inv, m.matrixWorld); for (let i = 0; i < p.count; i++) { A.fromBufferAttribute(p, i).applyMatrix4(M); A.toArray(r, i * 3); } m.geometry.setAttribute('aRest', new THREE.BufferAttribute(r, 3));
    });
    for (const m of seen) {
      if (m.name === 'hide' || m.name === 'shell') {
        rim(m, '#C9FFF0', m.name === 'hide' ? 0.28 : 0.2, 2.6); m.color.multiply(WARM); /* Noxa's arms and horns are thin: a strong rim would turn them white */
        patch(m, 'cracks', s => {
          Object.assign(s.uniforms, this.u); s.uniforms.uHeart = { value: heart };
          s.vertexShader = 'attribute vec3 aRest; varying vec3 vRest;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = aRest;');
          s.fragmentShader = /* glsl */`varying vec3 vRest; uniform float uHeat, uCrack, uCrackT, uFree, uAsh; uniform vec3 uHeart;
            float qh(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
            float qn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0.,1.); return mix(mix(mix(qh(i),qh(i+e.yxx),f.x),mix(qh(i+e.xyx),qh(i+e.yyx),f.x),f.y),mix(mix(qh(i+e.xxy),qh(i+e.yxy),f.x),mix(qh(i+e.xyy),qh(i+e.yyy),f.x),f.y),f.z); }
            ` + s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`${m.name === 'hide' ? 'outgoingLight += vColor.rgb * smoothstep(.32, .95, vColor.r) * uHeat;' : ''}
            outgoingLight *= mix(vec3(.66, .54, .74), vec3(1.16, 1.04, 1.02), smoothstep(-1.1, 1.7, vRest.y + vRest.z * .35)); // deep below, warm where the sky reaches her
            outgoingLight = mix(outgoingLight, vec3(.05, .045, .075) + dot(outgoingLight, vec3(.3, .5, .2)) * .35, uAsh);
            if (uCrack > .001) { vec3 q = vRest + 40.; float n = qn(q * 1.25) * .66 + qn(q * 3.3) * .34, w = .006 + .014 * uCrack, aa = fwidth(n), d = length(vRest - uHeart) * .17 + (qn(q * .9) - .5) * .5;
              float face = 1. - .75 * smoothstep(.5, 1.2, vRest.y) * smoothstep(.7, 1.3, vRest.z), on = smoothstep(d, d + .22, uCrack * 1.15) * face, l = 1. - smoothstep(w, w + max(aa * 1.3, .012), abs(n - .5)), g = 1. - smoothstep(0., .07, abs(n - .5)), p = .8 + .2 * sin(uCrackT * 5. - d * 9.);
              float fr = smoothstep(d, d + .16, uFree * 1.3); p *= 1. - uAsh * .85;
              outgoingLight = mix(outgoingLight, mix(vec3(1.5, .16, .85) + vec3(.35, .55, .35) * uCrack * uCrack, vec3(.45, 1.6, 1.5), fr), l * on * .95 * p) + mix(vec3(.55, .02, .30), vec3(.03, .75, .70), fr) * g * on * p * (.12 + .5 * uCrack); }
            #include <opaque_fragment>`);
        });
      }
      const k = m.name === 'eye' ? 'eye' : m.name === 'heart' ? 'heart' : m.name === 'bioGlow' ? 'glow' : 'skin'; if (k === 'glow') m.emissiveIntensity *= 0.8;
      if (m.emissive) this.mats.push({ m, c: m.emissive.clone(), e: m.emissiveIntensity, k });
    }
    for (const [n, at] of BREAKS) { const p = this.W[n]; if (p) this.pieces.push({ o: p, parent: p.parent!, base: p.position.clone(), at, gone: false, t: 9, v: new THREE.Vector3(), w: new THREE.Vector3() }); }
  }
  off() { if (!this.s.on) return; this.s.on = false; this.mend(0); this.fx.off(); }
  /** Whole again, except for what she lost in the phases before `stage`. */
  private mend(stage: number) { for (const p of this.pieces) { p.parent.add(p.o); p.o.position.copy(p.base); p.o.rotation.set(0, 0, 0); p.o.scale.setScalar(1); p.gone = p.at <= stage; p.t = 9; p.o.visible = !p.gone; } }
  private snap(p: Piece, power = 1) {
    if (p.gone) return; p.gone = true; p.t = 0; this.loose.attach(p.o); const g = p.o.name.endsWith('L') ? 1 : -1;
    p.v.set(g * (4 + Math.random() * 3) * power, (7 + Math.random() * 3) * power, 5 + Math.random() * 3); p.w.set(Math.random() * 6 - 3, Math.random() * 6 - 3, g * -(3 + Math.random() * 3));
  }
  /** Blend a hand toward a place in the world; `r` turns the hand, whose talons point down at rest. */
  private hand(i: number, k: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, open = 0) { if (k <= 0) return; const h = this.hands[i], g = i ? -1 : 1; k = Math.min(1, k); A.set(x, y, z); h.p.lerp(A, k); A.set(rx, ry * g, rz * g); h.r.lerp(A, k); h.open += (open - h.open) * k; }

  /** `shot` = beats until she fires, `snap` = 1 at the moment of firing, fading to 0. */
  update(sim: Sim, time: number, shot: number, snap: number) {
    const b = sim.boss!, s = this.s, { W, B, o, fx } = this, dt = clamp(sim.time - s.t, 0, 0.1), H = this.HOME; s.t = sim.time; // the hit-stop holds her too
    const dying = b.state === 'dying', d = dying ? b.t : 0, raging = b.state === 'rage', world = sim.world;
    if (!s.on) { Object.assign(s, { on: true, age: b.state === 'in' ? 0 : 9, y: H, x: b.x, vx: 0, hurt: 0, stage: b.phase, crack: b.phase * 0.26, dive: 0, lean: 0, slam: 9, roar: 9, landed: b.state !== 'in', raged: false, ringed: 0 }); s.freed.set(0, 0, 0); this.rel = b.rel; this.sweep = this.ln = null; this.mend(b.phase); }
    const to = (a: number, c: number, k: number) => a + (c - a) * (1 - Math.exp(-k * dt)); s.age += dt; s.slam += dt; s.roar += dt; fx.begin(time, sim.dist);
    const last = b.phase === b.phases - 1 && b.phases > 1;

    // ───────── what the simulation is up to
    let wave: Entity | null = null, sweep: Entity | null = null, aim = 0, burn = 0, ri = 0;
    if (!dying && !raging) for (const e of sim.entities) {
      if (e.state !== 'idle' || e.beat < sim.level.bossBeat) continue; // the last blows of the road before her are not hers
      if (e.kind === 'wave' && !e.lane && e.beat - world > -0.7 && (!wave || e.beat < wave.beat)) wave = e;
      else if (e.kind === 'sweep' && !e.lane && e.beat - world > -0.9 && e.beat - world < T.sweepLead + 0.5 && !sweep) sweep = e;
      else if (e.kind === 'ray' && e.hop > 0) { const f = e.fired ? smooth(world - e.beat, 0, 0.12) * smooth(e.beat + T.rayTime - world, 0, 0.22) : 0; aim = Math.max(aim, e.hop * (e.fired ? smooth(e.beat + T.rayTime - world, 0, 0.4) : 1)); burn = Math.max(burn, f); }
    }
    const L = b.lunge; if (L && L !== this.ln) this.ln = L; if (sweep && sweep !== this.sweep) { this.sweep = sweep; this.side = Math.round(sweep.beat) & 4 ? 1 : -1; } if (!sweep) this.sweep = null;

    // ───────── entrance: a shape in the clouds, a leap, both claws on the parapets, the roar
    const enter = s.age < ROAR && !dying && !raging, rise = enter ? smooth(s.age, 0, RISE) : 1, leap = enter ? clamp((s.age - RISE * 0.9) / (LEAP - RISE * 0.9), 0, 1) : 1, roar0 = enter ? smooth(s.age, LEAP + 0.05, LEAP + 0.3) * (1 - smooth(s.age, ROAR - 0.45, ROAR)) : 0;
    if (enter && !s.landed && leap >= 1) { s.landed = true; s.slam = 0; s.roar = 0; }

    // ───────── rage: thrown back, something breaks off, then she roars it out
    if (raging && !s.raged) { s.raged = true; s.stage = b.phase; } if (!raging) s.raged = false;
    if (raging && b.t > 0.1) for (const p of this.pieces) if (p.at <= b.phase && !p.gone) { this.snap(p); fx.ring(p.o.position, 7, 0.5); }
    const reel = raging ? smooth(b.t, 0, 0.12) * (1 - smooth(b.t, 0.7, 1.15)) : 0, roar1 = raging ? smooth(b.t, 0.95, 1.25) * (1 - smooth(b.t, 2.0, 2.5)) : 0; if (raging && b.t > 1.15 && s.ringed !== b.phase) { s.ringed = b.phase; s.roar = 0; s.slam = 0; }
    const roar = Math.max(roar0, roar1), stage = s.stage, sick = stage / 3; s.crack = to(s.crack, dying ? 0.78 + 0.3 * smooth(d, 0.2, 1.6) : stage * 0.26 + (raging ? 0.12 : 0), raging ? 1.6 : 3);
    if (s.roar < 0.02 && s.roar + dt >= 0.02 || s.roar === 0) fx.ring(this.face, 26, 0.95);

    // ───────── wind-ups, all 0..1
    const until = wave ? wave.beat - T.waveLead - world : 9, up = wave ? smooth(1.5 - until, 0, 1.05) * (until > 0 ? 1 : 0) : 0, down = wave && until <= 0 ? smooth(-until, 0, 0.16) * (1 - smooth(-until, 0.4, 1.2)) : 0, falling = wave && until < 0.12 ? 1 : 0;
    if (wave && until <= 0 && s.slam > 1.2) s.slam = 0;
    const su = this.sweep ? 1 - (this.sweep.beat - world) / T.sweepLead : 0, cock = this.sweep ? smooth(su, -0.12, 0.42) * (1 - smooth(su, 1.22, 1.42)) : 0, swing = clamp((su - 0.72) / 0.28, 0, 2);
    const u = L ? 1 - (L.beat - world) / T.lungeLead : 0, road = L ? L.d - sim.dist : 99, rear = L ? smooth(u, 0, 0.18) * (1 - smooth(u, 0.28, 0.5)) : 0; s.dive = L ? smooth(u, last ? 0.12 : 0.26, 0.74) : to(s.dive, 0, 4.5);
    const calm = !L && !this.sweep && !wave && !aim && !dying && !raging, ch = shot < 1.4 && calm ? 1 - Math.max(0, shot) / 1.4 : 0, open = ch * ch * (3 - 2 * ch);
    const h = Math.max(0, 1 - b.hitT / 0.5), kick = dying ? 0 : h * h; if (b.hitT < 0.05 && this.rel < 16) s.hurt = 1; s.hurt = to(s.hurt, 0, 1.7);
    const throe = smooth(d, 0, 0.14), burst = smooth(d, 0.3, 1.5), fall = Math.max(0, d - FREE - 0.15), tip = smooth(d, FREE - 0.1, 3.0), free = smooth(d, 0.55, FREE), ash = 0; // set free, she does not turn to ash
    s.lean = to(s.lean, last && !L && !raging ? 1 : 0, 2);

    // ───────── the body
    const breath = Math.sin(time * (1.25 + sick * 0.8)), limp = sick * Math.max(0, Math.sin(time * 1.9) * Math.sin(time * 4.3) - 0.45) * 1.6;
    s.S = mix(2.08, 1.9, s.dive); const S = s.S;
    let goal = T.bossRel; if (this.sweep) goal = mix(T.bossRel, 12.5, smooth(su, 0, 0.8) * (1 - smooth(su, 1.15, 1.5))); else if (!L) goal = Math.max(T.bossRel, b.rel);
    if (enter) this.rel = mix(58, T.bossRel, leap * leap * (3 - 2 * leap)); else if (dying) this.rel += dt * (3 + fall * 9); else this.rel = to(this.rel, goal, s.hurt > 0.1 ? 5 : this.sweep ? 12 : 3.2);
    const vx = (b.x - s.x) / Math.max(dt, 1e-3); s.x = b.x; s.vx = to(s.vx, clamp(vx, -8, 8), 5);
    const shake = (dying ? throe * (1 - smooth(d, FREE, FREE + 0.3)) * (0.10 + 0.16 * burst) : 0) + kick * 0.2 + reel * 0.16 + roar * 0.07 + burn * 0.05, thud = Math.exp(-s.slam * 7) * Math.min(1, s.slam * 30);
    const sway = Math.sin(time * 0.95) * (0.035 + 0.075 * sick), lx = L || this.sweep ? 0 : clamp(b.x, -2.4, 2.4) * 0.75;
    let y = H + breath * 0.16 - thud * 0.75 + up * 0.9 - down * 1.15 + roar * 0.8 + reel * 0.7 - aim * (1 - burn) * 0.1 - s.lean * 0.35 - cock * 0.7 + rear * 1.1 - fall * fall * 6.5 + throe * 0.5;
    if (enter) y = mix(-30, 4.5, rise) * (1 - leap) + leap * y + Math.sin(leap * Math.PI) * 5.5;
    const back = kick * 0.16 + reel * 0.34 + roar * 0.17 + up * 0.22 + aim * (1 - burn) * 0.15 + open * 0.08 + rear * 0.26 + s.lean * 0.12 + throe * 0.22 + tip * 1.05 + s.hurt * 0.3 * (1 - s.dive);
    o.rotation.set(0.06 - back + down * 0.30 + burn * 0.12 + snap * 0.07 + cock * 0.10 + s.dive * (last ? -0.12 : 0.62) - s.hurt * 0.15 * s.dive + (1 - leap) * 0.35, this.side * cock * mix(0.42, -0.34, smooth(swing, 0, 1.6)), -s.vx * 0.012 + sway + limp * Math.sin(time * 43) * 0.03 + Math.sin(time * 14) * s.hurt * 0.06 + Math.sin(d * 19) * throe * (1 - tip) * 0.07 + tip * 0.22);
    o.scale.setScalar(S * (1 + kick * 0.03 + burst * 0.03)); o.position.set(lx + Math.sin(time * 71) * shake, y + Math.cos(time * 83) * shake * 0.7, -this.rel - kick * 1.2 - reel * 2.2 + snap * 0.5 + burn * 0.6 + down * 1.4);
    if (s.dive > 0.001) { // in the air what matters is where the face, or in the end the heart, meets him: the rest of her follows from that
      const e = L ? Math.min(1, u / 0.84) : 1, near = L ? mix(T.bossRel - 4 + 1.5 * rear, road + (last ? 1.9 : 1.6), e ** (last ? 1.35 : 1.8)) : 0, low = sim.aloft || !L ? 0 : smooth(9 - road, 0, 8); if (L) this.rel = near + 4 * s.dive;
      A.copy(last ? O.set(0, -0.1, 1.1) : O.set(0, 1.45, 1.9)).multiplyScalar(S).applyEuler(o.rotation); const k = L ? s.dive : 0;
      if (k) { o.position.x = mix(o.position.x, b.x - A.x, k); o.position.y = mix(o.position.y, 5.05 - A.y + low * 7, k); o.position.z = mix(o.position.z, -near - A.z, k); }
      else o.position.y = mix(o.position.y, 4.4 + s.hurt * 2, s.dive);
    }
    { const q = 1 + breath * 0.012 + aim * 0.02; W.body?.scale.set(q, 1 + breath * 0.008, q); }
    o.visible = !(dying && d > 4.1);

    // ───────── head and jaw: she never takes her eyes off him
    const shock = Math.max(kick, reel, throe * (1 - burst * 0.4), s.hurt > 0.3 ? 1 : 0), look = clamp(Math.atan2(sim.x - o.position.x, Math.max(8, this.rel)) * 1.1, -0.4, 0.4), gape = Math.max(roar, aim * (0.55 + 0.45 * burn), throe * 0.9), blink = Math.pow(Math.max(0, Math.sin(time * 0.9)), 60);
    rot(W.head, 0.12 + back * 0.5 - open * 0.14 + snap * 0.2 - roar * 0.42 - shock * 0.32 - aim * (1 - burn) * 0.20 + burn * 0.10 - up * 0.1 + down * 0.05 - s.dive * (last ? 0.62 : 0.34) - s.lean * 0.34 - tip * 0.4 + breath * 0.02 + limp * 0.12, look * (1 - shock) - o.rotation.y * 0.8, -sway * 0.7 + sick * 0.06 * Math.sin(time * 1.3) + s.lean * 0.16 + roar * Math.sin(time * 38) * 0.025 + limp * Math.sin(time * 47) * 0.05);
    rot(W.jaw, 0.04 + open * 0.44 + snap * 0.3 + gape * 1.05 + shock * 0.25 + s.dive * 0.75 + up * 0.25 + s.lean * (0.14 + breath * 0.06) + roar * Math.sin(time * 40) * 0.05, 0, 0);
    rot(W.hornL, 0, 0, shock * 0.05); rot(W.hornR, 0, 0, -shock * 0.05 - (stage > 0 ? 0.09 : 0)); rot(W.abdomen, 1.30 + Math.sin(time * 1.1 - 1) * 0.06 + kick * 0.2 - tip * 0.7, 0, Math.sin(time * 0.95 - 0.7) * 0.08);

    // ───────── mantle: spread wide to threaten, drawn in to strike, sagging as she fails
    const spread = 0.06 + breath * 0.045 + open * 0.1 + roar * 0.34 + up * 0.30 + rear * 0.3 + kick * 0.2 + reel * 0.3 + aim * 0.16 + throe * 0.25 - tip * 0.35 - down * 0.16 - snap * 0.12 - s.lean * 0.12 + (1 - leap) * 0.25, fold = -0.04 + Math.sin(time * 1.25 - 0.8) * 0.04 + down * 0.2 + s.dive * (last ? 0.12 : 0.5) + cock * 0.1 - roar * 0.14 - tip * 0.5;
    rot(W.wingL, 0, -fold, spread - (stage > 1 ? 0.10 + limp * 0.1 : 0)); rot(W.wingR, 0, fold, -spread + (stage > 0 ? 0.14 * sick * 3 / 2 : 0) + limp * 0.08);

    // ───────── hands, in the world: at rest they hold the parapets on either side of the road
    o.updateMatrixWorld(true); const zz = o.position.z;
    for (let i = 0; i < 2; i++) {
      const g = i ? -1 : 1, hd = this.hands[i], ph = time * 1.1 + i * 2.1, weak = i ? sick : sick * 0.4; // she drags herself along, one hand after the other
      const step = calm || open ? Math.pow(Math.max(0, Math.sin(world * Math.PI / 2 + i * Math.PI)), 5) : 0;
      hd.p.set(g * (6.9 + weak * 0.3), 3.35 + step * 1.3, zz + 3.6 + step * 1.6 - (1 - step) * 0.4); hd.r.set(-0.42 - step * 0.3, 0.1 * g, 0.12 * g); hd.open = -0.25 + step * 0.6 + Math.sin(ph * 2) * 0.03;
      this.hand(i, 1 - leap, g * 11.5, y + 6 - leap * 4, zz + 7, -1.2, 0, 0.5, 0.7);
      this.hand(i, open * 0.55, g * 7.6, 4.6, zz + 5.2, -0.9, 0, 0.3, 0.5); this.hand(i, roar * (i ? 0.35 : 0.8), g * 10.5, 7.5 + Math.sin(time * 34 + i) * 0.12, zz + 5.5, -1.7, 0, 0.55, 0.85);
      this.hand(i, up, g * 9.2, 11.2 + Math.sin(time * 40 + i) * 0.08 * up, zz + 5.4, -2.2, 0, 0.25, 0.9); this.hand(i, falling, g * 3.1, 2.7, zz + 6.6, -0.55, 0, 0.05, 0.25 - down * 0.2); if (wave && until < -0.4) this.hand(i, smooth(-until, 0.4, 1.0), g * 6.9, 3.35, zz + 3.2, -0.42, 0.1, 0.12, -0.25);
      this.hand(i, aim * 0.9 * (1 - s.dive), g * (8.8 + burn * 0.8), 6.2 + burn * 0.9, zz + 4.4, -1.35, 0, 0.45, 0.75);
      if (this.sweep) {
        const me = g === this.side, k = cock; if (!me) this.hand(i, k, g * 6.9, 3.3, zz + 5.4, -0.5, 0.1, 0.12, -0.3);
        else { // drawn far out to the side, held there, then straight across at head height; passes him on the beat
          const X = 11.5, q = swing <= 1 ? swing ** 1.5 : 1 + (swing - 1) * 1.5, x = g * X * (1 - q) + sim.x * clamp(q, 0, 1) * (q < 1 ? 1 : 2 - q), arc = 1 - Math.min(1, Math.abs(x) / X) ** 2, w = smooth(su, 0.5, 0.74);
          this.hand(i, k, x + g * 1.2 * (1 - w) * smooth(su, 0.2, 0.6), mix(6.4, 3.9, w), mix(-6.5, -1.3, arc * w), mix(-1.2, -0.1, w), 0, mix(0.7, -1.45, w), mix(0.85, 0.2, w));
        }
      }
      this.hand(i, rear, g * 9.5, y + 5, zz + 4, -1.8, 0, 0.5, 0.9);
      if (s.dive > 0.01) { if (last) this.hand(i, s.dive, o.position.x + g * 8.2, o.position.y + 1.6 + breath * 0.3, zz - 0.5, -1.2, 0, 0.9, 0.7); else this.hand(i, s.dive, o.position.x + g * 4.6, o.position.y + 0.9 - g * i * 0.4, zz + 6.2, -1.45, 0, 0.1, 0.65 + Math.sin(time * 21 + i) * 0.1); }
      this.hand(i, Math.max(kick * 0.55, reel, s.hurt * 0.8), g * 10.2, o.position.y + 4.5 + Math.sin(time * 29 + i) * 0.4, zz + 3.5, -1.7, 0, 0.6, 1);
      if (last && !L) this.hand(i, s.lean * (1 - kick) * (1 - s.dive) * (i ? 0.85 : 0.2), g * 6.6, 3.0 - i * 0.5 + Math.max(0, Math.sin(time * 0.8)) * 0.5, zz + 2.9, -0.35, 0, 0.35, -0.1);
      if (dying) { this.hand(i, throe * (1 - smooth(d, FREE - 0.3, FREE + 0.2)), g * 10.4, o.position.y + 5 + Math.sin(time * 31 + i * 2) * 0.7, zz + 3, -1.9, 0, 0.7, 1); this.hand(i, tip, g * 6.3, Math.max(2.9, o.position.y + 2) - Math.max(0, fall - 0.55) * 26, zz + 9.5, -1.25, 0, 0.05, 0.2); } // claws at the parapets as she goes, and loses them
      const lb = this.limbs[i], c = W[i ? 'clawR' : 'clawL'], arm = W[i ? 'armR1' : 'armL1'], shin = W[i ? 'shinR1' : 'shinL1']; if (!lb || !c || !arm || !shin) continue;
      A.copy(hd.p); arm.parent!.worldToLocal(A); lb.reach(A); QA.copy(o.quaternion).multiply(W.body!.quaternion).multiply(arm.quaternion).multiply(shin.quaternion).invert(); c.quaternion.copy(QA.multiply(QB.setFromEuler(E.set(hd.r.x, hd.r.y, hd.r.z))));
      c.scale.setScalar(this.sweep && g === this.side ? 1 - 0.2 * smooth(su, 0.5, 0.74) * cock : 1);
      const f = hd.open + Math.sin(ph * 1.7) * 0.05; rot(W[i ? 'fingR' : 'fingL'], -f * 0.8, 0, 0); rot(W[i ? 'thumbR' : 'thumbL'], f * 0.8, 0, 0);
    }

    // ───────── what has come off her
    if (dying) this.pieces.forEach((p, i) => { if (d > 0.35 + i * 0.2) this.snap(p, 1.25); });
    for (const p of this.pieces) if (p.gone && p.t < 9) { p.t += dt; p.v.y -= 15 * dt; p.o.position.addScaledVector(p.v, dt); p.o.rotation.x += p.w.x * dt; p.o.rotation.y += p.w.y * dt; p.o.rotation.z += p.w.z * dt; if (p.t > 2.6) { p.t = 9; p.o.visible = false; } }

    // ───────── light
    const beat = Math.pow(1 - (world % 1), 2.5), flash = (b.hitT < 0.13 && !dying ? 1 : 0) + (dying && d < 0.32 && Math.sin(d * 70) > 0.2 ? 0.8 : 0) + (reel > 0.3 && b.t < 0.16 ? 0.8 : 0), hot = 1 + open * 0.6 + snap * 0.4 + Math.max(roar, up, aim, rear, s.dive, cock) * 0.45 + sick * 0.35;
    this.u.uHeat.value = 0.10 + open * 0.16 + sick * 0.10 + Math.max(up, aim) * 0.16 + burst * 0.5; this.u.uCrack.value = s.crack; this.u.uCrackT.value = time * (1 + sick) % 600; this.u.uFree.value = free; this.u.uAsh.value = ash;
    for (const x of this.mats) {
      if (flash > 0 && x.k !== 'heart') { x.m.emissive.copy(x.c).lerp(FLASH, 0.75); x.m.emissiveIntensity = x.k === 'skin' ? 0.13 * flash : x.e; continue; }
      x.m.emissive.copy(x.c); if (free > 0 && x.k !== 'skin') x.m.emissive.lerp(TURQ, x.k === 'heart' ? free : smooth(d, 1.1, FREE)); x.m.emissiveIntensity = (1 - ash * (x.k === 'skin' ? 0 : 0.92)) * x.e * (x.k === 'heart' ? 0.8 + sick * 0.55 + beat * 0.35 + aim * 0.5 + burst * 0.6 : x.k === 'eye' ? hot * (1 - blink * 0.8) * (1 - s.lean * 0.25) : hot);
    }
    (this.friend ??= new Befriend(this.o)).apply(dying ? smooth(d, 0.9, FREE + 0.4) : 0);
    if (W.core) { const c = 1 + beat * 0.09 * (1 + sick) + aim * 0.14 + burst * 0.35; W.core.scale.setScalar(c); W.core.rotation.y = time * 0.5; }
    o.updateMatrixWorld(true); W.muzzle?.getWorldPosition(this.muzzle); W.core?.getWorldPosition(this.heart); if (W.head) this.face.set(0, 0.55, 1.25).applyMatrix4(W.head.matrixWorld); this.target.copy(last || dying ? this.heart : this.face);

    // ───────── attacks as light
    if (!dying && !raging) for (const e of sim.entities) if (e.kind === 'ray' && e.state === 'idle' && e.hop > 0 && e.beat >= sim.level.bossBeat) fx.ray(ri++, e.lane, this.rel - 1, e.hop, e.fired ? smooth(world - e.beat, 0, 0.1) * smooth(e.beat + T.rayTime - world, 0, 0.2) : 0, this.muzzle);
    if (wave && until <= 0) { const z = -(wave.d - sim.dist), left = wave.beat - world, from = -T.bossRel + 7; fx.wave(Math.max(z, from), from - 1, smooth(-until, 0, 0.12) * (1 - smooth(-left, 0.15, 0.6))); } else fx.wave(0, 0, 0);
    if (this.sweep) { const left = this.sweep.beat - world; fx.sweep(-left * 8, smooth(T.sweepLead - left, 0.1, 0.8) * smooth(left, -0.1, 0.12), this.side); } else fx.sweep(0, 0, 1);
    { const m = Math.max(aim * (1 - burn * 0.35), open * (1 - snap)); A.copy(this.muzzle); fx.mouth(A, m, aim > 0.01 ? 2.2 + aim * 1.6 : 1.5 + open * 0.8, aim > 0.01 ? HOT : CYAN); }
    A.copy(this.heart); A.z += 0.9 * S * 0.5 - smooth(d, FREE - 0.1, FREE + 0.05) * 9; /* the flash is behind her: she stands dark against it */ fx.core(A, dying ? (0.45 + burst * 0.5) * (1 - smooth(d, FREE + 0.25, FREE + 1.3)) : (0.10 + 0.22 * stage) * (1 + beat * 0.35) + aim * 0.25, dying ? 4 + burst * 10 + smooth(d, FREE - 0.05, FREE + 0.2) * 26 : 2.1 + stage * 0.75, dying ? burst : 0, free);
    // behind her: a dark red glow she rises out of, then a pale one that lifts her off the sky; when she breaks, the whole horizon
    if (dying) { const f = smooth(d, FREE - 0.06, FREE + 0.12) * (1 - smooth(d, FREE + 0.8, 4.9) * 0.85) * (1 - smooth(d, 4.6, 5.6)); A.set(o.position.x * 0.5, 9, -78); fx.clouds(A, Math.max(0.45 * (1 - smooth(d, 0, 0.4)), f * 1.05), 34 + smooth(d, FREE - 0.1, FREE + 0.7) * 44, 1); if (d >= FREE && s.freed.lengthSq() === 0) { s.freed.copy(this.heart); fx.ring(s.freed, 46, 1.1, 1); fx.ring(s.freed, 20, 0.7, 1); } fx.freed(s.freed, d - FREE); }
    else { const up0 = enter ? smooth(s.age, 0.15, 0.7) * (1 - smooth(s.age, LEAP - 0.1, ROAR)) : 0; A.set(o.position.x, 9.5, -this.rel - 13); fx.clouds(A, Math.max(up0, 0.42 * (1 - s.dive) * (enter ? smooth(s.age, LEAP, ROAR) : 1)), up0 > 0.4 ? 34 : 25, 1 - up0); fx.freed(A, 0); }
    fx.end(dt);
  }
}
