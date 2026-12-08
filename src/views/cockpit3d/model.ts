import type * as THREE from 'three';
import type { ViewFrame } from '../frame';

/** Un habitacle 3D : sa géométrie, son champ de vision, et ce qui bouge à chaque image. */
export interface CockpitModel {
  root: THREE.Group;
  /** champ de vision vertical, en degrés, selon l'orientation de l'écran */
  fov: { landscape: number; portrait: number };
  update(f: ViewFrame): void;
}
