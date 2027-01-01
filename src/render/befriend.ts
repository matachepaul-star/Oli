import * as THREE from 'three';

/** A beaten boss is set free: the shadow leaves it, its colours turn light and warm and it glows softly. */
const LIGHT = new THREE.Color('#fff2fb'), GLOW = new THREE.Color('#ffd9f3');
export class Befriend {
  private mats: { m: THREE.MeshStandardMaterial; c: THREE.Color; e: THREE.Color; i: number }[] = []; private was = 0;
  /** Call once the boss has tuned its materials, so their colours are the ones it is drawn with. */
  constructor(o: THREE.Object3D) {
    const seen = new Set<THREE.Material>();
    o.traverse((n: any) => { const m = n.isMesh ? n.material : null; if (m?.isMeshStandardMaterial && !seen.has(m)) { seen.add(m); this.mats.push({ m, c: m.color.clone(), e: m.emissive.clone(), i: m.emissiveIntensity }); } });
  }
  /** `k` 0..1: how far it has come back to the light. Call after the boss has set its own glow for the frame. */
  apply(k: number) {
    if (k <= 0) { if (this.was > 0) for (const { m, c, e, i } of this.mats) { m.color.copy(c); m.emissive.copy(e); m.emissiveIntensity = i; } this.was = 0; return; } // a new fight starts dark again
    this.was = k;
    for (const { m, c } of this.mats) { m.color.copy(c).lerp(LIGHT, k * 0.55); m.emissive.lerp(GLOW, k * 0.6); m.emissiveIntensity = Math.max(m.emissiveIntensity, k * 0.35); }
  }
}
