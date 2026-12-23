// Générateur de l'horizon de la scène Nuit : collines boisées sous la lune, hameaux éclairés.
//
//   node tools/paysages/nuit.mjs collines-nuit.png
//   cwebp -q 90 -alpha_q 80 collines-nuit.png -o src/assets/collines-nuit.webp
//
// Mêmes repères que collines.mjs. La lune est celle de src/render/gl/scenes/night.ts.
import { fbm, hash, noise, renderPanorama, sampler, smooth } from './commun.mjs';

const OUT = process.argv[2] || 'collines-nuit.png';
const SIZE = 22000, N = 1536, CELL = SIZE / N;
const MOON_AZ = 17 * Math.PI / 180, MOON_EL = 12 * Math.PI / 180;
const MOON = [Math.sin(MOON_AZ) * Math.cos(MOON_EL), Math.cos(MOON_AZ) * Math.cos(MOON_EL), Math.sin(MOON_EL)];

const H = new Float32Array(N * N);
for(let j = 0; j < N; j++) for(let i = 0; i < N; i++){
  const x = (i + 0.5) * CELL - SIZE / 2, y = (j + 0.5) * CELL - SIZE / 2, r = Math.hypot(x, y);
  const ridge = 1 - Math.abs(fbm(x / 3100, y / 3100, 5, 41) - 0.5) * 3.2;
  H[j * N + i] = smooth(700, 2600, r) * (smooth(0.30, 0.78, fbm(x / 1700, y / 1700, 4, 7)) * 170 + 22 * fbm(x / 380, y / 380, 3, 29))
    + smooth(4600, 9500, r) * (130 + 620 * smooth(0.1, 1, ridge) * fbm(x / 5200, y / 5200, 2, 47));
}
const heightAt = sampler(H, N, SIZE);

const woods = (x, y) => smooth(0.40, 0.52, fbm(x / 620, y / 620, 4, 171));
let shape = 0;                                                     // 0 : pointe d'un sapin, 1 : couronne ronde
function treeTop(x, y, h, r){
  if(r > 7200) return 0;
  const cell = 8.5, i0 = Math.floor(x / cell - 0.5), j0 = Math.floor(y / cell - 0.5), w = woods(x, y);
  let top = 0;
  if(w <= 0) return 0;
  for(let j = j0; j <= j0 + 1; j++) for(let i = i0; i <= i0 + 1; i++){
    if(hash(i, j, 301) > w * 0.92) continue;
    const dx = x - (i + 0.2 + 0.6 * hash(i, j, 302)) * cell, dy = y - (j + 0.2 + 0.6 * hash(i, j, 303)) * cell, d = Math.hypot(dx, dy);
    const round = hash(i, j, 305) < 0.4, height = 9 + 10 * hash(i, j, 304);
    const v = round ? height * 0.75 * Math.sqrt(Math.max(0, 1 - (d / 5.6) ** 2)) : height * Math.max(0, 1 - d / 3.6);
    if(v > top){ top = v; shape = round ? 1 : 0; }
  }
  return top * (0.8 + 0.4 * noise(x / 1.6, y / 1.6, 191));
}

const MOON_RGB = [0.42, 0.58, 0.90], SKY_RGB = [0.050, 0.080, 0.150];
function shade(x, y, h, r, out){
  const e = Math.max(CELL, r * 0.0011);
  const gx = (heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e), gy = (heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e);
  const l = 1 / Math.sqrt(1 + gx * gx + gy * gy);
  let ndl = Math.max(0, (-gx * MOON[0] - gy * MOON[1] + MOON[2]) * l) + 0.05;
  let c = [0.085, 0.095, 0.060], open = 1;
  const k = 0.7 + 0.6 * fbm(x / 70, y / 70, 3, 31), top = treeTop(x, y, h, r);
  if(top > 0){
    c = shape ? [0.040, 0.048, 0.026] : [0.022, 0.032, 0.022];
    open = 0.35 + 0.65 * Math.min(1, top / 14); ndl = 0.10 + 0.35 * open * noise(x / 2.4, y / 2.4, 197);
  } else if(woods(x, y) > 0.2) c = [0.03, 0.035, 0.025];
  // brume basse dans les creux, un peu plus claire sous la lune
  const toward = Math.max(0, (x * MOON[0] + y * MOON[1]) / (r * Math.cos(MOON_EL)) * 0.5 + 0.5) ** 6;
  const air = [0.018 + 0.028 * toward, 0.031 + 0.038 * toward, 0.064 + 0.050 * toward];
  const f = 1 - Math.exp(-Math.pow(r / 5600, 1.2)) * (1 - 0.55 * Math.exp(-h / 26) * smooth(900, 3600, r));
  for(let q = 0; q < 3; q++) out[q] = c[q] * k * (MOON_RGB[q] * ndl * 1.6 + SKY_RGB[q] * open) * (1 - f) + air[q] * f;
}

// --- hameaux : quelques fenêtres et lampes, au pied des collines
const lights = [];
for(let c = 0; c < 17; c++){
  const az = (c + 0.8 * hash(c, 1, 501)) / 17 * Math.PI * 2, r = 2100 + 3600 * hash(c, 2, 501), n = 3 + Math.floor(8 * hash(c, 3, 501));
  for(let k = 0; k < n; k++){
    const a = az + (hash(c, k, 502) - 0.5) * 0.055, d = r + (hash(c, k, 503) - 0.5) * 500, x = Math.sin(a) * d, y = Math.cos(a) * d;
    const warm = hash(c, k, 504), power = 0.35 + 0.65 * hash(c, k, 505);
    lights.push({ x, y, h: heightAt(x, y) + 14, size: 0.9 + 0.6 * power, rgb: (warm < 0.8 ? [0.95, 0.55, 0.20] : [0.75, 0.80, 0.85]).map(v => v * power) });
  }
}

renderPanorama(OUT, { heightAt, treeTop, shade, eye: 4, near: 760, far: 10900, lights });
