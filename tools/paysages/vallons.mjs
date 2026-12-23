// Générateur de l'horizon de la scène Circuit : vallons boisés et crêtes bleues, en plein jour.
//
//   node tools/paysages/vallons.mjs vallons.png
//   cwebp -q 82 -alpha_q 80 vallons.png -o src/assets/vallons.webp
//
// Mêmes repères que collines.mjs. Le soleil est celui de src/render/gl/scenes/circuit.ts.
import { fbm, forest, noise, renderPanorama, sampler, smooth } from './commun.mjs';

const OUT = process.argv[2] || 'vallons.png';
const SIZE = 22000, N = 1536, CELL = SIZE / N;
const SUN_AZ = -52 * Math.PI / 180, SUN_EL = 46 * Math.PI / 180;
const SUN = [Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.cos(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL)];

const H = new Float32Array(N * N);
for(let j = 0; j < N; j++) for(let i = 0; i < N; i++){
  const x = (i + 0.5) * CELL - SIZE / 2, y = (j + 0.5) * CELL - SIZE / 2, r = Math.hypot(x, y);
  const ridge = 1 - Math.abs(fbm(x / 3600 + 4, y / 3600, 5, 43) - 0.5) * 3.0;
  H[j * N + i] = smooth(700, 2800, r) * (smooth(0.30, 0.80, fbm(x / 1600, y / 1600 + 7, 4, 9)) * 185 + 20 * fbm(x / 380, y / 380, 3, 29))
    + smooth(4800, 9800, r) * (120 + 640 * smooth(0.1, 1, ridge) * fbm(x / 5200, y / 5200, 2, 49));
}
const heightAt = sampler(H, N, SIZE);
const woods = (x, y) => smooth(0.44, 0.56, fbm(x / 560 + 9, y / 560, 4, 173));
const { treeTop, crown } = forest(woods, 0.8);

const SUN_RGB = [3.4, 3.15, 2.75], SKY_RGB = [0.40, 0.58, 0.92], AIR = [0.50, 0.66, 0.90];
const FIELDS = [[0.115, 0.200, 0.045], [0.165, 0.235, 0.060], [0.340, 0.290, 0.110], [0.090, 0.165, 0.040]];
function shade(x, y, h, r, out){
  const e = Math.max(CELL, r * 0.0011);
  const gx = (heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e), gy = (heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e);
  const l = 1 / Math.sqrt(1 + gx * gx + gy * gy);
  let ndl = Math.max(0, (-gx * SUN[0] - gy * SUN[1] + SUN[2]) * l), open = 1;
  const wx = x + (fbm(x / 300, y / 300, 2, 201) - 0.5) * 170, wy = y + (fbm(x / 300, y / 300, 2, 207) - 0.5) * 170;
  let c = FIELDS[Math.floor(noise(Math.floor(wx / 260), Math.floor(wy / 190), 3) * 3.999)], k = 0.75 + 0.5 * fbm(x / 60, y / 60, 3, 31);
  const top = treeTop(x, y, h, r);
  if(top > 0){
    c = crown() ? [0.075, 0.125, 0.032] : [0.035, 0.068, 0.030];
    open = 0.35 + 0.65 * Math.min(1, top / 13); ndl = 0.62 * open; k = 0.45 + 1.1 * noise(x / 2.2, y / 2.2, 197);
  } else if(woods(x, y) > 0.2) c = [0.05, 0.08, 0.03];
  const f = 1 - Math.exp(-Math.pow(r / 6800, 1.25));
  for(let q = 0; q < 3; q++) out[q] = c[q] * k * (SUN_RGB[q] * ndl + SKY_RGB[q] * open * 0.9) * (1 - f) + AIR[q] * f;
}

renderPanorama(OUT, { heightAt, treeTop, shade, eye: 4, near: 760, far: 10900 });
