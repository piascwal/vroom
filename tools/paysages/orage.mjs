// Générateur de l'horizon de la scène Orage : collines boisées sous un ciel couvert, mangées par la pluie.
//
//   node tools/paysages/orage.mjs collines-orage.png
//   cwebp -q 90 -alpha_q 80 collines-orage.png -o src/assets/collines-orage.webp
import { fbm, forest, noise, renderPanorama, sampler, smooth } from './commun.mjs';

const OUT = process.argv[2] || 'collines-orage.png';
const SIZE = 22000, N = 1536, CELL = SIZE / N;

const H = new Float32Array(N * N);
for(let j = 0; j < N; j++) for(let i = 0; i < N; i++){
  const x = (i + 0.5) * CELL - SIZE / 2, y = (j + 0.5) * CELL - SIZE / 2, r = Math.hypot(x, y);
  const ridge = 1 - Math.abs(fbm(x / 2900, y / 2900, 5, 341) - 0.5) * 3.2;
  H[j * N + i] = smooth(700, 2600, r) * (smooth(0.30, 0.78, fbm(x / 1700, y / 1700, 4, 307)) * 160 + 22 * fbm(x / 380, y / 380, 3, 329))
    + smooth(3600, 8000, r) * (100 + 560 * smooth(0.1, 1, ridge) * fbm(x / 5200, y / 5200, 2, 347));
}
const heightAt = sampler(H, N, SIZE);
const woods = (x, y) => smooth(0.42, 0.54, fbm(x / 620, y / 620, 4, 371));
const { treeTop, crown } = forest(woods);

function shade(x, y, h, r, out){
  let c = [0.100, 0.120, 0.055], open = 1;
  const k = 0.7 + 0.6 * fbm(x / 70, y / 70, 3, 331), top = treeTop(x, y, h, r);
  if(top > 0){
    c = crown() ? [0.045, 0.058, 0.028] : [0.026, 0.038, 0.026];
    open = 0.35 + 0.65 * Math.min(1, top / 14) * (0.6 + 0.8 * noise(x / 2.4, y / 2.4, 397));
  } else if(woods(x, y) > 0.2) c = [0.035, 0.042, 0.028];
  // la pluie tombe par rideaux : le voile varie d'un versant à l'autre
  const curtain = 0.75 + 0.6 * noise(Math.atan2(x, y) * 7 + 40, 3, 401);
  const f = 1 - Math.exp(-Math.pow(r / 2700 * curtain, 1.2)) * (1 - 0.5 * Math.exp(-h / 30));
  const air = [0.108, 0.128, 0.152], light = [0.34, 0.40, 0.47];
  for(let q = 0; q < 3; q++) out[q] = c[q] * k * light[q] * open * 1.5 * (1 - f) + air[q] * f;
}

renderPanorama(OUT, { heightAt, treeTop, shade, eye: 4, near: 760, far: 10900 });
