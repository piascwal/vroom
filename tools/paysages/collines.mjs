// Générateur de l'horizon de la scène Coucher de soleil : collines cultivées à contre-jour.
//
//   node tools/paysages/collines.mjs collines.png
//   cwebp -q 80 -alpha_q 80 collines.png -o src/assets/collines.webp
//
// Repère : x vers la droite, y vers l'avant (cap 0), la voiture au centre, en mètres. Le soleil
// et la brume sont ceux de src/render/gl/scenes/sunset.ts et sunset-look.ts.
import { fbm, hash, noise, renderPanorama, sampler, smooth } from './commun.mjs';

const OUT = process.argv[2] || 'collines.png';
const SIZE = 22000, N = 2048, CELL = SIZE / N;
const SUN_AZ = -14 * Math.PI / 180, SUN_EL = 6 * Math.PI / 180;

const H = new Float32Array(N * N);
for(let j = 0; j < N; j++) for(let i = 0; i < N; i++){
  const x = (i + 0.5) * CELL - SIZE / 2, y = (j + 0.5) * CELL - SIZE / 2, r = Math.hypot(x, y);
  const wx = x + (fbm(x / 1500, y / 1500, 2, 71) - 0.5) * 900, wy = y + (fbm(x / 1500, y / 1500, 2, 83) - 0.5) * 900;
  const swell = fbm(wx / 1500, wy / 1500, 3, 5), broad = fbm(x / 4200, y / 4200, 2, 13);
  const far = smooth(5200, 10500, r);
  H[j * N + i] = smooth(700, 2600, r) * (smooth(0.28, 0.80, swell) * (90 + 150 * broad) + 26 * fbm(x / 420, y / 420, 3, 29))
    + far * (120 + 560 * smooth(0.35, 0.8, fbm(x / 2600, y / 2600, 4, 37)));
}
const heightAt = sampler(H, N, SIZE);

const SUN = [Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.cos(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL)];
const shadowMap = new Float32Array(N * N);
for(let j = 0; j < N; j++) for(let i = 0; i < N; i++){
  const x = (i + 0.5) * CELL - SIZE / 2, y = (j + 0.5) * CELL - SIZE / 2, h0 = H[j * N + i];
  let lit = 1;
  for(let d = CELL * 1.5; d < 4200 && lit > -1; d *= 1.09){
    lit = Math.min(lit, (h0 + d * Math.tan(SUN_EL) - heightAt(x + SUN[0] * d, y + SUN[1] * d)) / (d * 0.012 + 3));
  }
  shadowMap[j * N + i] = smooth(-1, 1, lit);
}
const shadowAt = sampler(shadowMap, N, SIZE);

// --- arbres : files de cyprès le long des chemins, bosquets de chênes et de pins ---------
const tree = { h: 0, dx: 0, kind: 0 };
function plant(x, y, cell, seed, chance, height, radius, power){
  const i0 = Math.floor(x / cell - 0.5), j0 = Math.floor(y / cell - 0.5);
  for(let j = j0; j <= j0 + 1; j++) for(let i = i0; i <= i0 + 1; i++){
    const cx = (i + 0.25 + 0.5 * hash(i, j, seed + 1)) * cell, cy = (j + 0.25 + 0.5 * hash(i, j, seed + 2)) * cell;
    if(hash(i, j, seed) > chance(cx, cy)) continue;
    const top = height * (0.65 + 0.6 * hash(i, j, seed + 3)), q = Math.hypot(x - cx, y - cy) / (radius * top);
    if(q >= 1) continue;
    const v = top * Math.pow(1 - Math.pow(q, power), 1 / power);
    if(v > tree.h){ tree.h = v; tree.dx = x - cx; tree.kind = power; }
  }
}
const lane = (x, y) => Math.abs(fbm(x / 1150 + 7, y / 1150, 2, 151) - 0.5);           // chemins sinueux
function treeAt(x, y, r){
  tree.h = 0;
  if(r > 7500) return 0;
  plant(x, y, 11, 301, (a, b) => lane(a, b) < 0.0042 ? 0.85 * smooth(0.42, 0.52, fbm(a / 600, b / 600, 2, 161)) : 0, 15, 0.10, 1.3);
  plant(x, y, 13, 401, (a, b) => smooth(0.60, 0.68, fbm(a / 340, b / 340, 3, 171)) * 0.62, 9, 0.55, 2.4);
  // houppiers irréguliers : sans cela, les bosquets font des boules lisses
  if(tree.h > 0) tree.h *= tree.kind > 2 ? 0.62 + 0.62 * fbm(x / 2.3, y / 2.3, 2, 191) : 0.9 + 0.2 * noise(x / 1.1, y / 1.1, 193);
  return tree.h;
}

