// Ce que partagent les scènes de campagne boisée (Nuit, Orage) : atlas des feuillages et balises.
import { branchTexture } from '../plants';
import { foliageTexture, moveUv } from '../foliage';

// Atlas : à gauche la branche de sapin ; à droite les feuilles, au-dessus des herbes
export const fir = (g: Float32Array): Float32Array => moveUv(g, 0, 0.5, 0, 1);
export const leaves = (g: Float32Array): Float32Array => moveUv(g, 0.5, 1, 0.5, 0.5);
export const grass = (g: Float32Array): Float32Array => moveUv(g, 0, 1, 0, 0.5);

export function atlas(): HTMLCanvasElement {
  const cv = document.createElement('canvas'), foliage = foliageTexture();
  cv.width = 1024; cv.height = 1024;
  const g = cv.getContext('2d')!;
  g.drawImage(branchTexture(false), 0, 0);
  g.drawImage(foliage, 0, 0, 512, 512, 512, 0, 512, 512);
  g.drawImage(foliage, 512, 0, 512, 512, 512, 512, 512, 512);
  return cv;
}

/** Balise : corps cylindrique de 1 m, tronqué en biseau. */
export function postGeometry(): Float32Array {
  const out: number[] = [], N = 14, R = 0.065;
  const p = (i: number, top: boolean): number[] => { const a = i / N * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); return [x * R, top ? 1 + z * 0.045 : 0, z * R, x, 0, z]; };
  const cap = (i: number): number[] => [...p(i, true).slice(0, 3), 0, 0.82, -0.57];
  for (let i = 0; i < N; i++) {
    out.push(...p(i, false), ...p(i + 1, false), ...p(i + 1, true), ...p(i, false), ...p(i + 1, true), ...p(i, true));
    out.push(0, 1, 0, 0, 0.82, -0.57, ...cap(i), ...cap(i + 1));
  }
  return new Float32Array(out);
}
