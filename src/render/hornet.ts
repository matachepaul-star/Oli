import * as THREE from 'three';
import type { Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { Befriend } from './befriend.ts';
import { limbs, type Limb } from './limb.ts';
import { patch, rim, softBlob } from './materials.ts';
import { airborne } from './port.ts';

const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const A = new THREE.Vector3(), FLASH = new THREE.Color('#ffc4ee');
const RIM = '#ffd2ae', CALM_HALO = '#c18aae';
const rot = (o: THREE.Object3D | undefined, x: number, y: number, z: number) => { if (o) o.rotation.set(x, y, z); };
const arm = (x: number, y: number, z: number, k: number) => { A.x += (x - A.x) * k; A.y += (y - A.y) * k; A.z += (z - A.z) * k; };
const TAIL = ['abd1', 'abd2', 'abd3', 'sting'], WINGS = ['wingL1', 'wingR1', 'wingL2', 'wingR2'];
/** How long she takes to fly on over his head, loop round and take her place again, seconds. */
const PASS = 1.45;

/** Anger written on a boss's shell: cracks that glow from inside and pale markings that take the danger pink. `u` 0 = calm, 0.6 = angry, over 1 = flaring. */
export function cracked(m: THREE.Material, u: { value: number }, scale: number) {
  patch(m, 'crack' + scale, s => {
    s.uniforms.uFury = u; s.vertexShader = 'varying vec3 vObj;\n' + s.vertexShader.replace('#include <project_vertex>', 'vObj = position;\n#include <project_vertex>');
    s.fragmentShader = `varying vec3 vObj; uniform float uFury;
      float ch(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
      float cn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0,1);
        return mix(mix(mix(ch(i),ch(i+e.yxx),f.x),mix(ch(i+e.xyx),ch(i+e.yyx),f.x),f.y),mix(mix(ch(i+e.xxy),ch(i+e.yxy),f.x),mix(ch(i+e.xyy),ch(i+e.yyy),f.x),f.y),f.z); }
      ` + s.fragmentShader.replace('#include <opaque_fragment>', `if (uFury > .01) {
        vec3 cp = vObj * ${scale.toFixed(2)} + 40.; float w1 = cn(cp * 2.3) - .5, d = abs(cn(cp + w1 * .9) - .5), some = smoothstep(.40, .56, cn(cp * .8 + 9.));
        float grow = clamp(uFury * 1.6, 0., 1.), line = smoothstep(.05 * grow, .015, d) * some, soft = smoothstep(.12, 0., d) * some;
        outgoingLight = mix(outgoingLight, outgoingLight * .3, soft * grow * .8) + vec3(1., .12, .58) * (line * 1.5 + soft * .16) * uFury + outgoingLight * vec3(.9, -.3, .35) * smoothstep(.25, .7, vColor.g) * min(uFury, 1.) * .55; }
        #include <opaque_fragment>`);
  });
}
/** The Hornet: hangs over the road, shoots from the sting, and charges down a lane, on the road or at the height where Bolt flies. */
export class Hornet {
  /** Chest height while she hovers. */ readonly HOME = 7.4;
  /** Where shots leave, and the middle of her face, in the world. */ readonly muzzle = new THREE.Vector3(); readonly face = new THREE.Vector3(0, 7, -T.bossRel);
  /** Distance to the hero as drawn. */ rel = 0;
  private friend?: Befriend;
  private W: Record<string, THREE.Object3D | undefined> = {}; private B: Record<string, THREE.Vector3> = {}; private limbs: Limb[]; private blur: (THREE.Mesh | undefined)[] = [];
  private mats: { m: THREE.MeshStandardMaterial; c: THREE.Color; e: number }[] = [];
  private s = { on: false, t: 0, y: 0, x: 0, vx: 0, dive: 0, hurt: 0, flip: 9, pass: 9, passRel: 0, passY: 0, had: false, wound: 0, age: 0, jx: 0, jy: 0, roll: 0 };
  /** How angry she looks. */ private fury = { value: 0 }; private edge = { value: 0 }; private halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  constructor(readonly o: THREE.Object3D) {
    o.traverse(n => { this.W[n.name] = n; this.B[n.name] = n.position.clone(); }); this.limbs = limbs(o, ['1', '2'], 'leg');
    const seen = new Set<THREE.MeshStandardMaterial>();
    o.traverse(n => {
      if (!(n instanceof THREE.Mesh) || !(n.material instanceof THREE.MeshStandardMaterial)) return;
      seen.add(n.material);
      if (n.material.name !== 'hide' || /brow|jaw/.test(n.name + n.parent?.name)) n.castShadow = false;
    });
    for (const m of seen) {
      if (m.name === 'hide' || m.name === 'gold') rim(m, RIM, 0.61, 2.4);
      airborne(m);
      if (m.name === 'wing') { m.opacity = 0.59; m.emissiveIntensity = 0.16; }
      if (m.name === 'bioGlow') m.emissiveIntensity *= 0.72;
      if (m.name === 'wingFrame') patch(m, 'wasp-edge', s => {
        s.uniforms.uEdge = this.edge;
        s.fragmentShader = 'uniform float uEdge;\n' + s.fragmentShader.replace('#include <opaque_fragment>',
          'outgoingLight += vec3(.95, .15, .41) * uEdge * .48;\n#include <opaque_fragment>');
      });
    }

    // Shell cracks stay off the eyes, wing frames, and front armour.
    const hide = [...seen].find(m => m.name === 'hide');
    if (hide) {
      const shell = hide.clone(); shell.userData = {};
      airborne(shell); rim(shell, RIM, 0.61, 2.4); cracked(shell, this.fury, 1.5);
      for (const name of ['body', 'head', 'abd1', 'abd2', 'abd3']) {
        const node = this.W[name];
        if (!node) continue;
        for (const mesh of [node, ...node.children]) {
          if (mesh instanceof THREE.Mesh && mesh.material === hide) mesh.material = shell;
        }
      }
      seen.add(shell);
    }
    for (const m of seen) this.mats.push({ m, c: m.emissive.clone(), e: m.emissiveIntensity });

    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(13, 10), new THREE.MeshBasicMaterial({ color: CALM_HALO, map: softBlob(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.halo.position.set(0, 0.4, -3.2); this.halo.renderOrder = -1; o.add(this.halo);
    // Only the intact wings leave a pale second exposure, so missing membrane stays visible in the silhouette.
    const blurMaterial = [...seen].find(m => m.name === 'wing')?.clone();
    if (blurMaterial) {
      blurMaterial.opacity = 0.12;
      WINGS.forEach((name, i) => {
        const w = this.W[name], intact = this.W[name + 'Intact'];
        if (!w?.parent || !intact) return;
        intact.traverse(mesh => {
          if (!(mesh instanceof THREE.Mesh) || mesh.material.name !== 'wing') return;
          const b = new THREE.Mesh(mesh.geometry, blurMaterial);
          b.position.copy(w.position); w.parent!.add(b); this.blur[i] = b;
        });
      });
    }
  }
  off() { this.s.on = false; }
  /** `shot` = beats until she fires, `snap` = 1 at the moment of firing, fading to 0. */
  update(sim: Sim, time: number, shot: number, snap: number) {
    const b = sim.boss!, s = this.s, { W, B, o } = this, H = this.HOME, dt = clamp(sim.time - s.t, 0, 0.1); s.t = sim.time; // the hit-stop holds her too
    const dying = b.state === 'dying', d = dying ? b.t : 0, L = b.lunge, ground = !!L && !L.air, mad = b.state === 'rage' ? b.t : 9;
    if (!s.on) { Object.assign(s, { on: true, y: H + 20, x: b.x, vx: 0, dive: 0, hurt: 0, flip: 9, pass: 9, had: false, wound: 0, age: 0, jx: 0, jy: 0, roll: 0 }); this.rel = b.rel; } s.age += dt;
    const to = (a: number, c: number, k: number) => a + (c - a) * (1 - Math.exp(-k * dt)), fresh = b.hitT < 0.05;
    const damage = Math.min(2, Math.max(0, b.phase - (mad < 0.5 ? 1 : 0)));
    s.flip += dt; s.pass += dt; s.hurt = to(s.hurt, 0, 1.8); s.wound = to(s.wound, dying ? 1 : damage * 0.5, 3);
    if (W.plateIntact) W.plateIntact.visible = !damage;
    if (W.plateUnder) W.plateUnder.visible = damage > 0;
    if (W.plateLeft) W.plateLeft.visible = damage > 0;
    if (W.plateRight) W.plateRight.visible = damage === 1;
    if (fresh && this.rel < 16 && s.flip > 0.3) { s.flip = 0; s.hurt = 1; s.pass = 9; }
    if (s.had && !L && !dying && b.hitT > 0.1 && this.rel < 12) { s.pass = 0; s.passRel = this.rel; s.passY = s.y; } s.had = !!L;
    const u = L ? clamp(1 - (L.beat - sim.world) / T.lungeLead, 0, 1) : 0, road = L ? L.d - sim.dist : 99, w = s.wound, kick = dying ? 0 : Math.max(0, 1 - b.hitT / 0.5) ** 2;
    const entry = b.state === 'in' || b.rel > 26 ? smooth(b.rel, 24.5, 78) : 0, passing = s.pass < PASS && !L && !dying, ch = shot < 1.4 && !dying && !L && !passing ? 1 - Math.max(0, shot) / 1.4 : 0, open = ch * ch * (3 - 2 * ch);
    // charge: she draws back and up with every wing spread, drops to his height, and comes faster and faster
    const rear = L ? smooth(u, 0, 0.2) * (1 - smooth(u, 0.32, 0.5)) : 0;
    const fall = L ? smooth(u, 0.32, ground ? 0.62 : 0.72) : 0;
    s.dive = L ? fall : passing ? 1 : to(s.dive, 0, 6);
    const aim = smooth(u, 0.36, 0.80);
    const feet = ground ? 1.55 : mix(T.flyHeight + 0.4, sim.y + 0.4, aim * smooth(sim.y, 2.4, 3.2));
    const low = L && !ground ? (1 - smooth(sim.y, 2, 2.65)) * smooth(9 - road, 0, 8) : 0;
    if (L) {
      // Bring the face into Bolt's reach as the strike window opens; the pass clears the camera overhead.
      const k = Math.min(1, u / 0.8);
      this.rel = to(this.rel, mix(T.bossRel + 1.5 * rear, Math.max(2.6, road - 0.3), k ** 2.2), 52);
      s.y = to(s.y, H + rear * 2.1 - fall * (H - feet) + low * 3.4, 26);
    }
    else if (passing) {
      const p = s.pass, a = clamp(p / 0.26, 0, 1), c = clamp((p - 0.26) / (PASS - 0.26), 0, 1), e = c * c * (3 - 2 * c);
      this.rel = p < 0.26 ? s.passRel - a * (s.passRel + 9) : mix(-9, T.bossRel, e); s.y = p < 0.26 ? mix(s.passY, 15.5, a ** 0.7) : mix(15.5, H, smooth(c, 0.25, 1)); // up over the camera, never through it
    } else { this.rel = to(this.rel, b.rel, s.hurt > 0.15 ? 4.2 : 12); if (!dying) s.y = to(s.y, mix(4.6, H, smooth(this.rel, 6, 19)) + entry * 24, entry ? 14 : 5); }
    // the flare: everything thrown wide at him, once as she arrives and once when she loses her temper, after a mad spin
    const flare = dying ? 0 : Math.max(smooth(s.age, 1.05, 1.3) * (1 - smooth(s.age, 2.1, 2.7)), smooth(mad, 1.2, 1.38) * (1 - smooth(mad, 2.0, 2.6)) * (mad < 9 ? 1 : 0)), whirl = mad < 1.4 ? smooth(mad, 0.22, 1.32) : 0, tight = mad < 1.4 ? smooth(mad, 0.15, 0.4) * (1 - smooth(mad, 1.1, 1.3)) : 0;
    // angry, she never hangs still: quick darts to one side and back
    { const k = Math.floor(time * 1.9), h1 = Math.sin(k * 127.1) * 43758.5, h2 = Math.sin(k * 311.7) * 24634.6, on = w * (1 - s.dive) * (dying || L ? 0 : 1); s.jx = to(s.jx, (h1 - Math.floor(h1) - 0.5) * 2.6 * on, 15); s.jy = to(s.jy, (h2 - Math.floor(h2) - 0.5) * 1.1 * on, 15); }
    const breath = Math.sin(time * (1.7 + w * 0.8)), calm = (1 - s.dive) * (1 - entry), bob = calm * (Math.sin(time * 1.55) * 0.26 + Math.sin(time * 0.83) * 0.16);
    const x = L ? mix(b.x, L.x, aim) : b.x;
    const vx = (x - s.x) / Math.max(dt, 1e-3); s.x = x; s.vx = to(s.vx, clamp(vx, -9, 9), 5);
    // a somersault backwards when his fist meets her, then she shakes it off
    const fk = clamp(s.flip / 0.72, 0, 1), flip = fk < 1 ? 1 - (1 - fk) ** 2.2 : 0, daze = s.hurt * (fk >= 1 ? 1 : 0);
    // death: thrown up, wings fail, then she spins away over the side and down into the clouds
    const throe = smooth(d, 0, 0.18), spin = Math.max(0, d - 0.42), side = s.x > 0.2 ? 1 : -1, shake = flare * 0.07 + tight * 0.1 + (dying ? throe * (1 - smooth(d, 0.4, 0.6)) * 0.3 : 0) + kick * 0.24 + daze * 0.05;
    o.visible = !(dying && d > 2.6);
    const px = s.x + s.jx + Math.sin(time * 71) * shake + side * (smooth(spin, 0.3, 1.05) * 7.6 - Math.sin(spin * 8.5) * 2.4 * Math.min(1, spin * 3) * (1 - smooth(spin, 0.5, 1))), py = s.y + bob + s.jy + tight * 0.8 - flare * 0.5 + kick * 0.5 + (s.hurt > 0.01 ? Math.sin(fk * Math.PI) * 1.2 : 0) + throe * 1.1 + spin * 1.4 + Math.max(0, spin - 0.3) ** 2 * 8; // reels over the road, then, set free, flies up and away
    o.position.set(px, py + Math.cos(time * 83) * shake * 0.6, -this.rel - kick * 1.7 - throe * 1.4 + snap * 0.5 + flare * 2.6);
    const back = passing && s.pass > 0.26 ? 1 - smooth(s.pass, PASS * 0.52, PASS * 0.95) : 0, pitch = s.dive * 0.98 * (1 - back * 0.35) - rear * 0.34 + entry * 1.15 - smooth(entry, 0.02, 0.14) * (1 - smooth(entry, 0.14, 0.5)) * 0.55;
    s.roll = ground ? smooth(u, 0.33, 0.6) * Math.PI * 2 * (L!.lane > 0 ? -1 : 1) : 0;
    o.rotation.set(0.12 + flare * 0.16 + tight * 0.25 + pitch - open * 0.24 + snap * 0.16 - kick * 0.3 - flip * Math.PI * 2 * (fk < 1 ? 1 : 0) - throe * 0.35 + spin * 0.7, whirl * Math.PI * 6 + back * Math.PI * side + spin * spin * 5 * side + daze * Math.sin(time * 9) * 0.12, clamp(-s.vx * 0.05, -0.42, 0.42) * (1 - s.dive * 0.4) + Math.sin(time * 1.1) * 0.05 * calm + Math.sin(back * Math.PI) * 0.7 * side + daze * Math.sin(time * 14) * 0.13 + w * Math.max(0, Math.sin(time * 2.3) * Math.sin(time * 5.1) - 0.45) * Math.sin(time * 47) * 0.2 - side * Math.min(1, spin * 1.6) * 0.9 - s.jx * 0.1 + s.roll, 'YXZ');
    const S = mix(1.67, ground || (passing && s.passY < 4) ? 1.08 : 1.04, s.dive) * (1 + flare * 0.06); o.scale.setScalar(S * (1 + kick * 0.05)); { const q = 1 + breath * 0.014; W.body?.scale.set(q, 1, q); }
    // wings: a quick soft hum; swept back in the charge, thrown wide before it, one of them limp once she is beaten
    const dead = smooth(d, 0.3, 0.6), amp = (0.27 + open * 0.05 + s.dive * 0.04 + daze * 0.15) * (1 - dead * 0.7), sweep = 0.12 + s.dive * (ground ? 1.0 : 0.62) - flare * 0.3 + tight * 0.7 + entry * 0.5 - rear * 0.25 - open * 0.1 + kick * 0.3 + dead * 0.5, lift = 0.03 * breath + rear * 0.32 + open * 0.14 + kick * 0.35 + s.dive * (ground ? 0.05 : 0.18) + flare * 0.34 - dead * 0.5, ph = time * 67;
    WINGS.forEach((n, i) => {
      const g = i & 1 ? -1 : 1, rear2 = i > 1 ? 1 : 0;
      const intact = W[n + 'Intact'], torn = W[n + 'Torn'], ghost = this.blur[i];
      const broken = !!torn && damage >= (rear2 ? 1 : 2);
      if (intact) intact.visible = !broken;
      if (torn) torn.visible = broken;
      if (ghost) ghost.visible = !broken;
      const limp = (i === 1 ? dead * 0.9 : 0) + (broken ? (rear2 ? 0.25 : 0.47) * (1 - s.dive * 0.75) : 0);
      const f = broken ? Math.sin(time * 48 + rear2 * 2.4) * 0.55 + Math.sin(time * 14) * 0.25 : Math.sin(ph + rear2 * 2.4);
      const set = (q: THREE.Object3D | undefined, f: number) => rot(q, 0,
        g * (sweep + rear2 * s.dive * 0.12 + f * amp + limp * 0.5),
        g * (lift * (rear2 ? 0.6 : 1) + f * 0.09 - rear2 * rear * 0.1 - limp));
      set(W[n], f); set(ghost, -f * 0.95);
    });
    // tail: hangs and trails, curls right under her to aim, streams out behind in the charge
    const wave = Math.sin(time * 1.55 - 1.1) * 0.07 * calm, curl = 0.3 * (1 - s.dive) * (1 - dead) + open * 0.2 - snap * 0.34 + rear * 0.12 + flare * 0.1 + dead * 0.3; TAIL.forEach((n, i) => rot(W[n], wave * (1 + i * 0.4) - curl - s.dive * (i ? -0.16 : -0.1) + kick * 0.28 + flip * 0.3 * (fk < 1 ? 1 : 0) - 0.03, 0, clamp(s.vx * 0.022, -0.16, 0.16) * (0.5 + i * 0.35) + Math.sin(time * 1.1 - 0.6 - i * 0.5) * 0.035));
    if (W.spit) { W.spit.scale.setScalar(Math.max(0.001, open * (1.0 + Math.sin(time * 38) * 0.09) * (1 - snap))); }
    // face: always turned to him; brows and mandibles do the talking
    const shock = Math.max(kick, s.hurt > 0.3 ? 1 : 0, throe * (1 - dead * 0.5)), look = clamp(Math.atan2(sim.x - s.x, Math.max(6, this.rel)) * 1.2, -0.45, 0.45) * (1 - back) * (1 - tight);
    rot(W.head, -pitch * 0.86 - 0.06 - flare * 0.3 + open * 0.3 - snap * 0.3 - rear * 0.12 - shock * 0.3 + breath * 0.02, look * (1 - shock), Math.sin(time * 1.1 - 0.5) * 0.05 * calm + daze * Math.sin(time * 14 + 1) * 0.14 + w * 0.04 * Math.sin(time * 3.1));
    const brow = 0.05 + w * 0.07 + 0.13 * Math.max(open, rear, s.dive, flare) - shock * 0.5, blink = Math.pow(Math.max(0, Math.sin(time * 1.05)), 60); for (const [n, g] of [['browL', 1], ['browR', -1]] as const) { const q = W[n]; if (!q) continue; q.rotation.z = g * brow; q.position.y = B[n].y + shock * 0.2 - blink * 0.26 - Math.max(open, s.dive) * 0.03; }
    const bite = 0.12 + flare * (0.75 + Math.sin(time * 30) * 0.1) + open * 0.3 + rear * 0.65 + s.dive * (0.4 + Math.sin(time * 24) * 0.12) + shock * 0.5 + entry * 0.5 + Math.max(0, Math.sin(time * 2.7)) * 0.08; rot(W.jawL, -bite * 0.3, 0, bite); rot(W.jawR, -bite * 0.3, 0, -bite);
    rot(W.hornL, 0, 0, -shock * 0.07); rot(W.hornR, 0, 0, shock * 0.07 - w * 0.06);
    // claws: folded and restless; wide while she aims; up before the charge, reaching ahead during it
    for (let i = 0; i < this.limbs.length; i++) {
      const g = i & 1 ? -1 : 1, two = i > 1, p = time * 1.9 + i * 1.7; if (two) A.set(1.85 + Math.sin(p) * 0.14, -0.75 + Math.sin(p * 1.2) * 0.2, 1.5 + Math.cos(p) * 0.16); else A.set(2.7 + Math.sin(p) * 0.18, 0.25 + Math.sin(p * 1.2) * 0.28, 1.6 + Math.cos(p) * 0.22);
      arm(two ? 2.2 : 3.0, two ? -0.5 : 0.35 + Math.sin(time * 30) * 0.05, two ? 1.0 : 1.1, open); arm(two ? 1.5 : 2.2, -0.9, two ? 1.6 : 2.0, snap); arm(two ? 2.3 : 2.75, two ? 0.4 : 1.9, two ? 1.2 : 1.0, Math.max(rear, entry * 0.6)); arm(ground ? (two ? 0.85 : 1.1) : two ? 1.7 : 2.35, two ? 0.35 : 1.15, two ? 1.9 : 2.25, s.dive * (1 - back)); arm(two ? 2.5 : 3.1, two ? -0.2 : 1.7 + Math.sin(time * 31 + i) * 0.08, two ? 1.3 : 1.7, flare); arm(0.9, two ? -0.6 : 0.3, 1.1, tight); arm(two ? 1.9 : 2.9, (two ? 0.2 : 1.1) + Math.sin(time * 27 + i) * 0.35, 0.8, Math.max(kick, s.hurt * 0.8, throe));
      A.x *= g; this.limbs[i].reach(A); const c = W[`claw${g > 0 ? 'L' : 'R'}${two ? 2 : 1}`]; rot(c, -open * 0.3 - rear * 0.7 - s.dive * 0.75 * (1 - back) + snap * 0.4 + Math.sin(p * 1.3) * 0.08 - shock * 0.4, 0, g * (rear * 0.5 + open * 0.3 + s.dive * 0.25));
    }
    rot(W.legL3, 0.15 * breath + s.dive * 0.5, 0, 0.05 * breath + shock * 0.4); rot(W.legR3, -0.15 * breath + s.dive * 0.5, 0, -0.05 * breath - shock * 0.4);
    const flash = (b.hitT < 0.14 && !dying ? 1 : 0) + (dying && d < 0.42 && Math.sin(d * 70) > 0.2 ? 0.9 : 0), hot = 1 + w * 0.45 + flare * 0.8 + tight * 0.5 + open * 0.7 + snap * 0.5 + Math.max(rear, s.dive) * 0.25;
    const angry = mad < 9 ? smooth(mad, 0.1, 1.2) * (1 + flare * 0.7) : w;
    this.fury.value = angry * (0.62 + 0.14 * Math.sin(time * 6)) + (dying ? throe * (1 - dead * 0.75) * 0.9 : 0);
    (this.friend ??= new Befriend(this.o)).apply(dying ? smooth(d, 0.3, 1.3) : 0);
    this.edge.value = mad < 9 ? Math.max(tight, flare) * 0.95 + w * 0.15 : w * (1 - dead) * (0.15 + 0.08 * Math.sin(time * 9));
    this.halo.material.opacity = (0.16 + flare * 0.22) * (1 - s.dive) * (1 - entry) * (1 - dead) * (fk < 1 ? 0 : 1 - s.hurt);
    this.halo.material.color.set(CALM_HALO).lerp(FLASH, w * 0.18);
    for (const x of this.mats) if (flash > 0) { x.m.emissive.copy(x.c).lerp(FLASH, 0.75); x.m.emissiveIntensity = x.c.getHex() ? x.e : 0.26 * flash; } else { x.m.emissive.copy(x.c); x.m.emissiveIntensity = x.e * hot * (1 - dead * 0.8); }
    o.updateMatrixWorld(true); W.muzzle?.getWorldPosition(this.muzzle); W.head?.getWorldPosition(this.face); // the head's joint; its middle is a little ahead
    if (W.head) this.face.set(0, 0.42, 0.6).applyMatrix4(W.head.matrixWorld);
  }
}
