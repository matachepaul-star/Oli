import * as THREE from 'three';
import type { Sim } from '../game/sim.ts';
import { T } from '../game/tuning.ts';
import { Befriend } from './befriend.ts';
import { BossFx } from './bossfx.ts';
import { limbs, type Limb } from './limb.ts';
import { rim } from './materials.ts';

const smooth = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
const CYAN = new THREE.Color('#38c8ff'), FLASH = new THREE.Color('#ffc3ec');
const WARM = new THREE.Color(1.33, 1.02, 0.81);
const SHOULDER_BREAK = 0.28;
const A = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();

interface Claw {
  limb: Limb;
  wrist: THREE.Object3D;
  fingers: THREE.Object3D;
  thumb: THREE.Object3D;
}

/** The Guard marches into place, hooks its foreclaws over the parapets, and slams the road between them. */
export class Guard {
  readonly HOME = 4.65;
  readonly face = new THREE.Vector3(0, this.HOME, -T.bossRel);
  readonly muzzle = new THREE.Vector3();
  rel = T.bossRel;
  private readonly fx: BossFx;
  private readonly body: THREE.Object3D;
  private readonly head: THREE.Object3D;
  private readonly jaw: THREE.Object3D;
  private readonly muzzlePin: THREE.Object3D;
  private readonly facePin: THREE.Object3D;
  private readonly shoulder: THREE.Object3D;
  private readonly crack: THREE.Object3D;
  private readonly claws: Claw[];
  private readonly legs: Limb[];
  private readonly materials: { m: THREE.MeshStandardMaterial; emissive: THREE.Color; intensity: number }[] = [];
  private readonly friend: Befriend;
  private lastTime = 0;
  private lastWave = -1;
  private braced = false;
  private broken = false;
  private fell = false;

