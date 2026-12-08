// Les matières partagées des deux habitacles. MeshPhysicalMaterial pour ce qui est verni
// (carbone, peinture), MeshStandardMaterial pour le reste.
import * as THREE from 'three';
import { carbon, gripRubber, leather, liveryStripe, repeat, suede, tyreTread } from './textures';

function mirrorGradient() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d')!, l = g.createLinearGradient(0, 0, 0, 64);
  l.addColorStop(0, '#9aa4b0'); l.addColorStop(0.48, '#6b7480'); l.addColorStop(0.55, '#1c1f24'); l.addColorStop(1, '#0b0c0e');
  g.fillStyle = l; g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeMaterials() {
  const c = repeat(carbon(), 6, 6);
  return {
    carbon: new THREE.MeshPhysicalMaterial({
      map: c.map, normalMap: c.normalMap, normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.42, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08,
    }),
    carbonFine: (u: number, v: number) => {
      const s = repeat(carbon(), u, v);
      return new THREE.MeshPhysicalMaterial({
        map: s.map, normalMap: s.normalMap, normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.42, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08,
      });
    },
    suede: (u = 4, v = 4) => {
      const s = repeat(suede(), u, v);
      return new THREE.MeshStandardMaterial({ color: '#7a7a7a', map: s.map, normalMap: s.normalMap, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 1, envMapIntensity: 0.3 });
    },
    leather: (u = 6, v = 6) => {
      const s = repeat(leather(), u, v);
      return new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.78 });
    },
    grip: (u = 3, v = 3) => {
      const s = repeat(gripRubber(), u, v);
      return new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.9 });
    },
    tread: () => {
      const s = repeat(tyreTread(), 1, 18);
      return new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughness: 0.82 });
    },
    paint: (color: string, metal = 0.35) => new THREE.MeshPhysicalMaterial({
      color, roughness: 0.38, metalness: metal, clearcoat: 1, clearcoatRoughness: 0.04,
    }),
    livery: (base: string, stripe: string) => new THREE.MeshPhysicalMaterial({
      map: liveryStripe(base, stripe).map, roughness: 0.4, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05,
    }),
    satin: (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.6 }),
    matte: (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 }),
    // rétroviseurs : on ne reflète pas le vrai décor arrière ; un dégradé ciel / route teinté
    // par le paysage (voir lightFromScene) suffit à les lire comme des miroirs
    mirror: new THREE.MeshStandardMaterial({ color: '#30353c', roughness: 0.12, metalness: 0.9, envMapIntensity: 0.25, emissive: '#ffffff', emissiveMap: mirrorGradient(), emissiveIntensity: 0.5 }),
    glow: (color: string, strength = 2) => new THREE.MeshStandardMaterial({ color: '#111', emissive: color, emissiveIntensity: strength, roughness: 0.4 }),
  };
}
export type Materials = ReturnType<typeof makeMaterials>;
