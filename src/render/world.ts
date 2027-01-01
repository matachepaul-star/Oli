import * as THREE from 'three';
import { BEAT_LEN } from '../contracts.ts';
import type { Built, ThemeId } from '../game/level.ts';
import { meshesOf, type Assets } from './assets.ts';
import { FIRES, type Forge, type Source } from './foundry.ts';
import { BUBBLES, LIGHTS, type Glow, type Nest } from './hive.ts';
import { hall } from './press.ts';
import { THEMES } from './themes.ts';

/** One placed copy of a module. `d` is its distance along the road. */
interface Item { d: number; x: number; m: THREE.Matrix4 }
const AHEAD = 230, BEHIND = -24;
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const item = (d: number, x = 0, y = 0, ry = 0, s = 1, mirror = false): Item => ({ d, x, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, -d), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(mirror ? -s : s, s, s)) });

const NEAR_LOD = 50;
/** A module drawn many times; only copies near the camera are submitted, distant ones as the light version. */
class Field {
  private hi: { i: THREE.InstancedMesh; local: THREE.Matrix4 }[]; private lo: { i: THREE.InstancedMesh; local: THREE.Matrix4 }[] = []; private tmp = new THREE.Matrix4();
  constructor(private parent: THREE.Object3D, src: THREE.Object3D, public items: Item[], private max: number, private shadow: boolean, light?: THREE.Object3D, private reach = AHEAD, private near = NEAR_LOD, private behind = BEHIND, private close = 10) {
    this.hi = this.make(src, light ? close : max); if (light) this.lo = this.make(light, max); this.sort();
  }
  private make(src: THREE.Object3D, max: number) {
    return meshesOf(src).map(m => {
      const i = new THREE.InstancedMesh(m.geometry, m.material, max); i.name = src.name; i.castShadow = this.shadow; i.receiveShadow = true; i.frustumCulled = false; this.parent.add(i); return { i, local: m.matrixWorld.clone() };
    });
  }
  /** Frees the instance buffers; geometry and materials are shared and stay. */
  dispose() { for (const { i } of [...this.hi, ...this.lo]) { i.removeFromParent(); i.dispose(); } }
  sort() { this.items.sort((a, b) => a.d - b.d); }
  update(dist: number) {
    let h = 0, l = 0; const lod = this.lo.length > 0;
    for (const p of this.items) {
      if (p.d < dist + this.behind) continue; if (p.d > dist + this.reach) break;
      if (lod && (h >= this.close || p.d > dist + this.near || Math.abs(p.x) > 18)) { if (l < this.max) { for (const { i, local } of this.lo) i.setMatrixAt(l, this.tmp.multiplyMatrices(p.m, local)); l++; } }
      else if (h < this.max) { for (const { i, local } of this.hi) i.setMatrixAt(h, this.tmp.multiplyMatrices(p.m, local)); h++; }
    }
    for (const [list, n] of [[this.hi, h], [this.lo, l]] as const) for (const { i } of list) { i.count = n; i.visible = n > 0; i.instanceMatrix.needsUpdate = true; }
  }
}
interface Rotor { d: number; m: THREE.Matrix4; spin: number; speed: number }
interface Citizen { d: number; m: THREE.Matrix4; ph: number; /** Only for the ones set free at the end: how much of the hop they do. */ size?: number }
/** How each near-row building sits: distance from the road, height, turn. Eggs have no foundation, so they cling to the road edge. */
const NEAR: Record<string, [number, number, number]> = { house: [11.4, 0, 0.62], house_x: [11.4, 0, 0.62], turbine_tower: [13.6, -3.5, 0.6], turbine_tower_x: [13.6, -3.5, 0.6], dome_lab: [12, -1.4, 0.6], dome_lab_x: [12, -1.4, 0.6], spire: [11.5, -4, 0.4], crane: [11.5, -1, 0], ruin: [11.5, -1.6, 0.5], eggs: [5.7, 0.1, 0.3], hive_spire: [13, -5, 0.4],
  leaning_tower: [13.8, -1, 0.35], turbine_husk: [12.6, -1.6, 0.45], dome_husk: [13.4, -1.2, 0.4], silk_spire: [15, -1.5, 0.2], rubble_a: [9.4, -0.2, 0.3], rubble_b: [9.6, -0.2, 0.35],
  dock_tower: [13.2, 0, 0.62], dock_tower_x: [13.2, 0, 0.62], port_crane: [11.8, 0, 1.2], crane_load: [12.4, 0, 1.3], control_house: [10.6, -0.2, 0.55], control_house_x: [10.6, -0.2, 0.55], quay: [11.4, -0.3, 0.75], quay_x: [11.4, -0.3, 0.75], whale: [15, 0, 0.95], whale_x: [15, 0, 0.95],
  stack: [13.2, 0, 0.62], gas_dome: [10.6, -0.2, 0.55], ladle: [12, 0, 1.25], mold_rack: [11.4, -0.3, 0.75],
  comb_tower: [13.8, 0, 0.5], comb_tiers: [12.8, -0.3, 0.5], sac_tree: [13, 0, 1.2], resin_column: [12.8, 0, 0.5], hive_house: [12.4, 0, 0.62], hive_turbine: [14, -2.5, 0.6], light_well: [12.8, -0.4, 0.4] };
