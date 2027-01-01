import * as THREE from 'three';
import type { Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { BossFx } from './bossfx.ts';
import { cracked } from './hornet.ts';
import { Befriend } from './befriend.ts';
import { Limb } from './limb.ts';
import { rim } from './materials.ts';
import { forgeHeat, molten } from './press.ts';
import { BEND, NOISE, PARS } from './vfx/glsl.ts';

const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const A = new THREE.Vector3(), FLASH = new THREE.Color('#f2d4ff'), FIRE = new THREE.Color('#c070ff'), OPEN = new THREE.Color('#ffb4f0'); // the Crystal Golem glows violet, not like a forge
const rot = (o: THREE.Object3D | undefined, x: number, y: number, z: number) => { if (o) o.rotation.set(x, y, z); };
/** Top of the deck over the road, and how far behind T.bossRel it hangs. */
const DECK = 3.75, BACK = 0.5, SCALE = 1.24;
/** Beats the hammer needs for its way up. */
const WIND = 1.9;
/** Where a hand goes, in the space of the body, and which way its tool points: hammer = angle forward from upright and lean to the side, tongs = direction of the tips. */
interface Pose { p: THREE.Vector3; d: THREE.Vector3 }
const pose = (x: number, y: number, z: number, a: number, b: number, c = 0): Pose => ({ p: new THREE.Vector3(x, y, z), d: new THREE.Vector3(a, b, c) });
const HAMMER = { rest: pose(-3.1, -0.1, 1.5, 0.75, 0.06), high: pose(-3.0, 1.2, 0.35, -0.5, 0.4), down: pose(-3.05, -0.3, 0.45, 2.22, 0), roar: pose(-3.25, 0.75, 0.9, 0.05, 0.5) };
const TONGS = { rest: pose(3.35, -0.65, 1.8, -0.05, 0.6, 0.8), dip: pose(2.2, -0.95, 2.05, -1, 0.22, 0.05), back: pose(3.0, 1.35, 0.3, 0.15, 0.9, -0.25), fling: pose(2.45, 0.1, 2.3, -0.35, -0.15, 1), roar: pose(3.35, 1.0, 0.9, 0.35, 0.9, 0.35) };
const Q = new THREE.Quaternion(), QW = new THREE.Quaternion(), E = new THREE.Euler();

/** The Smith: rides his press deck over the road, throws ingots with the tongs, and every blow of the hammer lands on the beat it is written for. */
export class Smith {
  /** Middle of the furnace, where what he is hit with goes. */ readonly HOME = 6.85;
  readonly muzzle = new THREE.Vector3(); readonly face = new THREE.Vector3(0, this.HOME, -T.bossRel); rel = T.bossRel;
  /** Deck and beetle together. */ readonly o = new THREE.Group();
  private friend?: Befriend;
  private W: Record<string, THREE.Object3D | undefined> = {}; private fx: BossFx; private fury = { value: 0 }; private halo: THREE.Mesh; private glow = { uK: { value: 0 }, uR: { value: 3 }, uB: { value: 0 }, t: { value: 0 } }; private flame = { uK: { value: 0 }, t: { value: 0 } };
  private mats: { m: THREE.MeshStandardMaterial; c: THREE.Color; e: number }[] = []; private ingot: THREE.Mesh; /** Turns with the tongs. */ private wrist = new THREE.Group(); private tip = new THREE.Vector3(0, 1.02, 1.45); private tipDir = new THREE.Vector3(); private armR?: Limb; private armL?: Limb; private hand = pose(0, 0, 0, 0, 0); private claw = pose(0, 0, 0, 0, 0, 1); private lamp = new THREE.PointLight('#ff8a3c', 0, 17, 1.6);
  /** `hit`: world beat of the last blow; `flat`: it was the shock wave. */ private s = { on: false, t: 0, age: 0, hit: -99, flat: false, next: -1, wave: -1, sway: 0, fury: 0, landed: false, fell: false };

  constructor(readonly model: THREE.Object3D, deck: THREE.Object3D | undefined, parent: THREE.Object3D, scene: THREE.Object3D) {
    const seen = new Set<THREE.MeshStandardMaterial>();
    model.traverse(n => { this.W[n.name] = n; if (n instanceof THREE.Mesh) seen.add(n.material as THREE.MeshStandardMaterial); });
    for (const m of seen) { if (m.name === 'fire') molten(m, 1.5); if (/hide|gold|iron/.test(m.name)) rim(m, '#dcc2ff', 0.75, 2.3); if (m.name === 'hide') cracked(m, this.fury, 1.25); this.mats.push({ m, c: m.emissive.clone(), e: m.emissiveIntensity }); }
    model.position.set(0.2, 3.46, 0.2); model.scale.setScalar(SCALE);
    if (deck) deck.traverse((n: any) => { if (n.isMesh && n.material.name === 'molten') molten(n.material); });
    else { deck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.2, 4.6).translate(0, -0.6, 0), new THREE.MeshStandardMaterial({ color: '#4b4a60', roughness: 0.5, metalness: 0.3 })); }
    this.o.add(deck, model); parent.add(this.o); this.fx = new BossFx(parent);
    scene.add(this.lamp); // always there and never hidden: a change in the number of lights would recompile every material
    const hot = new THREE.MeshStandardMaterial({ color: '#c46cff', roughness: 0.6 }); molten(hot); this.ingot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.95), hot); this.ingot.visible = false; this.wrist.add(this.ingot);
    { const { armR, foreR, hammer, armL, foreL, tongA, grip } = this.W; if (grip && tongA) this.tip.copy(grip.position).sub(tongA.position); this.tipDir.copy(this.tip).normalize(); this.ingot.position.copy(this.tip); if (armR && foreR && hammer) this.armR = new Limb(armR, foreR, hammer); if (armL && foreL && tongA) { this.armL = new Limb(armL, foreL, tongA); this.wrist.position.copy(tongA.position); foreL.add(this.wrist); } }
    // what comes out of his two chimneys: a breath of heat at first, tall flames once he is angry
    // the light that spills out of the furnace: it says where to aim; `uB` turns it into shafts
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.glow,
      vertexShader: `${PARS} uniform float uR; varying vec2 vP; void main(){ vP=position.xy; vec4 mvPosition=modelViewMatrix*vec4(0.,0.,0.,1.); ${BEND} mvPosition.xy+=position.xy*uR; gl_Position=projectionMatrix*mvPosition; }`,
      fragmentShader: `${NOISE} varying vec2 vP; uniform float t,uK,uB; void main(){ float r=length(vP), a=atan(vP.y,vP.x), g=exp(-r*r*9.)*smoothstep(1.,.7,r); float sh=smoothstep(.5,.8,vn(vec2(a*3.2+9.,t*.6))*.6+vn(vec2(a*8.+3.,-t))*.4)*smoothstep(1.,.12,r)*uB; gl_FragColor=vec4((vec3(1.1,.42,.08)*g*.62+vec3(1.2,.72,.3)*sh*.8+vec3(1.2,.95,.6)*exp(-r*r*50.)*.35*uB)*uK,(g*.16+sh*.3)*uK); }` }));
    this.halo.frustumCulled = false; this.halo.renderOrder = 9; this.o.add(this.halo);
    const fire = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.flame,
      vertexShader: `${PARS} varying vec2 vP; uniform float uK; void main(){ vP=vec2(position.x,position.y+.5); vec4 mvPosition=modelViewMatrix*vec4(0.,0.,0.,1.); ${BEND} mvPosition.xy+=vec2(position.x*1.15,vP.y*(1.0+2.7*uK)); gl_Position=projectionMatrix*mvPosition; }`,
      fragmentShader: `${NOISE} varying vec2 vP; uniform float t,uK; void main(){ float v=vP.y, n=vn(vec2(vP.x*5.,v*3.2-t*4.6))*.6+vn(vec2(vP.x*11.+4.,v*7.-t*8.))*.4; float w=(.46+.1*sin(t*7.))*(1.-v*.75), b=smoothstep(w,w*.3,abs(vP.x+(n-.5)*.35*v)+(n-.5)*.28)*smoothstep(1.,.35,v+(n-.5)*.7)*smoothstep(0.,.05,v);
        vec3 c=mix(vec3(1.05,.20,.06),vec3(1.35,.80,.26),smoothstep(.35,.9,b*(1.15-v))); float a=b*(.18+.82*uK); gl_FragColor=vec4(c*a,a*.55); }` });
    for (const n of ['smokeL', 'smokeR']) { const f = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fire); if (this.W[n]) f.position.copy(this.W[n]!.position); f.frustumCulled = false; f.renderOrder = 8; (this.W.body ?? model).add(f); }
  }
  off() { if (!this.s.on && !this.o.visible) return; this.s.on = this.o.visible = false; this.lamp.intensity = 0; forgeHeat(1); this.fx.off(); }

  /** `shot` = beats until he throws, `snap` = 1 as he lets go, fading to 0. */
  update(sim: Sim, time: number, shot: number, snap: number) {
    const b = sim.boss!, s = this.s, { W, o } = this;
    if (!s.on) Object.assign(s, { on: true, t: sim.time, age: 0, hit: -99, flat: false, next: -1, wave: -1, sway: 0, fury: b.phase / 2, landed: false, fell: false });
    const dt = clamp(sim.time - s.t, 0, 0.1); s.t = sim.time; s.age += dt; const w = sim.world, dying = b.state === 'dying', d = dying ? b.t : 0, fight = b.state === 'fight', rage = b.state === 'rage' ? b.t : 9;
    const last = b.phase === b.phases - 1 && b.phases > 1 && fight;
    // ───── the hammer: which blow comes next, and how long ago the last one fell
    let next = 99, flat = false; if (fight) for (const e of sim.entities) {
      if (e.state !== 'idle' || (e.kind !== 'press' && (e.kind !== 'wave' || e.lane))) continue;
      const at = e.kind === 'wave' ? e.beat - T.waveLead : e.beat, left = at - w; if (left > 0 && left < next) { next = left; flat = e.kind === 'wave'; } if (left <= 0 && at > s.hit) { s.hit = at; s.flat = e.kind === 'wave'; s.sway = 1; }
    }
    const roarAt = 1.95, roar = dying ? 0 : Math.max(smooth(s.age, roarAt, roarAt + 0.2) * (1 - smooth(s.age, 2.7, 3.2)), rage < 9 ? smooth(rage, 0.55, 0.8) * (1 - smooth(rage, 1.7, 2.2)) : 0);
    if (rage < 9 && rage > 0.55 && s.hit < w - 3) { s.hit = w; s.flat = true; s.sway = 1; this.fx.ring(this.face, 9, 0.7); } // he beats the anvil in his rage
    const since = w - s.hit, up = smooth(WIND - next, 0, WIND - 0.55), fall = clamp(1 - next / 0.26, 0, 1) ** 2, lift = up * (1 - fall), hit = Math.exp(-since * 4.5);
    const down = Math.max(fall, (1 - (s.flat ? smooth(since, 0.35, 0.9) : smooth(since, 1.6, 2.2))) * (1 - up)), stuck = s.flat || dying ? 0 : smooth(since, 0.15, 0.4) * (1 - smooth(since, 1.5, 1.8)) * (1 - up), tug = stuck * Math.max(0, Math.sin(since * 9)); // after a slab the hammer will not come loose at once
    // ───── the tongs: into the furnace, back over the shoulder, and away
    const ch = shot < 1.9 && fight ? 1 - Math.max(0, shot) / 1.9 : 0, dip = smooth(ch, 0.02, 0.3) * (1 - smooth(ch, 0.42, 0.62)), cock = smooth(ch, 0.45, 0.8), held = ch > 0.32;
    const kick = dying ? 0 : Math.max(0, 1 - b.hitT / 0.55) ** 2, breath = Math.sin(time * (1.7 + s.fury)), throe = smooth(d, 0, 0.15) * (1 - smooth(d, 0.9, 1.3));
    s.fury += (Math.min(1, b.phase / 2) - s.fury) * (1 - Math.exp(-dt * (rage < 0.3 ? 0 : 2.5))); s.sway *= Math.exp(-dt * 2.2);

    // ───── the deck: comes down on its rods and settles; when he is beaten one side lets go and it all goes over the edge
    const inn = clamp(s.age / 1.55, 0, 1), drop = (1 - inn) ** 2.2 * 24 + (inn >= 1 ? Math.exp(-(s.age - 1.55) * 5) * Math.sin((s.age - 1.55) * 13) * -0.55 : 0);
    if (inn >= 1 && !s.landed) { s.landed = true; s.sway = 1; }
    const slip = smooth(d, 0.75, 1.5), away = Math.max(0, d - 1.25), give = Math.exp(-Math.max(0, d - 0.75) * 6) * Math.sin(Math.max(0, d - 0.75) * 24) * 0.06 * (d > 0.75 ? 1 : 0), swing = Math.sin(time * 6.5) * s.sway * 0.03 + Math.sin(time * 0.8) * 0.008;
    this.rel = b.state === 'in' ? Math.min(b.rel, 44) : T.bossRel + (dying ? d * 3 : 0); const z = -this.rel - BACK - kick * 0.7;
    o.visible = d < 3.2; o.position.set(b.x * 0.22 + slip * 1.6 + away * 7.5 + away * away * 3, DECK + drop - hit * 0.16 + away * 1.2 + Math.sin(time * 1.1) * 0.05, z);
    o.rotation.set(kick * -0.05 + swing * 0.6 + away * 0.3, 0, swing - slip * 0.36 - away * 0.12 + give);

    // ───── body
    const flinch = Math.max(kick, throe); rot(W.body, 0.05 - lift * 0.14 + hit * 0.16 + roar * 0.1 - flinch * 0.24 + cock * -0.06 + snap * 0.14 - tug * 0.05, lift * 0.2 - 0.04 - cock * 0.22 + snap * 0.2 + dip * 0.1, Math.sin(time * 41) * 0.012 * (roar + throe) + slip * 0.2);
    W.body?.scale.setScalar(1 + breath * 0.012 + roar * 0.03); if (W.body) W.body.position.y = -hit * 0.1 + roar * 0.08 - dip * 0.06;
    const look = clamp(Math.atan2(sim.x - o.position.x, 20) * 1.3, -0.3, 0.3);
    rot(W.head, 0.14 + breath * 0.03 - lift * 0.14 + hit * 0.14 - roar * 0.34 - flinch * 0.36 + dip * 0.2 + stuck * 0.1, look * (1 - stuck * 0.7) - stuck * 0.3 - dip * -0.15, breath * 0.02 + tug * 0.05 + throe * Math.sin(time * 19) * 0.1);
    for (const [n, g] of [['hornL', 1], ['hornR', -1]] as const) rot(W[n], roar * -0.12, 0, g * (0.03 + breath * 0.02 - roar * 0.2 - lift * 0.07 - flinch * 0.16 + hit * 0.1 + s.fury * 0.05 + Math.sin(time * 33) * 0.02 * roar));
    const go = (h: Pose, to: Pose, k: number) => { h.p.lerp(to.p, k); h.d.lerp(to.d, k); }, H = this.hand, C = this.claw;
    H.p.copy(HAMMER.rest.p); H.d.copy(HAMMER.rest.d); H.p.y += breath * 0.05; go(H, HAMMER.roar, roar); go(H, HAMMER.high, up); go(H, HAMMER.down, down); H.p.y += tug * 0.22 + flinch * 0.5 * (1 - down); H.d.x += throe * Math.sin(time * 23) * 0.3 - tug * 0.12;
    C.p.copy(TONGS.rest.p); C.d.copy(TONGS.rest.d); C.p.y += breath * 0.09; go(C, TONGS.roar, Math.max(roar, flinch * 0.8)); go(C, TONGS.dip, dip); go(C, TONGS.back, cock); go(C, TONGS.fling, fight ? smooth(snap, 0, 0.7) : 0);
    this.armR?.reach(H.p); this.armL?.reach(C.p);
    if (W.hammer && W.armR && W.foreR) W.hammer.quaternion.copy(QW.multiplyQuaternions(W.armR.quaternion, W.foreR.quaternion).invert()).multiply(Q.setFromEuler(E.set(H.d.x, 0, H.d.y)));
    if (W.armL && W.foreL) this.wrist.quaternion.copy(QW.multiplyQuaternions(W.armL.quaternion, W.foreL.quaternion).invert()).multiply(Q.setFromUnitVectors(this.tipDir, A.copy(C.d).normalize()));
    const pinch = held ? -0.02 : snap > 0.05 ? 0.3 * snap : 0.06 + 0.1 * Math.max(0, Math.sin(time * 2.3)) + dip * 0.16 + roar * 0.14; for (const [n, g] of [['tongA', 1], ['tongB', -1]] as const) W[n]?.quaternion.copy(this.wrist.quaternion).multiply(Q.setFromEuler(E.set(0, g * pinch, 0)));
    // face, and what hangs from him; armour gives way as each phase is lost: one shoulder, then the other and the grate over the fire
    rot(W.jaw, clamp(roar * 0.3 + flinch * 0.26 + lift * 0.14 + snap * 0.1 + Math.max(0, breath) * 0.02, 0, 0.3), 0, 0); const frown = 0.05 + s.fury * 0.09 + lift * 0.1 + roar * 0.08 - flinch * 0.4; rot(W.browL, 0, 0, frown); rot(W.browR, 0, 0, -frown);
    const hang = Math.sin(time * 6.5) * s.sway * 0.22 + breath * 0.02 - lift * 0.1 + flinch * 0.3; rot(W.apron, hang, 0, swing); rot(W.tools, hang * 0.7, 0, -swing * 2);
    const lost = b.phase - (rage < 0.35 ? 1 : 0), show = (whole: string, broken: string, gone: boolean) => { if (W[whole]) W[whole]!.visible = !gone; if (W[broken]) W[broken]!.visible = gone; }; show('plateIntactL', 'plateCrackedL', lost > 0); show('plateIntactR', 'plateCrackedR', lost > 1); show('plateGrate', 'plateGrateBroken', lost > 1);
    for (const [n, g] of [['legL1', 1], ['legR1', -1], ['legL2', 1], ['legR2', -1]] as const) rot(W[n], throe * Math.sin(time * 27 + g) * 0.12, 0, g * (hit * 0.05 + roar * 0.04));
    this.ingot.visible = held && fight; this.ingot.scale.setScalar(smooth(ch, 0.3, 0.42) * (1 + 0.06 * Math.sin(time * 38)));

    // ───── light: the furnace breathes, flares when it is hit, and burns wilder with every phase
    o.updateMatrixWorld(true); this.wrist.localToWorld(this.muzzle.copy(this.tip)); if (W.muzzle) W.muzzle.getWorldPosition(this.face); else this.model.localToWorld(this.face.set(0, -0.39, 1.83));
    const flare = Math.max(kick, throe), dead = smooth(d, 1.6, 2.6), open = Math.max(stuck, sim.entities.some(e => e.kind === 'shot' && e.src === 'boss' && e.state !== 'dead' && e.fired) || sim.entities.some(e => e.state === 'fly') ? 0.7 : 0), heat = (1.3 + s.fury * 0.2 + lift * 0.35 + open * 0.4 + roar * 0.45 + dip * 0.3 + flare * 0.9 + hit * 0.2 + (last ? 0.35 + 0.25 * Math.sin(time * 9) : 0)) * (1 - dead * 0.7);
    forgeHeat(heat); this.fury.value = s.fury * (0.6 + 0.12 * Math.sin(time * 6)) + (rage < 9 ? roar * 0.7 : 0) + (last ? 0.2 : 0) + throe * 0.6; this.flame.t.value = time % 600; this.flame.uK.value = clamp(s.fury * 0.72 + roar * 0.5 + flare * 0.4 + breath * 0.04, 0, 1.3) * (1 - dead);
    (this.friend ??= new Befriend(this.model)).apply(dying ? smooth(d, 0.3, 1.3) : 0);
    const flash = b.hitT < 0.14 && !dying ? 1 : 0; for (const x of this.mats) if (x.m.name !== 'fire') { if (flash) { x.m.emissive.copy(x.c).lerp(FLASH, 0.7); x.m.emissiveIntensity = x.c.getHex() ? x.e : 0.24; } else { x.m.emissive.copy(x.c); x.m.emissiveIntensity = x.e * (1 + s.fury * 0.4 + roar * 0.6); } }
    this.lamp.position.set(this.face.x, this.face.y - 0.8, this.face.z + 2.4); this.lamp.intensity = o.visible ? (24 + breath * 3 + hit * 40 + flare * 90 + roar * 50 + s.fury * 14) * (1 - dead) * inn : 0;

    // ───── what his blows do
    const wave = fight ? sim.entities.find(e => e.kind === 'wave' && !e.lane && e.state === 'idle' && e.fired && e.beat > w - 0.52) : undefined; this.fx.begin(time, sim.dist);
    if (wave) { const from = -this.rel + 3.2, at = w - (wave.beat - T.waveLead); this.fx.wave(Math.max(from, sim.dist - wave.d), from - 0.6, smooth(at, 0, 0.14) * (1 - smooth(w - wave.beat, 0.12, 0.52))); if (s.wave !== wave.id) { s.wave = wave.id; this.fx.ring(A.set(0, 0.7, from), 6, 0.4); } } else this.fx.wave(0, 0, 0);
    A.copy(this.face); A.z += 0.5; this.o.worldToLocal(this.halo.position.copy(A)); this.glow.t.value = time % 600; this.glow.uK.value = clamp(0.3 + flare * 1.1 + roar * 0.5 + dip * 0.2 + lift * 0.25 + open * (0.35 + 0.1 * Math.sin(time * 11)) + (last ? 0.75 + 0.25 * Math.sin(time * 9) : 0), 0, 1.3) * (1 - dead); this.glow.uR.value = 3.4 + flare * 2.4 + (last ? 1.6 : 0) + throe * 4; this.glow.uB.value = dying ? throe : last ? 0.5 : kick * 0.6;
    if (last) this.fx.mouth(A, 0.9, 3.4, OPEN); else this.fx.mouth(this.muzzle, held ? cock * 0.75 : 0, 1.5, FIRE);
    if (away > 0.75 && !s.fell) { s.fell = true; this.fx.ring(A.set(o.position.x, 0.5, z), 13, 0.9); }
    this.fx.end(dt);
  }
}
