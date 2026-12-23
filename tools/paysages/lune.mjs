// Générateur de l'image de la scène Lune, 8192 × 768 : en haut à gauche le disque de la Terre
// (512 × 512), en bas l'horizon de montagnes lunaires (360° sur 11,25°, 256 lignes).
//
//   node tools/paysages/lune.mjs lune.png
//   cwebp -q 88 -alpha_q 90 lune.png -o src/assets/lune.webp
//
// Le soleil est celui de src/render/gl/scenes/moon.ts. Les continents viennent de
// terres-110m.json : données Natural Earth (domaine public), mises en TopoJSON par world-atlas 2.0.2
// (© 2013-2019 Michael Bostock, licence ISC : usage, copie, modification et diffusion libres, avec
// ou sans frais, à condition de garder cette mention ; fourni « en l'état », sans garantie).
import { readFileSync } from 'node:fs';
import { PANO_H, PANO_W, fbm, hash, noise, renderPanorama, sampler, smooth, writePng } from './commun.mjs';

const OUT = process.argv[2] || 'lune.png', RAD = Math.PI / 180;
const SUN_AZ = -100 * RAD, SUN_EL = 17 * RAD;
const SUN = [Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.cos(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL)];

// --- montagnes : massifs arrondis par les impacts, semés de cratères -----------------------
const SIZE = 30000, N = 1500, CELL = SIZE / N, map = new Float32Array(N * N);
for(let j = 0; j < N; j++) for(let i = 0; i < N; i++){
  const x = (i + 0.5) * CELL - SIZE / 2, y = (j + 0.5) * CELL - SIZE / 2, r = Math.hypot(x, y);
  const massif = smooth(0.44, 0.74, fbm(x / 4200 + 3, y / 4200 + 8, 4, 907)) * smooth(3000, 7500, r);
  map[j * N + i] = massif * (640 + 420 * fbm(x / 1500, y / 1500, 3, 911)) + 60 * fbm(x / 900, y / 900, 3, 915) * smooth(700, 2500, r);
}
const base = sampler(map, N, SIZE);
function pit(x, y, cell, seed, share){
  let h = 0; const i0 = Math.floor(x / cell), j0 = Math.floor(y / cell);
  for(let j = j0 - 1; j <= j0 + 1; j++) for(let i = i0 - 1; i <= i0 + 1; i++){
    if(hash(i, j, seed) > share) continue;
    const R = cell * (0.10 + 0.24 * hash(i, j, seed + 1) ** 2), q = Math.hypot(x - (i + hash(i, j, seed + 2)) * cell, y - (j + hash(i, j, seed + 3)) * cell) / R;
    if(q < 1) h += R * (-0.22 + 0.30 * smooth(0.2, 1, q)); else if(q < 1.7) h += R * 0.08 * (1 - smooth(1, 1.7, q));
  }
  return h;
}
const heightAt = (x, y) => base(x, y) + pit(x, y, 1500, 920, 0.6) + pit(x, y, 420, 930, 0.6) + pit(x, y, 170, 935, 0.7) + 26 * (fbm(x / 420, y / 420, 5, 940) - 0.5);
function shade(x, y, h, r, out){
  const e = Math.max(4, r * 0.0012), gx = (heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e), gy = (heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e);
  const l = 1 / Math.sqrt(1 + gx * gx + gy * gy), a = Math.max(0, (-gx * SUN[0] - gy * SUN[1] + SUN[2]) * l), b = Math.max(0, (gx * x + gy * y) / r * l);
  let lit = 2.2 * a / (a + b + 0.35);
  if(a > 0) for(let d = 40, k = 1; k > 0 && d < 5000; d *= 1.4){ k = smooth(-25, 12, h + d * Math.tan(SUN_EL) - heightAt(x + SUN[0] / Math.cos(SUN_EL) * d, y + SUN[1] / Math.cos(SUN_EL) * d)); lit *= k; }
  const t = (0.200 + 0.085 * smooth(0.3, 0.7, noise(x / 700, y / 700, 951) * 0.6 + noise(x / 120, y / 120, 953) * 0.4)) * (0.80 + 0.40 * fbm(x / 60, y / 60, 3, 957));
  [1, 0.97, 0.925].forEach((c, q) => { out[q] = t * c * ([2.55, 2.48, 2.37][q] * lit + 0.045); });
}

