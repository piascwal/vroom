// Générateur de l'horizon de la scène Ville : trois rangs d'immeubles éclairés, du plus
// lointain, noyé dans la lueur de la ville, au plus proche, presque noir.
//
//   node tools/paysages/gratte-ciel.mjs gratte-ciel.png
//   cwebp -q 88 -alpha_q 85 gratte-ciel.png -o src/assets/gratte-ciel.webp
import { PANO_H, PANO_W, hash, noise, smooth, tone, writePng } from './commun.mjs';

const OUT = process.argv[2] || 'gratte-ciel.png';
const SS = 2, W = PANO_W * SS, H = PANO_H * SS;                     // 45,5 sous-pixels par degré
const acc = new Float32Array(PANO_W * PANO_H * 4);
const depth = new Uint8Array(W * H), rgb = new Float32Array(W * H * 3);
const TURN = Math.round(W * 50 / 360);                               // les plus hautes tours droit devant au cap 0
const set = (x, y, c) => { const k = y * W + (((x + TURN) % W) + W) % W; depth[k] = 1; rgb.set(c, k * 3); };

const LAYERS = [
  { seed: 2, w: [34, 95], h: [60, 250], gap: 6, bay: 4, floor: 5, lit: 0.20, power: 0.34, body: [0.040, 0.021, 0.036], fog: [0.120, 0.052, 0.062], veil: 0.62 },
  { seed: 7, w: [46, 130], h: [50, 330], gap: 22, bay: 5, floor: 7, lit: 0.27, power: 0.66, body: [0.016, 0.012, 0.024], fog: [0.080, 0.036, 0.050], veil: 0.40 },
  { seed: 13, w: [70, 190], h: [26, 150], gap: 40, bay: 7, floor: 9, lit: 0.32, power: 0.95, body: [0.007, 0.007, 0.012], fog: [0.050, 0.024, 0.036], veil: 0.25 },
];
const WARM = [1.0, 0.60, 0.27], COOL = [0.55, 0.76, 1.0], SOFT = [0.95, 0.86, 0.66];

for(const L of LAYERS){
  for(let x0 = 0, n = 0; x0 < W; n++){
    const r = k => hash(n, k, L.seed), w = Math.round(L.w[0] + (L.w[1] - L.w[0]) * r(1));
    // quartiers : les tours se groupent, le reste est bas
    const core = smooth(0.42, 0.72, noise((x0 / W) * 14, L.seed, 61)), h = Math.round(L.h[0] + (L.h[1] - L.h[0]) * r(2) ** 1.5 * (0.25 + 0.85 * core));
    const steps = r(3) < 0.45 && h > 110 ? 1 + Math.floor(r(4) * 2) : 0, spire = r(5) < 0.22 && h > 150, office = r(6) < 0.35, side = Math.round(w * (0.12 + 0.2 * r(7)));
    const hue = r(8), crown = r(9) < 0.10 && h > 130;
    for(let y = 0; y < h + (spire ? 44 : 0) && y < H; y++){
      let inset = 0;
      for(let k = 0; k < steps; k++) if(y > h * (0.62 + 0.2 * k)) inset += Math.round(w * 0.11);
      const from = y >= h ? Math.floor(w / 2) - 1 : inset, to = y >= h ? from + 2 : w - inset;
      const veil = L.veil * (0.55 + 0.45 * Math.exp(-y / 90));
      for(let x = from; x < to; x++){
        const shade = x > w - side ? 0.55 : 1, c = [0, 1, 2].map(q => (L.body[q] * shade * (1 - veil) + L.fog[q] * veil));
        const i = Math.floor((x - inset) / L.bay), j = Math.floor(y / L.floor), fx = (x - inset) % L.bay, fy = y % L.floor;
        if(y < h - 4 && y > 3 && x > inset + 1 && x < w - inset - 2 && fx < L.bay - 2 && fy >= 2 && fy < L.floor - 1){
          const full = office && hash(n, j, L.seed + 3) < 0.35, on = hash(n * 131 + i, j, L.seed + 5) < (full ? 0.92 : L.lit);
          if(on){
            const t = hash(n * 131 + i, j, L.seed + 9), tint = office ? (hue < 0.6 ? COOL : SOFT) : t < 0.66 ? WARM : t < 0.86 ? SOFT : COOL;
            const p = L.power * (0.30 + 0.70 * hash(i, j + n * 7, L.seed + 11)) * shade;
            for(let q = 0; q < 3; q++) c[q] += tint[q] * p;
          }
        }
        if(crown && y > h - 7 && y < h - 3){ const tint = hue < 0.5 ? WARM : COOL; for(let q = 0; q < 3; q++) c[q] = tint[q] * L.power; }
        set(x0 + x, H - 1 - y, c);
      }
    }
    if((spire || r(10) < 0.3) && h > 120) for(let j = -3; j <= 3; j++) for(let i = -3; i <= 3; i++) if(i * i + j * j < 10) set(x0 + Math.floor(w / 2) + i, H - 1 - (h + (spire ? 44 : 2)) + j, [1.3 * L.power + 0.3, 0.05, 0.03]);
    x0 += w + Math.round(L.gap * r(11) * 2) - (r(12) < 0.3 ? Math.round(w * 0.25) : 0);
  }
}
for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){
  const k = y * W + x; if(!depth[k]) continue;
  const o = ((y >> 1) * PANO_W + (x >> 1)) * 4;
  for(let q = 0; q < 3; q++) acc[o + q] += tone(rgb[k * 3 + q]);
  acc[o + 3] += 1;
}
writePng(OUT, acc);
