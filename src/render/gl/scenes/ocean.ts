// Sous l'eau : une route posée sur le fond, entre récifs, varech et bancs de poissons.
import type { SceneSpec } from '../road-scene';
import { tuftGeometry } from '../foliage';
import { KELP_HALF_WIDTH, brainMesh, branchMesh, fishMesh, jellyMesh, kelpGeometry, kelpTexture, mantaMesh, rockMesh, spongeMesh, tableMesh, turtleMesh } from '../reef';
import { OCEAN_LOOK } from './ocean-look';
import { KINDS, SWIM, grassOf, groundHeight, plantsOf, reef, thingsOf, type Kind } from './ocean-terrain';

const MESHES: Record<Kind, () => Float32Array> = {
  rock: rockMesh, brain: brainMesh, staghorn: () => branchMesh(false), sponge: spongeMesh, fan: () => branchMesh(true),
  table: tableMesh, fish: fishMesh, turtle: turtleMesh, manta: mantaMesh, jelly: jellyMesh,
};
/** Vitesse sur le cercle (rad/s), ondulation du corps, battement des nageoires. */
const MOVES: Partial<Record<Kind, [number, number, number]>> = { fish: [0.20, 0.075, 0], turtle: [0.10, 0, 0.45], manta: [0.075, 0, 0.42], jelly: [0.10, 0, -0.10] };

export function createScene(): SceneSpec {
  return {
    look: OCEAN_LOOK,
    sun: { az: -24 * Math.PI / 180, el: 56 * Math.PI / 180 },
    ground: groundHeight,
    cover: reef,
    plants: [0, 1].map(v => ({ geometry: kelpGeometry(v), half: KELP_HALF_WIDTH })),
    plantsOf,
    leafTexture: kelpTexture,
    solids: KINDS.map(kind => {
      const move = MOVES[kind];
      return { mesh: MESHES[kind](), range: move ? 170 : kind === 'rock' ? 200 : 150, behind: SWIM[kind] ?? 0, shadow: !move, swim: move && [SWIM[kind]!, ...move], spotsOf: (chunk: number) => thingsOf(chunk).filter(t => t.kind === kind) };
    }),
    grass: { geometry: tuftGeometry(), range: 46, spotsOf: grassOf },
    shadow: { half: 46, depth: 90 },
    particles: { count: 260, tint: [0.62, 0.86, 0.90], fall: -0.42 },       // bulles : elles montent
    wind: 0.045,                                                             // la houle, dans le varech
  };
}