// --- matière : parcelles de blé, chaume, labour, prairie ---------------------------------
const FIELDS = [[0.36, 0.215, 0.075], [0.29, 0.185, 0.080], [0.115, 0.070, 0.042], [0.105, 0.115, 0.038], [0.42, 0.26, 0.10], [0.085, 0.10, 0.036]];
const SUN_RGB = [4.6, 2.05, 0.72], SKY_RGB = [0.44, 0.38, 0.50];
function haze(x, y, r){
  const c = Math.max(0, (x * SUN[0] + y * SUN[1]) / (r * Math.cos(SUN_EL)) * 0.5 + 0.5) ** 5;
  return [0.40 + 0.95 * c, 0.235 + 0.30 * c, 0.31 - 0.13 * c];
}
function shade(x, y, h, r, out){
  const e = Math.max(CELL, r * 0.0011);
  const gx = (heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e), gy = (heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e);
  const l = 1 / Math.sqrt(1 + gx * gx + gy * gy);
  // parcelles : mailles déformées, chacune avec sa culture et le sens de ses sillons
  const wx = x + (fbm(x / 300, y / 300, 2, 201) - 0.5) * 170, wy = y + (fbm(x / 300, y / 300, 2, 207) - 0.5) * 170;
  const fi = Math.floor(wx / 230), fj = Math.floor(wy / 170), id = hash(fi, fj, 3), a = hash(fi, fj, 4) * 3.14;
  const base = FIELDS[Math.floor(id * FIELDS.length)];
  const furrow = 0.86 + 0.28 * noise((x * Math.cos(a) + y * Math.sin(a)) / 7, (y * Math.cos(a) - x * Math.sin(a)) / 90, 11);
  const edge = Math.min(Math.abs(wx / 230 - fi - 0.5), Math.abs(wy / 170 - fj - 0.5)) , hedge = Math.max(Math.abs(wx / 230 - fi - 0.5), Math.abs(wy / 170 - fj - 0.5));
  let k = furrow * (0.8 + 0.4 * fbm(x / 60, y / 60, 3, 31)) * (hedge > 0.485 && edge < 0.5 ? 0.35 : 1);
  let c = base.map(v => v * k), ndl = Math.max(0, (-gx * SUN[0] - gy * SUN[1] + SUN[2]) * l), glow = 0.10, open = 1;
  if(treeAt(x, y, r) > 0){
    const v = 0.6 + 0.8 * noise(x / 1.9, y / 1.9, 197);
    c = [0.034 * v, 0.036 * v, 0.014 * v]; open = 0.55 + 0.45 * Math.min(1, tree.h / 9);
    ndl = 0.10 + 0.55 * smooth(0.55, 1, Math.abs(tree.dx) / 2.2); glow = 0;                // liseré du contre-jour
  }
  // chaume et blé laissent passer la lumière rasante
  const sun = (ndl + glow * Math.max(0, SUN[1])) * shadowAt(x, y);
  const air = haze(x, y, r), f = 1 - (1 - (1 - Math.exp(-Math.pow(r / 5200, 1.15)))) * (1 - 0.55 * Math.exp(-h / 38) * smooth(900, 3800, r));
  for(let q = 0; q < 3; q++) out[q] = c[q] * (SUN_RGB[q] * sun + SKY_RGB[q] * open) * (1 - f) + air[q] * f;
}

renderPanorama(OUT, { heightAt, shade, eye: 4, near: 760, far: 10900, treeTop: (x, y, h, r) => treeAt(x, y, r) });
