// Campagne sous l'orage. Même genre de relief et de bois que la scène Nuit, pris 2,5 km plus
// loin, avec des peupliers parmi les chênes. Calcul pur, sans WebGL.
import { CHUNK, type GlowSpot, type PlantSpot } from '../road-scene';
import * as night from './night-terrain';

export { postsOf } from './night-terrain';

const SHIFT = 40;                                 // en tranches

/** Rang des variétés dans `SceneSpec.plants`. */
export const Variant = { Fir: 0, Oak: 2, Shrub: 4, Poplar: 5 } as const;

export const groundHeight = (lat: number, s: number): number => night.groundHeight(lat, s + SHIFT * CHUNK);
export const woods = (lat: number, s: number): number => night.woods(lat, s + SHIFT * CHUNK);
export const grassOf = (index: number): PlantSpot[] => night.grassOf(index + SHIFT);

export const plantsOf = (index: number): PlantSpot[] => night.plantsOf(index + SHIFT).map(p =>
  // un chêne sur trois devient un peuplier, plus élancé
  p.variant === Variant.Oak && p.tone < 0.66 ? { ...p, variant: Variant.Poplar, h: p.h * 1.5 } : p);

/** Catadioptres des balises, dans les phares. */
export const glowsOf = (index: number): GlowSpot[] => night.glowsOf(index).filter(g => g.lat !== 0);