  constructor(readonly o: THREE.Object3D, parent: THREE.Object3D) {
    const part = (name: string) => o.getObjectByName(name)!;
    this.body = part('body');
    this.head = part('head');
    this.jaw = part('jaw');
    this.muzzlePin = part('muzzle');
    this.facePin = part('face');
    this.shoulder = part('pauldR');
    this.crack = part('crack');
    this.claws = limbs(o, ['1'], 'arm').map((limb, i) => {
      const side = i ? 'R' : 'L';
      return { limb, wrist: part('claw' + side), fingers: part('fing' + side), thumb: part('thumb' + side) };
    });
    this.legs = limbs(o, ['2', '3'], 'leg');
    this.fx = new BossFx(parent);
    this.fx.root.name = 'guardfx';
    const seen = new Set<THREE.MeshStandardMaterial>();
    o.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      const m = child.material as THREE.MeshStandardMaterial;
      if (seen.has(m)) return;
      seen.add(m);
      if (m.name === 'hide' || m.name === 'shell') {
        rim(m, '#efa7db', 0.56, 2.8);
        m.color.multiply(WARM);
      }
      this.materials.push({ m, emissive: m.emissive.clone(), intensity: m.emissiveIntensity });
    });
    this.friend = new Befriend(o);
    this.off();
  }

  off() {
    this.o.visible = this.crack.visible = false;
    this.lastTime = 0;
    this.lastWave = -1;
    this.braced = this.broken = this.fell = false;
    this.fx.off();
  }

  /** shot is the number of beats until release. fire decays from one after release. */
  update(sim: Sim, time: number, shot: number, fire: number) {
    const b = sim.boss!;
    const dt = this.lastTime ? THREE.MathUtils.clamp(sim.time - this.lastTime, 0, 0.1) : 0;
    this.lastTime = sim.time;
    const dying = b.state === 'dying', d = dying ? b.t : 0;
    const raging = b.state === 'rage', rage = raging ? b.t : 0;
    const waiting = b.state === 'fight';
    const wave = waiting ? sim.entities.find(e => e.kind === 'wave' && e.lane === 0 && e.state === 'idle'
      && e.beat > sim.world - 0.52 && e.beat < sim.world + T.waveLead + 1.4) : undefined;
    const at = wave ? sim.world - (wave.beat - T.waveLead) : -9;
    const lift = smooth(at, -1.35, -0.48);
    const drop = smooth(at, -0.27, 0.025);
    const up = lift * (1 - drop);
    const down = drop * (1 - smooth(at, 0.23, 0.95));
    const charge = waiting ? 1 - smooth(shot, 0, 1.28) : 0;
    const recoil = dying ? 0 : (1 - smooth(b.hitT, 0, 0.42)) * (1 - down * 0.88);
    const rageKick = raging ? 1 - smooth(rage, 0.12, 0.53) : 0;
    const roar = smooth(rage, 0.46, 0.73) * (1 - smooth(rage, 1.4, 1.8));
    const stagger = smooth(d, 0, 0.15) * (1 - smooth(d, 0.24, 0.58));
    const collapse = smooth(d, 0.36, 1.12) * 0.45; // set free, it only sits down
    const gone = 0;
    const entry = 1 - smooth(b.rel, 27, 59);
    const stride = 1 - entry;
    const settle = smooth(b.rel, 25, 28) * (1 - smooth(b.rel, 28, 30));
    const breath = Math.sin(time * 2.4) * 0.075 * entry;
    const angry = b.phase > 0;
    this.crack.visible = angry && (!raging || rage >= SHOULDER_BREAK);

    this.rel = b.rel;
    this.o.visible = gone < 1;
    this.o.position.set(b.x * 0.56 + collapse * 2.0, -0.64 * collapse, -b.rel - recoil * 0.9 + down * 0.65);
    this.o.scale.setScalar(1 - gone * 0.95);
    this.body.position.y = 3.25 + breath + Math.sin(b.rel * 0.38) * stride * 0.16 - settle * 0.23
      + up * 0.42 - down * 0.62 + roar * 0.58 + stagger * 0.52 - collapse * 1.4;
    this.body.rotation.set(-up * 0.16 + down * 0.27 - charge * 0.11 + fire * 0.1 - recoil * 0.21
      - rageKick * 0.23 - roar * 0.16 - stagger * 0.28 + collapse * 0.32,
      -b.x * 0.075 + Math.sin(b.rel * 0.25) * stride * 0.10 + collapse * 0.21,
      Math.sin(time * 2.1) * 0.018 + rageKick * 0.12 - collapse * 0.69);
    this.head.rotation.set(-roar * 0.17 - recoil * 0.08 + down * 0.04 - charge * 0.16 + fire * 0.1,
      Math.atan2(sim.x - b.x, Math.max(12, b.rel)) * 0.8 - b.x * 0.16 * charge, collapse * -0.13);
    this.jaw.rotation.x = charge * 0.62 + roar * 0.83 + stagger * 0.54 + up * 0.22 - down * 0.08 + fire * 0.24 + collapse * 0.13;
    this.shoulder.rotation.set(angry ? 0.12 + rageKick * 0.14 : 0, 0, angry ? -0.14 - rageKick * 0.10 : 0);

    // Keep the feet and claw targets in road space as the shell winds up, recoils and settles.
    this.body.updateWorldMatrix(true, true);
    this.legs.forEach((leg, i) => {
      const side = i % 2 ? -1 : 1;
      const gait = b.rel * 0.38 + i * Math.PI * 0.72;
      A.set(side * mix(4.27, 2.45, collapse), 1.12 + Math.max(0, Math.sin(gait)) * 0.88 * stride - collapse * 0.38,
        this.o.position.z + leg.rest.z + Math.cos(gait) * 1.4 * stride - collapse * 0.45);
      leg.reach(this.body.worldToLocal(A));
    });
    this.claws.forEach((claw, i) => {
      const side = i ? -1 : 1;
      const step = Math.sin(b.rel * 0.39 + i * Math.PI);
      const raised = Math.max(up, roar * (i ? 0.6 : 0.9), stagger);
      const fold = down * (1 - collapse);
      const x = mix(4.62 + step * stride * 0.24 - raised * 1.15, 3.43, fold);
      const y = mix(2.94 + Math.max(0, step) * stride * 1.26 + raised * 3.04 + rageKick * 0.65, 2.45, fold);
      const z = mix(2.17 + step * stride * 1.22 + raised * 0.51, 4.20, fold);
      A.set(side * mix(x, 2.20, collapse), mix(y, 1.36, collapse), this.o.position.z + mix(z, 2.2, collapse));
      claw.limb.reach(this.body.worldToLocal(A));
      claw.wrist.parent!.getWorldQuaternion(Q).invert();
      claw.wrist.quaternion.setFromEuler(E.set(-0.19 - raised * 0.68 + fold * 0.15 + collapse * -0.63,
        side * (0.12 + raised * 0.07), side * (0.08 + raised * 0.16 + collapse * 0.85))).premultiply(Q);
      claw.fingers.rotation.x = -raised * 0.42 + fold * 0.14;
      claw.thumb.rotation.x = raised * 0.39 - fold * 0.1;
    });

    this.muzzlePin.getWorldPosition(this.muzzle);
    this.facePin.getWorldPosition(this.face);
    const hit = 1 - smooth(b.hitT, 0, 0.16);
    const heat = 1 + (angry ? 0.23 : 0) + up * 0.32 + roar * 0.38;
    for (const { m, emissive, intensity } of this.materials) {
      m.emissive.copy(emissive);
      if (intensity) m.emissiveIntensity = intensity * heat * (1 - collapse * 0.86);
      else if (m.name === 'hide' || m.name === 'shell') {
        m.emissive.lerp(FLASH, hit);
        m.emissiveIntensity = hit * 0.28;
      }
    }

    this.friend.apply(dying ? smooth(d, 0.3, 1.3) : 0);
    this.fx.begin(time, sim.dist);
    if (wave?.fired) {
      const from = this.o.position.z + 4.75;
      this.fx.wave(Math.max(from, sim.dist - wave.d), from - 0.75,
        smooth(at, 0, 0.13) * (1 - smooth(sim.world - wave.beat, 0.12, 0.52)));
      if (this.lastWave !== wave.id) {
        this.lastWave = wave.id;
        this.fx.ring(A.set(0, 0.65, from), 5.5, 0.35);
      }
    } else this.fx.wave(0, 0, 0);
    if (!this.braced && b.rel < 28) {
      this.braced = true;
      this.fx.ring(A.set(0, 1.1, this.o.position.z + 3), 5.7, 0.46);
    }
    if (this.crack.visible && !this.broken) {
      this.broken = true;
      if (raging) this.fx.ring(this.shoulder.getWorldPosition(A), 3.7, 0.48);
    }
    if (collapse > 0.75 && !this.fell) {
      this.fell = true;
      this.fx.ring(A.set(this.o.position.x, 0.65, this.o.position.z + 2.0), 5.5, 0.48);
    }
    this.fx.mouth(this.muzzle, waiting ? Math.max(charge * (1 - fire), fire * 0.65) : 0, 1.8 + charge * 0.75, CYAN);
    this.fx.end(dt);
  }
}
