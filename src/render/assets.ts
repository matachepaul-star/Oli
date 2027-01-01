import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LEVELS, type Level } from '../game/level.ts';
import { nectar, plum } from './hive.ts';
import { rim, roadPlate } from './materials.ts';
import { molten } from './press.ts';

export interface Assets { props: Map<string, THREE.Object3D>; hero: THREE.Object3D; beetle: THREE.Object3D; spitter: THREE.Object3D; queen?: THREE.Object3D; smith?: THREE.Object3D; brute: THREE.Object3D; hopper: THREE.Object3D; cocoon: THREE.Object3D; weaver: THREE.Object3D; wasp: THREE.Object3D; hornet: THREE.Object3D; guard: THREE.Object3D }
export async function loadAssets(onProgress: (f: number) => void): Promise<Assets> {
  const loader = new GLTFLoader(); let done = 0; const names = ['play', 'city', 'city_lo', 'hero', 'beetle', 'spitter', 'brute', 'ruins', 'ruins_lo', 'hopper', 'cocoon', 'weaver', 'port', 'port_lo', 'wasp', 'hornet', 'guard', 'foundry', 'foundry_lo', 'hive', 'hive_lo', 'hive_road'];
  // Keep the Queen's and the Smith's encounters available without downloading their rigs before their chapters exist.
  const late = (['queen', 'smith'] as const).filter(k => LEVELS.some((level: Level) => level.finale.kind === k)); names.push(...late);
  const get = async (n: string) => { const g = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${n}.glb`); onProgress(++done / names.length); return g.scene; };
  const [play, city, cityLo, hero, beetle, spitter, brute, ruins, ruinsLo, hopper, cocoon, weaver, port, portLo, wasp, hornet, guard, foundry, foundryLo, hive, hiveLo, hiveRoad, ...rest] = await Promise.all(names.map(get)); const queen = rest[late.indexOf('queen')], smith = rest[late.indexOf('smith')];
  const props = new Map<string, THREE.Object3D>(), shared = new Map<string, THREE.Material>();
  for (const src of [play, city, cityLo, ruins, ruinsLo, port, portLo, foundry, foundryLo, hive, hiveLo, hiveRoad]) for (const c of [...src.children]) { c.removeFromParent(); c.updateMatrixWorld(true); props.set(c.name, c); }
  for (const p of props.values()) p.traverse((o: any) => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
    // the two scenery files share one set of materials, so the same look is tuned once
    const m = o.material as THREE.MeshStandardMaterial, k = m.name + (m.vertexColors ? '' : '-'); if (!shared.has(k)) shared.set(k, m); o.material = shared.get(k)!;
  });
  for (const m of shared.values()) tune(m as THREE.MeshStandardMaterial);
  for (const r of [hero, beetle, spitter, queen, smith, brute, hopper, cocoon, weaver, wasp, hornet, guard]) r?.traverse((o: any) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return { props, hero, beetle, spitter, queen, smith, brute, hopper, cocoon, weaver, wasp, hornet, guard };
}
/** Scenery light is softer than anything you must react to: enemies, shots and coins keep their full glow. */
const CALM: Record<string, THREE.Color> = { glowT: new THREE.Color('#4a9a9c'), bioGlow: new THREE.Color('#94507f') };
/** Pulls the Swarm from blue-violet to the plum of the concept art. */
const PLUM = new THREE.Color(1.55, 1.5, 0.5);
/** Keeps the silk ivory under the blue night light, which would turn it violet. */
const SILK = new THREE.Color(1.22, 1.1, 0.86);
function tune(m: THREE.MeshStandardMaterial) {
  const glow: Record<string, number> = { glowT: 0.4, glowA: 0.9, bioGlow: 0.42, orb: 0.9, hazard: 1.0 };
  if (glow[m.name] && m.emissive.getHex() !== 0) { m.emissiveIntensity = glow[m.name]; if (CALM[m.name]) { m.emissive.lerp(CALM[m.name], 0.7); m.color.lerp(CALM[m.name], 0.7); } }
  if (m.name === 'bio' || m.name === 'bioDark') m.color.multiply(PLUM);
  if (/^road/.test(m.name)) roadPlate(m); // every road of the island: roadCity, roadForest, roadCloud, roadCave, roadShadow
  if (m.name === 'silk') { m.color.multiply(SILK); m.roughness = 0.55; m.emissive.set('#9a90a6'); m.emissiveIntensity = 0.13; rim(m, '#e2d8e8', 0.22, 2.2); }
  if (m.name === 'ivory') m.color.setRGB(1.16, 1.02, 0.84); // the harbour's shell: a little over white, because the low sun leaves its near side in shade
  if (m.name === 'molten') molten(m);
  if (m.name === 'nectar') nectar(m);
  if (m.name === 'plum') plum(m);
  if (m.name === 'glass') { m.transparent = false; m.roughness = 0.12; }
}
/** Meshes making up a prop, for instancing. */
export function meshesOf(o: THREE.Object3D): THREE.Mesh[] { const r: THREE.Mesh[] = []; o.traverse((m: any) => { if (m.isMesh) r.push(m); }); return r; }
