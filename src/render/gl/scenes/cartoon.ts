// Cartoon : une prairie de dessin animé, aplats francs et contours à l'encre.
import type { SceneSpec } from '../road-scene';
import { balloonMesh, bushMesh, cloudMesh, coneTree, eggTree, flowerMesh, mushroomMesh, puffTree, stoneMesh, tuftMesh } from '../toons';
import { CARTOON_LOOK } from './cartoon-look';
import { KINDS, groundHeight, thingsOf, type Kind } from './cartoon-terrain';

const MESHES: Record<Kind, () => Float32Array> = {
  puffA: () => puffTree(1), puffB: () => puffTree(2), cone: coneTree, egg: eggTree, bush: bushMesh, mushroom: mushroomMesh,
  flower: flowerMesh, tuft: tuftMesh, stone: stoneMesh, cloud: cloudMesh, balloon: balloonMesh,
};
const RANGE: Partial<Record<Kind, number>> = { flower: 110, tuft: 80, stone: 160, bush: 260, mushroom: 260, cloud: 640, balloon: 520 };

export function createScene(): SceneSpec {
  return {
    look: CARTOON_LOOK,
    sun: { az: -23 * Math.PI / 180, el: 33 * Math.PI / 180 },
    ground: groundHeight,
    plants: [], plantsOf: () => [],
    solids: KINDS.map(kind => ({
      mesh: MESHES[kind](), range: RANGE[kind] ?? 420, shadow: kind !== 'cloud' && kind !== 'balloon',
      // la montgolfière flotte et tourne lentement
      swim: kind === 'balloon' ? [3, 0.12, 0, 0] as [number, number, number, number] : undefined,
      spotsOf: (chunk: number) => thingsOf(chunk).filter(t => t.kind === kind),
    })),
    outline: [0.010, 2.6],
    shadow: { half: 52, depth: 110, rise: 20 },
    particles: { count: 0, tint: [1, 1, 1], fall: 0 },
  };
}