// --- Terre : vue de l'espace, l'Afrique et l'Europe de face ---------------------------------
const topo = JSON.parse(readFileSync(new URL('./terres-110m.json', import.meta.url))), [kx, ky] = topo.transform.scale, [tx, ty] = topo.transform.translate;
const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * kx + tx, y * ky + ty]; }); });
const rings = topo.objects.land.geometries.flatMap(g => g.type === 'Polygon' ? [g.arcs] : g.arcs).flat().map(ring => ring.flatMap(k => k < 0 ? [...arcs[~k]].reverse() : arcs[k]))
  // une île à cheval sur l'antiméridien (Fidji) barrerait tout son parallèle
  .filter(ring => !ring.some(([x, y], i) => i && Math.abs(y) < 60 && Math.abs(x - ring[i - 1][0]) > 180));
const LW = 1440, LH = 720, land = new Float32Array(LW * LH);
for(let j = 0; j < LH; j++){
  const lat = 90 - (j + 0.5) / LH * 180, cuts = [];
  for(const ring of rings) for(let i = 1; i < ring.length; i++){
    const [x0, y0] = ring[i - 1], [x1, y1] = ring[i];
    if((y0 > lat) !== (y1 > lat)) cuts.push(x0 + (lat - y0) / (y1 - y0) * (x1 - x0));
  }
  cuts.sort((a, b) => a - b);
  for(let c = 0; c + 1 < cuts.length; c += 2) for(let i = Math.max(0, Math.ceil((cuts[c] + 180) * 4 - 0.5)); i < LW && (i + 0.5) / 4 - 180 < cuts[c + 1]; i++) land[j * LW + i] = 1;
}
const landAt = (lon, lat) => {
  const u = ((lon + 540) % 360) * 4 - 0.5, v = Math.max(0, Math.min(LH - 1.01, (90 - lat) * 4 - 0.5)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (a, b) => land[Math.min(LH - 1, b) * LW + ((a % LW) + LW) % LW];
  return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// bruit lu sur la sphère, par trois plans, pour n'avoir ni couture ni pincement
const round = (p, k, oct, seed) => (fbm(p[0] * k + 9, p[1] * k, oct, seed) + fbm(p[1] * k + 4, p[2] * k, oct, seed + 7) + fbm(p[2] * k, p[0] * k + 6, oct, seed + 13)) / 3;
function earth(lon, lat, p){
  const wob = (round(p, 9, 4, 960) - 0.5) * 2, a = Math.abs(lat + wob * 9);
  const here = smooth(0.42, 0.58, landAt(lon + wob * 0.6, lat + wob * 0.5)), shelf = smooth(0.02, 0.5, landAt(lon + wob * 2, lat + wob * 2));
  let sea = mix([0.010, 0.045, 0.145], [0.030, 0.140, 0.240], shelf * 0.7);
  // climat : désert vers 23° (moins à l'est de l'Asie et en Amérique), forêt à l'équateur, puis tempéré
  const wet = lon > 75 && lat > 0 || lon < -30 ? 0.35 : 1, dry = smooth(10, 17, a) * (1 - smooth(31, 39, a)) * wet;
  let ground = mix([0.050, 0.125, 0.030], [0.125, 0.150, 0.060], smooth(6, 13, a));
  ground = mix(ground, [0.500, 0.355, 0.190], dry); ground = mix(ground, [0.120, 0.155, 0.065], smooth(36, 44, a)); ground = mix(ground, [0.190, 0.185, 0.135], smooth(58, 68, a));
  ground = ground.map(v => v * (0.75 + 0.5 * round(p, 22, 4, 970)));
  let c = mix(sea, ground, here);
  const ice = Math.max(here * (lat < -60 || (lat > 60 && lon > -58 && lon < -18) ? 1 : 0), smooth(76, 81, lat + wob * 4), smooth(66, 72, -lat - wob * 4));
  c = mix(c, [0.80, 0.84, 0.88], ice);
  // nuages en volutes : l'équateur et les latitudes moyennes, peu sur les déserts
  const w1 = (round(p, 2.5, 3, 980) - 0.5) * 2.2, cl = round([p[0] + w1 * 0.35, p[1] * 1.7 + w1 * 0.2, p[2] - w1 * 0.3], 4.2, 7, 985);
  const zone = 0.055 * Math.cos(lat * RAD * 7.5) - 0.05 * dry * here;
  return mix(c, [0.86, 0.88, 0.90], smooth(0.500, 0.625, cl + zone) * 0.96);
}
// repère du disque : x à droite, y en haut, z vers nous ; la Terre est vue vers az 14°, haut 9°
const AZ = 14 * RAD, EL = 9 * RAD, view = [Math.sin(AZ) * Math.cos(EL), Math.cos(AZ) * Math.cos(EL), Math.sin(EL)], right = [Math.cos(AZ), -Math.sin(AZ), 0];
const up = [right[1] * view[2] - right[2] * view[1], right[2] * view[0] - right[0] * view[2], right[0] * view[1] - right[1] * view[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const light = [dot(SUN, right), dot(SUN, up), -dot(SUN, view)], TILT = -20 * RAD, LON0 = 18, LAT0 = 12 * RAD, D = 512, S = 3, HIGH = 768;
const acc = new Float32Array(PANO_W * HIGH * 4);
for(let j = 0; j < D; j++) for(let i = 0; i < D; i++){
  let sum = [0, 0, 0], cover = 0;
  for(let q = 0; q < S * S; q++){
    const x = ((i + (q % S + 0.5) / S) / D - 0.5) * 2.16, y = (0.5 - (j + (Math.floor(q / S) + 0.5) / S) / D) * 2.16, r = Math.hypot(x, y);
    const glow = [0.22, 0.48, 1.0];
    if(r >= 1){
      // liseré d'atmosphère
      const k = Math.exp(-(r - 1) * 55) * smooth(-0.25, 0.5, (x * light[0] + y * light[1]) / r) * 0.8;
      sum = sum.map((v, c) => v + glow[c] ** 0.5 * k); cover += k; continue;
    }
    const z = Math.sqrt(1 - r * r), n = [x, y, z], ndl = dot(n, light);
    const a = x * Math.cos(TILT) - y * Math.sin(TILT), b = x * Math.sin(TILT) + y * Math.cos(TILT), Y = b * Math.cos(LAT0) + z * Math.sin(LAT0), Z = z * Math.cos(LAT0) - b * Math.sin(LAT0);
    const lat = Math.asin(Y) / RAD, lon = LON0 + Math.atan2(a, Z) / RAD, day = smooth(-0.06, 0.18, ndl) * Math.max(ndl, 0) ** 0.8;
    const half = [light[0], light[1], light[2] + 1], spec = Math.max(0, dot(n, half) / Math.hypot(...half)) ** 50 * 0.16, rim = (1 - z) ** 3.2;
    const c = earth(lon, lat, [a, Y, Z]).map((v, k) => (v * 0.95 + spec * (landAt(lon, lat) < 0.5 ? 1 : 0)) * day + glow[k] * (rim * 0.55 + 0.035) * smooth(-0.1, 0.5, ndl) + 0.0015);
    sum = sum.map((v, k) => v + Math.min(1, c[k])); cover++;
  }
  const o = (j * PANO_W + i) * 4, f = 4 / (S * S);
  for(let c = 0; c < 3; c++) acc[o + c] = sum[c] * f;
  acc[o + 3] = cover * f;
}
const hills = renderPanorama(null, { heightAt, treeTop: () => 0, shade, eye: 4, near: 620, far: 14500 });
acc.set(hills.subarray((PANO_H - 256) * PANO_W * 4), D * PANO_W * 4);
writePng(OUT, acc, HIGH);
