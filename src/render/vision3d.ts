// Passage des scènes 2D aux paysages en 3D : une scène qui déclare `world3d` est rendue par la
// toile WebGL, et le canevas 2D, devenu transparent, ne porte plus que les véhicules.
import { cameraState } from '../cockpit/state';
import type { View, World3d } from './gl/world3d';

// ?rendu=2d garde l'ancien paysage, ?rendu=3d accepte la 3D même sans carte graphique
const wanted = new URLSearchParams(location.search).get('rendu');

let world: World3d | null = null;
let state: 'idle' | 'loading' | 'ready' | 'failed' = wanted === '2d' ? 'failed' : 'idle';

async function load(below: HTMLElement): Promise<void> {
  state = 'loading';
  try {
    const { World3d } = await import('./gl/world3d');
    world = new World3d(below, wanted === '3d');
    state = 'ready';
  } catch (e) {
    console.warn('Paysage 3D indisponible, on garde le paysage 2D.', e);
    state = 'failed';
  }
}

/** Dessine le paysage en 3D ; `false` si ce n'est pas (encore) possible. */
export function drawWorld3d(view: Omit<View, 'horizon'>, below: HTMLElement): boolean {
  if (state === 'idle') void load(below);
  if (state !== 'ready' || !world) return false;
  if (world.unusable) { hideWorld3d(); state = 'failed'; return false; }
  world.canvas.hidden = false;
  world.render({ ...view, horizon: view.height * cameraState.horizonFrac });
  return true;
}

export function hideWorld3d(): void {
  if (world && !world.canvas.hidden) world.canvas.hidden = true;
}
