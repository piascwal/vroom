// Générateur des textures de la scène Espace, huit tuiles de 1024 × 1024 côte à côte : géante à
// anneaux, géante gazeuse, planète bleue, glacée, rouge, lune, profil des anneaux, galaxie.
// Une planète ne montre que 280° de longitude (la face cachée ne se voit jamais) ; la galaxie en
// montre 360.
//
//   node tools/paysages/planetes.mjs planetes.png
//   cwebp -q 90 planetes.png -o src/assets/planetes.webp
import { PANO_W, clamp01, hash, smooth, writePng } from './commun.mjs';

const OUT = process.argv[2] || 'planetes.png', T = 1024, SPAN = 280 / 360 * Math.PI * 2;
const acc = new Float32Array(PANO_W * T * 4).fill(4);

// bruit de valeur en 3D, lu sur la sphère elle-même : ni couture, ni pincement aux pôles
const cell = (x, y, z, s) => hash(x + z * 57, y - z * 131, s);
const lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
function n3(x, y, z, s){
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = ease(x - i), v = ease(y - j), w = ease(z - k);
  const face = q => lerp(lerp(cell(i, j, q, s), cell(i + 1, j, q, s), u), lerp(cell(i, j + 1, q, s), cell(i + 1, j + 1, q, s), u), v);
  return lerp(face(k), face(k + 1), w);
}
function fbm3(x, y, z, oct, s){
  let v = 0, a = 1, t = 0;
  for(let o = 0; o < oct; o++){ v += n3(x + o * 17.3, y + o * 5.1, z, s + o) * a; t += a; a *= 0.5; x *= 2.03; y *= 2.03; z *= 2.03; }
  return v / t;
}
const ridge = (x, y, z, oct, s) => { let v = 0, a = 1, t = 0; for(let o = 0; o < oct; o++){ v += (1 - Math.abs(2 * n3(x, y, z, s + o) - 1)) * a; t += a; a *= 0.5; x *= 2.1; y *= 2.1; z *= 2.1; } return v / t; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const pal = (stops, t) => { const k = clamp01(t) * 0.9999 * (stops.length - 1), i = Math.floor(k); return mix(stops[i], stops[i + 1], k - i); };

const RINGED = ['#d9c496', '#c7a470', '#efe0bd', '#b08a5a', '#e3cd9d', '#cdb083'].map(rgb), GAS = ['#6a4230', '#b1764b', '#e6c096', '#f1e4cc', '#c08457', '#8c5a3c', '#e9d2ae'].map(rgb);
const ICE = ['#3a6f96', '#5b9bc2', '#8fc4de', '#b9deee'].map(rgb), RED = ['#5a2a1a', '#8f4829', '#bb6b40', '#d79a6a'].map(rgb), GREY = ['#4a4846', '#77736e', '#a5a099', '#cbc6be'].map(rgb);

function craters(n, seed, top){
  return Array.from({ length: n }, (_, i) => {
    const u = hash(i, 1, seed) * 2 - 1, a = hash(i, 2, seed) * Math.PI * 2, s = Math.sqrt(1 - u * u), r = 0.007 + hash(i, 3, seed) ** 14 * top;
    return { p: [s * Math.cos(a), u, s * Math.sin(a)], r, cos: Math.cos(r * 3), ray: hash(i, 4, seed) < 0.05 && r > 0.012 };
  });
}
function pocked(col, x, y, z, list){
  let k = 1;
  for(const c of list){
    const d = x * c.p[0] + y * c.p[1] + z * c.p[2]; if(d < c.cos) continue;
    const q = Math.acos(Math.min(1, d)) / c.r;
    if(q < 0.8) k *= 0.80 + 0.06 * q; else if(q < 1.1) k *= 1.18; else if(q < 1.8) k *= 1 + 0.10 * (1.8 - q);
    if(c.ray && q < 3) k *= 1 + 0.35 * (1 - q / 3);
  }
  return col.map(v => v * k);
}
const MOON = craters(900, 5, 0.20), MARS = craters(260, 8, 0.12);

const giant = (stops, seed, bands, storm) => (x, y, z) => {
  // bandes entraînées par des tourbillons, plus agitées à leurs frontières
  const swirl = (fbm3(x * 2.4, y * 5, z * 2.4, 5, seed) - 0.5) * 0.16 + (fbm3(x * 9, y * 22, z * 9, 4, seed + 9) - 0.5) * 0.05;
  let yy = y + swirl, eye = 0;
  if(storm){
    const lon = Math.atan2(x, z), dx = (lon + 0.35) / 0.30, dy = (y + 0.36) / 0.105, d = Math.hypot(dx, dy);
    eye = smooth(1.05, 0.75, d); yy += 0.06 * Math.exp(-d * d * 0.5) * Math.sin(Math.atan2(dy, dx) * 2 + d * 5);
  }
  const t = n3(yy * bands, 3.7, 1.3, seed + 20) * 0.62 + n3(yy * bands * 3.1, 9.2, 5.1, seed + 21) * 0.26 + n3(yy * bands * 9, 1.2, 7.7, seed + 22) * 0.12;
  let c = pal(stops, smooth(0.15, 0.85, t)).map(v => v * (0.90 + 0.20 * fbm3(x * 14, yy * 60, z * 14, 3, seed + 30)));
  if(eye) c = mix(c, [0.72, 0.34, 0.22].map(v => v * (0.85 + 0.3 * n3(yy * 60, 2, 2, 77))), eye * 0.85);
  return mix(c, stops[0].map(v => v * 0.75), smooth(0.78, 1.0, Math.abs(y)) * 0.5);
};
const earth = (x, y, z) => {
  const e = fbm3(x * 1.6 + 3, y * 1.6, z * 1.6, 7, 41), lat = Math.abs(y), cut = 0.535;
  let c;
  if(e < cut) c = pal(['#041634', '#07285a', '#0c4479', '#2b86a6'].map(rgb), smooth(0.30, cut, e) ** 1.6);
  else {
    const m = fbm3(x * 3 + 9, y * 3, z * 3, 5, 52), dry = smooth(0.95, 0.6, lat) * smooth(0.40, 0.60, m) * smooth(0.02, 0.22, lat), high = smooth(0.60, 0.72, e);
    c = pal(['#1f4a22', '#3f6430', '#8d7c4c', '#c2a26b'].map(rgb), dry * 0.95 + 0.1);
    c = mix(c, rgb('#7d6c57'), high * 0.7).map(v => v * (0.75 + 0.5 * ridge(x * 9, y * 9, z * 9, 4, 60)));
    c = mix(c, rgb('#66705a'), smooth(0.62, 0.80, lat) * 0.8);
  }
  if(lat > 0.935 - (fbm3(x * 5, y * 5, z * 5, 4, 71) - 0.5) * 0.18) c = [0.90, 0.94, 0.97];
  // nuages étirés par les vents, en volutes
  const wx = (fbm3(x * 2, y * 2, z * 2, 3, 80) - 0.5) * 1.4, cl = fbm3(x * 3 + wx, y * 5.5 + wx, z * 3 - wx, 7, 83);
  return mix(c, [0.97, 0.98, 1.0], smooth(0.50, 0.70, cl) * 0.95);
};
const SURFACE = [
  giant(RINGED, 100, 9, false), giant(GAS, 200, 11, true), earth,
  (x, y, z) => mix(giant(ICE, 300, 5, false)(x, y, z), rgb('#86bdd8'), 0.45),
  (x, y, z) => {
    const h = fbm3(x * 2.2, y * 2.2, z * 2.2, 7, 401), dark = smooth(0.50, 0.62, fbm3(x * 1.2 + 3, y * 1.6, z * 1.2, 5, 420));
    let c = pal(RED, h * 1.3 - 0.12); c = mix(c, rgb('#4a2a20'), dark * 0.6);
    c = c.map(v => v * (0.78 + 0.44 * ridge(x * 5, y * 5, z * 5, 5, 440)));
    const rift = Math.exp(-(((y + 0.10 + 0.05 * Math.sin(x * 6)) / 0.022) ** 2)) * smooth(0.55, 0.2, Math.abs(x)); c = c.map(v => v * (1 - 0.6 * rift));
    c = pocked(c, x, y, z, MARS);
    return Math.abs(y) > 0.965 - (n3(x * 6, y * 6, z * 6, 9) - 0.5) * 0.06 ? [0.90, 0.87, 0.84] : c;
  },
  (x, y, z) => {
    const h = fbm3(x * 3, y * 3, z * 3, 7, 501), sea = smooth(0.52, 0.60, fbm3(x * 1.2 + 3, y * 1.2, z * 1.2, 5, 520));
    return pocked(pal(GREY, h * 0.9 + 0.12).map(v => v * (1 - 0.42 * sea) * (0.9 + 0.2 * ridge(x * 12, y * 12, z * 12, 3, 530))), x, y, z, MOON);
  },
];
const put = (tile, i, j, c, a = 1) => { const k = (j * PANO_W + tile * T + i) * 4; for(let q = 0; q < 3; q++) acc[k + q] = Math.max(0, Math.min(1, c[q])) ** 2.2 * 4 * a; acc[k + 3] = 4 * a; };

SURFACE.forEach((surface, tile) => {
  for(let j = 0; j < T; j++) for(let i = 0; i < T; i++){
    const lat = (0.5 - (j + 0.5) / T) * Math.PI, lon = ((i + 0.5) / T - 0.5) * SPAN, r = Math.cos(lat);
    put(tile, i, j, surface(Math.sin(lon) * r, Math.sin(lat), Math.cos(lon) * r));
  }
});
// profil des anneaux, du bord intérieur au bord extérieur : l'alpha est leur densité
for(let i = 0; i < T; i++){
  const t = (i + 0.5) / T, fine = n3(t * 90, 1, 1, 610) * 0.5 + n3(t * 260, 1, 1, 611) * 0.5;
  let d = t < 0.16 ? 0.20 * smooth(0, 0.1, t) : t < 0.60 ? 0.92 : t < 0.665 ? 0.04 : 0.70;
  d *= 0.55 + 0.65 * fine; if(Math.abs(t - 0.88) < 0.007) d = 0.03;
  d *= smooth(0, 0.02, t) * smooth(1, 0.985, t);
  const c = pal(['#8f7a5e', '#cbb48c', '#eadcbc', '#b59f7e', '#c9bda6'].map(rgb), t).map(v => v * (0.8 + 0.35 * n3(t * 60, 4, 4, 612)));
  for(let j = 0; j < T; j++) put(6, i, j, c, Math.max(0.004, clamp01(d)));
}
// voie lactée et nébuleuses ; les étoiles sont ajoutées par le shader, nettes à toute taille
const CLOUDS = [[-0.62, 0.16, 0.30, [0.62, 0.16, 0.30]], [0.95, 0.30, 0.34, [0.16, 0.30, 0.70]], [2.3, 0.05, 0.36, [0.50, 0.20, 0.52]], [-2.2, 0.34, 0.30, [0.12, 0.42, 0.50]]];
for(let j = 0; j < T; j++) for(let i = 0; i < T; i++){
  const lat = (0.5 - (j + 0.5) / T) * Math.PI, lon = ((i + 0.5) / T - 0.5) * Math.PI * 2, r = Math.cos(lat), x = Math.sin(lon) * r, y = Math.sin(lat), z = Math.cos(lon) * r;
  const off = x * 0.50 + y * 0.80 - z * 0.33, warp = (fbm3(x * 3, y * 3, z * 3, 5, 701) - 0.5) * 0.34, core = Math.exp(-((lon - 0.75) ** 2) / 0.30);
  const band = Math.exp(-(((off + warp * 0.5) / (0.20 + 0.10 * core)) ** 2)), fluff = fbm3(x * 7, y * 7, z * 7, 6, 710);
  const dust = smooth(0.40, 0.68, fbm3(x * 5 + 2, y * 9, z * 5, 8, 720)) * Math.exp(-(((off + warp * 0.8) / 0.13) ** 2));
  let c = [0.30, 0.32, 0.42].map((v, q) => (v + core * [0.42, 0.28, 0.08][q]) * band * (0.35 + 1.1 * fluff) * (1 - 0.75 * dust));
  for(const [a, b, size, tint] of CLOUDS){
    const d = Math.hypot(Math.atan2(Math.sin(lon - a), Math.cos(lon - a)) * Math.cos(b), lat - b) / size; if(d > 1.6) continue;
    const g = Math.exp(-d * d * 1.5), veil = smooth(0.36, 0.74, fbm3(x * 6 + a, y * 6, z * 6, 7, 740)), wisp = ridge(x * 7, y * 7 + a, z * 7, 6, 750) ** 3;
    c = c.map((v, q) => v + tint[q] * g * (veil * 0.75 + wisp * 0.55) * 1.05);
  }
  put(7, i, j, c.map(v => v + (hash(i, j, 3) - 0.5) / 255));
}
writePng(OUT, acc, T);