const BIG = new Set(['road_slab', 'road_slab_b', 'road_edge', 'road_slab_r', 'road_slab_r2', 'road_edge_r', 'road_slab_p', 'road_slab_p2', 'road_edge_p', 'road_slab_f', 'road_slab_f2', 'road_edge_f', 'road_slab_h', 'road_slab_h2', 'road_edge_h']), SHADOWED = new Set(['bollard', 'gearpost', 'beacon', 'arch']), /** Rows of heavy pieces standing wall to wall: the full version only close by, and none far behind his back. */ PACKED = new Set(['forge_hall', 'forge_roof', 'comb_wall', 'rib_roof']);

/** Pools of lamp light on the plates: cheap decals instead of real lights. */
function decal(color: string, r: number, k: number) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, G = g.createRadialGradient(64, 64, 0, 64, 64, 64); G.addColorStop(0, '#fff'); G.addColorStop(0.35, '#777'); G.addColorStop(1, '#000'); g.fillStyle = G; g.fillRect(0, 0, 128, 128);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.7, r * 2.2, 1, 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); mesh.updateMatrixWorld(); return mesh;
}

export class World {
  /** Everything that scrolls. Children sit at z = -distance. */
  track = new THREE.Group();
  private fields = new Map<string, Field>(); private last = NaN; private finish: THREE.Object3D;
  private rotors: Rotor[] = []; private rotorMesh: { i: THREE.InstancedMesh; local: THREE.Matrix4 }[] = [];
  private citizens: Citizen[] = []; private bot: { i: THREE.InstancedMesh; arm: -1 | 0 | 1; pivot: THREE.Vector3; local: THREE.Matrix4 }[] = [];
  private a = new THREE.Matrix4(); private b = new THREE.Matrix4(); private cheer = 0; private key = ''; private amber = decal('#ffb04a', 2, 0.2); private teal = decal('#22e3dc', 1.8, 0.07);
  constructor(scene: THREE.Scene, private assets: Assets, private forge: Forge, private nest: Nest) {
    scene.add(this.track); forge.dress(assets.props.get('great_forge')); nest.dress(assets.props);
    const rotor = assets.props.get('rotor'); if (rotor) this.rotorMesh = meshesOf(rotor).map(m => ({ i: this.inst(m, 90), local: m.matrixWorld.clone() }));
    const bot = assets.props.get('citizen'); if (bot) this.bot = meshesOf(bot).map(m => {
      let arm: -1 | 0 | 1 = 0, p: THREE.Object3D | null = m; const pivot = new THREE.Vector3(); while (p) { if (/^arm[LR]/.test(p.name)) { arm = p.name[3] === 'L' ? 1 : -1; p.getWorldPosition(pivot); break; } p = p.parent; }
      return { i: this.inst(m, 60), arm, pivot, local: m.matrixWorld.clone() };
    });
    // Materials only later levels use must sit in the scene from the start, instanced, or they would compile on the switch.
    { const seen = new Set<string>(); for (const o of assets.props.values()) for (const m of meshesOf(o)) { const k = (m.material as THREE.Material).name + (m.geometry.attributes.color ? '' : '-'); if (!seen.has(k)) { seen.add(k); this.inst(m, 1).count = 0; } } }
    this.finish = assets.props.get('finish_gate') ?? new THREE.Group(); this.finish.visible = false; this.track.add(this.finish);
  }
  /** Lays out the scenery of a level in place of the previous one. The same level again only resets it. */
  load({ sections, endBeat, bossBeat }: Pick<Built, 'sections' | 'endBeat' | 'finishBeat' | 'bossBeat'>, theme: ThemeId, chapter?: { number: number; total: number }): void {
    const key = [theme, chapter?.number, endBeat, bossBeat, ...sections.map(s => s.beat)].join(); if (key === this.key) return this.reset(); this.key = key;
    for (const f of this.fields.values()) f.dispose();
    this.fields.clear(); this.rotors = []; this.citizens = []; this.revived = []; this.cheer = 0; this.last = NaN;
    const T = THEMES[theme], { props } = this.assets, air = T.air ?? 1;
    let s = chapter ? 7 + (chapter.number - 1) * 131 : 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const L: Record<string, Item[]> = {}, put = (n: string, p: Item) => { (L[n] ??= []).push(p); }, len = endBeat + 260;
    const districtProgress = (beat: number) => chapter ? (chapter.number - 1 + beat / endBeat) / chapter.total : beat / endBeat;
    // Landmarks are spread over the whole chapter, except in the City, where each level places them within its own length.
    const spread = theme === 'city' ? undefined : chapter;
    const place = (beat: number) => spread ? districtProgress(beat) : beat / endBeat;
    const stageDistance = (f: number) => (spread ? f * spread.total - spread.number + 1 : f) * endBeat * BEAT_LEN;
    const lost = (beat: number, side: number) => T.lost(districtProgress(beat), side);
    const lair = (beat: number) => (!chapter || chapter.number === chapter.total) && beat > endBeat - 6;
    const deckAt = (beat: number, side: number) => lair(beat) ? 'hive' : rnd() < lost(beat, side) ? 'lost' : 'alive';
    const face = (side: number, turn = 0.72) => -side * turn;

    for (let i = -24; i < len; i++) {
      const d = i * BEAT_LEN, k = ((i % 8) + 8) % 8;
      put(k === 4 ? T.road.other : T.road.slab, item(d));
      for (const side of [-1, 1]) {
        put(T.road.edge, item(d, side * 4.15, 0, side > 0 ? 0 : Math.PI));
        const l = lost(i, side), { name, most, flip } = T.growth;
        for (const n of T.marks(i, l)) put(n, item(d + 2, side * 4.15, 0.56, n === 'gearpost' ? side * -0.35 : 0));
        if (rnd() < l * most && k % 2 === 1) put(name, item(d + rnd() * 3, side * 4.15, 0, flip && side < 0 ? Math.PI : 0, 1, !flip && side < 0));
      }
    }
    // Landmarks and long runs first: the near row makes room for them.
    const taken: { side: number; a: number; b: number }[] = [], end = len * BEAT_LEN;
    const runs = (T.runs ?? []).map(r => ({ ...r, a: spread ? Math.max(-28, stageDistance(r.from)) : stageDistance(r.from), b: Math.min(end, stageDistance(r.to)) })).filter(r => r.a < r.b);
    for (const { name, f, side, x, y, turn } of T.landmarks ?? []) { const d = stageDistance(f); if (runs.some(r => r.side === side && d > r.a - 20 && d < r.b + 24)) continue; if ((!spread || d >= -24) && d < end) { put(name, item(d, side * x, y, face(side, turn))); taken.push({ side, a: d - 17, b: d + 17 }); } }
    for (const { deck, cap, a, b, side, x, y, step } of runs) {
      let n = 0; const at = (d: number) => item(d, side * x, y, face(side, Math.PI / 2));
      for (let d = a; d < b; d += step) put(deck[n++ % deck.length], at(d)); if (cap) for (const k of [-0.5, n - 0.5]) put(cap, at(a + k * step)); taken.push({ side, a: a - 16, b: b + 4 });
    }
    // Near row: the buildings you run past. A shuffled deck per bank, so neighbours never repeat.
    for (const side of [-1, 1]) {
      let n = side > 0 ? 3 : 0;
      for (let d = -20; d < len * BEAT_LEN; d += (19 + rnd() * 4) * air) {
        const beat = d / BEAT_LEN, deck = T.near(place(beat), side)[deckAt(beat, side)]; if (taken.some(t => t.side === side && d > t.a && d < t.b)) continue; const name = deck[n++ % deck.length], [x, y, t] = NEAR[name];
        put(name, item(d, side * (x + rnd() * 1.2), y - rnd() * 0.5, face(side, t + rnd() * 0.15), name === 'hive_spire' ? 0.8 + rnd() * 0.4 : 1));
      }
      // Second row, lower and hazier.
      for (let d = 0; d < len * BEAT_LEN; d += (25 + rnd() * 9) * air) {
        const beat = d / BEAT_LEN, pick = T.far(place(beat))[deckAt(beat, side)];
        put(pick[Math.floor(rnd() * pick.length)], item(d, side * (25 + rnd() * 12), -5 + rnd() * 2.5, face(side, 0.5 + rnd() * 0.3), 1 + rnd() * 0.35));
      }
      for (let d = 40, k = side > 0 ? 1 : 0; d < len * BEAT_LEN; d += 62, k++) { const beat = d / BEAT_LEN; if (!T.spire || !lair(beat) && lost(beat, side) < 0.7) put(T.skyline[k % 2], item(d, side * (68 + rnd() * 18), -9, face(side, 0.5), 1.1)); else put(T.spire, item(d, side * (52 + rnd() * 26), -9, rnd() * 6, 2 + rnd())); }
    }
    if (T.drapes) for (const side of [-1, 1]) for (let d = side > 0 ? 34 : 22; d < end; d += 24) if (rnd() < T.drapes.chance(place(d / BEAT_LEN))) put(T.drapes.name, item(d + rnd() * 6, side * (16.4 + rnd() * 1.4), rnd() * 2.5, face(side, Math.PI / 2 + rnd() * 0.3 - 0.15)));
    if (T.roof) for (let i = 0; i < len; i++) if (T.roof.at(place(i))) put(T.roof.name, item(i * BEAT_LEN, 0, 0, i % 2 ? Math.PI : 0));
    { const r = (T.roof && L[T.roof.name]) ?? []; hall.from = (r[0]?.d ?? Infinity) / BEAT_LEN; hall.to = (r.at(-1)?.d ?? -Infinity) / BEAT_LEN; }
    sections.map(s => s.beat).filter(b => b > 0 && b < endBeat).forEach((b, i) => { const n = T.gate(i, districtProgress(b)); if (n) put(props.has(n) ? n : 'arch', item(b * BEAT_LEN + 4)); });
    if (bossBeat < Infinity) for (let b = endBeat + 2, n = 0; b < len; b += T.bossGate.every) { const g = T.bossGate.name(n++); if (g) put(g, item(b * BEAT_LEN)); }

    for (const [n, list] of Object.entries(L)) { const src = props.get(n); if (src) this.fields.set(n, new Field(this.track, src, list, BIG.has(n) ? 80 : 44, SHADOWED.has(n), props.get(n + '_lo'), T.skyline.includes(n) ? theme === 'hive' ? 330 : 420 : n === T.growth.name ? 110 : AHEAD, ...(PACKED.has(n) ? [n === 'comb_wall' ? 24 : n === 'rib_roof' ? 28 : 36, -17] : BIG.has(n) ? [NEAR_LOD, BEHIND, 20] : []))); }
    for (const [n, f] of this.fields) for (const it of f.items) { this.addRotors(n, it, 1); this.addCitizens(n, it, rnd); }

    this.pools('amber', L.bollard ?? L.brazier); this.pools('teal', L.beacon ?? L.cell_lamp);
    const fires: Source[] = [], v = new THREE.Vector3(); for (const n in FIRES) for (const [kind, x, y, z, size] of FIRES[n]) for (const it of L[n] ?? []) { v.set(x, y, z).applyMatrix4(it.m); fires.push({ kind, x: v.x, y: v.y, d: -v.z, size }); }
    this.forge.set(fires);
    const glows: Glow[] = []; for (const n in LIGHTS) for (const [kind, x, y, z, size] of LIGHTS[n]) for (const it of L[n] ?? []) { v.set(x, y, z).applyMatrix4(it.m); glows.push({ kind, x: v.x, y: v.y, d: -v.z, size }); }
    this.nest.set(glows, place(0), place(endBeat), endBeat * BEAT_LEN);
  }
  private inst(m: THREE.Mesh, max: number) { const i = new THREE.InstancedMesh(m.geometry, m.material, max); i.frustumCulled = false; i.castShadow = false; i.receiveShadow = false; this.track.add(i); return i; }
  private sockets(name: string, prefix: string) { const r: THREE.Object3D[] = []; this.assets.props.get(name)?.traverse(o => { if (o.name.startsWith(prefix) && !(o as THREE.Mesh).isMesh) r.push(o); }); return r; }
  private addRotors(name: string, it: Item, spin: number) { for (const o of this.sockets(name, 'rotor_')) this.rotors.push({ d: it.d, m: it.m.clone().multiply(o.matrixWorld), spin: it.d, speed: spin }); }
  private addCitizens(name: string, it: Item, rnd: () => number) { for (const o of this.sockets(name, 'bot_')) this.citizens.push({ d: it.d, m: it.m.clone().multiply(o.matrixWorld), ph: rnd() * 6 }); }
  private pools(kind: 'amber' | 'teal', lamps: Item[] = []) { this.fields.set('pool_' + kind, new Field(this.track, this[kind], lamps.map(p => item(p.d, Math.sign(p.x) * 2.75, 0.012)), 44, false)); }
  /** A Colossus fell: the next choked turbine tower ahead lights up again. Returns where, for effects. */
  revive(dist: number): THREE.Vector3 | null {
    const from = this.fields.get('turbine_tower_x'), to = this.fields.get('turbine_tower'); if (!from || !to) return null;
    const k = from.items.findIndex(p => p.d > dist + 14 && p.d < dist + 110 && Math.abs(p.x) < 20); if (k < 0) return null;
    const it = from.items.splice(k, 1)[0]; to.items.push(it); to.sort(); const n = this.rotors.length; this.addRotors('turbine_tower', it, 1); for (let i = n; i < this.rotors.length; i++) this.rotors[i].speed = 5; this.rotors.sort((a, b) => a.d - b.d);
    this.revived.push(it); this.cheer = 2.5; this.last = NaN; return new THREE.Vector3(it.x, 9, -(it.d - dist));
  }
  private revived: Item[] = [];
  /** Back to the untouched level for a new run. */
  reset() {
    const from = this.fields.get('turbine_tower'), to = this.fields.get('turbine_tower_x'); if (!from || !to || !this.revived.length) return;
    for (const it of this.revived) { from.items.splice(from.items.indexOf(it), 1); to.items.push(it); this.rotors = this.rotors.filter(r => r.d !== it.d); } to.sort(); this.revived = []; this.last = NaN;
  }
  /** The end of the story: robots pop up along both parapets, and more of them rise out of the comb in bubbles of light. */
  private released(dist: number, time: number, free: number): Citizen[] {
    const out: Citizen[] = [], frac = (v: number) => v - Math.floor(v), h = (n: number) => frac(Math.sin(n * 91.345) * 47453.545);
    for (let i = Math.floor((dist - 2) / 2.6); i * 2.6 < dist + 46; i++) for (const side of [-1, 1]) {
      const r = h(i * 2 + side * 0.37), d = i * 2.6 + r * 1.2, k = smooth(0, 0.22, free * 1.25 - 0.25 - Math.max(0, d - dist) / 90 - r * 0.2); if (r > 0.72 || k <= 0) continue;
      out.push({ d, ph: r * 40, size: 1, m: new THREE.Matrix4().compose(new THREE.Vector3(side * 4.15, 0.56, -d), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -side * (0.5 + r * 0.5), 0)), new THREE.Vector3(k, k * (1 + 0.3 * Math.sin(Math.PI * k)), k)) });
    }
    const b = this.nest.bubbles, up = smooth(0.15, 0.6, free);
    for (let i = 0; i < BUBBLES; i++) {
      const life = time * (0.045 + 0.02 * h(i)) + h(i + 9), t = frac(life), n = i + Math.floor(life) * 7, side = i % 2 ? 1 : -1, x = side * (6.2 + 8 * h(n + 3)) + Math.sin(time * 0.7 + i) * 0.5, z = -(5 + 27 * h(n + 5)), y = -7 + t * 27, s = up * smooth(0, 0.12, t) * (0.9 + 0.3 * h(n + 1));
      b.setXYZW(i, x, y + 0.62 * s, z, 1.25 * s); if (s > 0.01) out.push({ d: dist - z, ph: i, size: 0.25, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z - dist), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -side * 0.5 + Math.sin(time * 0.8 + i) * 0.4, Math.sin(time * 0.9 + i * 2) * 0.2)), new THREE.Vector3(s, s, s)) });
    }
    b.needsUpdate = true; return out;
  }
  showFinish(beat: number | null) { this.finish.visible = beat !== null; if (beat !== null) this.finish.position.z = -beat * BEAT_LEN; }
  update(dist: number, time: number, dt: number) {
    const free = this.nest.free; this.track.position.z = dist; this.cheer = Math.max(free * 1.6, this.cheer - dt);
    const k = Math.floor(dist / BEAT_LEN); if (k !== this.last) { if (Number.isNaN(this.last)) { this.rotors.sort((a, b) => a.d - b.d); this.citizens.sort((a, b) => a.d - b.d); } this.last = k; for (const x of this.fields.values()) x.update(dist); }
    let n = 0;
    for (const r of this.rotors) {
      if (r.d < dist + BEHIND) continue; if (r.d > dist + 300 || n >= 90) break;
      r.speed += (1 - r.speed) * Math.min(1, dt * 0.5); r.spin += dt * 2.6 * r.speed; this.a.makeRotationZ(r.spin); this.b.multiplyMatrices(r.m, this.a);
      for (const p of this.rotorMesh) p.i.setMatrixAt(n, this.a.multiplyMatrices(this.b, p.local)); n++;
    }
    for (const p of this.rotorMesh) { p.i.count = n; p.i.instanceMatrix.needsUpdate = true; }
    n = 0;
    const crowd = free > 0.02 ? [...this.released(dist, time, free), ...this.citizens] : this.citizens; // they come first: the socket ones may run out
    for (const c of crowd) {
      if (c.d < dist - 12 && c.size === undefined) continue; if (n >= 60 || c.size === undefined && c.d > dist + 90) break;
      const near = 1 - smooth(20, 70, c.d - dist), hop = Math.abs(Math.sin(time * 5 + c.ph)) * 0.22 * Math.max(near, Math.min(1, this.cheer));
      for (const p of this.bot) {
        this.a.makeTranslation(0, c.size === undefined ? hop : hop * c.size, 0).premultiply(c.m);
        if (p.arm) { const w = p.arm * (0.25 + near * (0.95 + Math.sin(time * 11 + c.ph) * 0.35)); this.a.multiply(this.b.makeTranslation(p.pivot.x, p.pivot.y, p.pivot.z)).multiply(this.b.makeRotationZ(w)).multiply(this.b.makeTranslation(-p.pivot.x, -p.pivot.y, -p.pivot.z)); }
        p.i.setMatrixAt(n, this.a.multiply(p.local));
      }
      n++;
    }
    for (const p of this.bot) { p.i.count = n; p.i.instanceMatrix.needsUpdate = true; }
  }
}
