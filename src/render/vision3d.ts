// Passage des scènes 2D aux paysages en 3D : une scène qui déclare `world3d` est rendue par la
// toile WebGL, et le canevas 2D, devenu transparent, ne porte plus que les véhicules.
import { cameraState } from '../cockpit/state';
import type { View, World3d } from './gl/world3d';
import type { SceneSpec } from './gl/road-scene';

// ?rendu=2d garde l'ancien paysage, ?rendu=3d accepte la 3D même sans carte graphique
const wanted = new URLSearchParams(location.search).get('rendu');

const SCENES_3D: Record<string, () => Promise<{ createScene(): SceneSpec }>> = {
  montagne: () => import('./gl/scenes/mountain'),
  circuit: () => import('./gl/scenes/circuit'),
  desert: () => import('./gl/scenes/desert'),
  nuit: () => import('./gl/scenes/night'),
  ville: () => import('./gl/scenes/city'),
  espace: () => import('./gl/scenes/space'),
  cartoon: () => import('./gl/scenes/cartoon'),
  lune: () => import('./gl/scenes/moon'),
  ocean: () => import('./gl/scenes/ocean'),
  orage: () => import('./gl/scenes/storm'),
  pixel: () => import('./gl/scenes/pixel'),
  sunset: () => import('./gl/scenes/sunset'),
};

let world: World3d | null = null;
let current: string | null = null;     // scène affichée ou en cours de chargement
let failed = wanted === '2d';

async function load(key: string, below: HTMLElement): Promise<void> {
  try {
    const [{ World3d }, { createScene }] = await Promise.all([import('./gl/world3d'), SCENES_3D[key]()]);
    if (current === key) world = new World3d(createScene(), below, wanted === '3d');
  } catch (e) {
    console.warn('Paysage 3D indisponible, on garde le paysage 2D.', e);
    failed = true;
  }
}

/** Dessine la scène `key` en 3D ; `false` si ce n'est pas (encore) possible. */
export function drawWorld3d(key: string, view: Omit<View, 'horizon'>, below: HTMLElement): boolean {
  if (failed) return false;
  if (current !== key) {
    leaveWorld3d();
    current = key;
    void load(key, below);
  }
  if (!world) return false;
  if (world.unusable) { leaveWorld3d(); failed = true; return false; }
  world.render({ ...view, horizon: view.height * cameraState.horizonFrac });
  return true;
}

export function leaveWorld3d(): void {
  world?.dispose();
  world = null;
  current = null;
}
