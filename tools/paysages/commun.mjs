// Outils communs aux panoramas d'horizon : bruit, carte d'altitude, rendu en 360°, fichier PNG.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

export const PANO_W = 8192, PANO_H = 512;   // 360° de large, même échelle angulaire en hauteur
const SS = 2;                               // suréchantillonnage de chaque axe

// --- bruit ------------------------------------------------------------------------------
export function hash(ix, iy, seed){
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
export function noise(x, y, seed){
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct, seed){
  let v = 0, a = 0.5, t = 0;
  for(let o = 0; o < oct; o++){ v += a * noise(x, y, seed + o); t += a; a *= 0.5; x = x * 2.03 + 11.3; y = y * 2.03 + 7.7; }
  return v / t;
}
export const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Lecture bilinéaire d'une carte carrée de `n` cases et `size` mètres, centrée sur la voiture. */
export const sampler = (map, n, size) => (x, y) => {
  const cell = size / n;
  const u = Math.max(0, Math.min(n - 1.001, (x + size / 2) / cell - 0.5)), v = Math.max(0, Math.min(n - 1.001, (y + size / 2) / cell - 0.5));
  const a = u | 0, b = v | 0, fx = u - a, fy = v - b, k = b * n + a;
  return (map[k] * (1 - fx) + map[k + 1] * fx) * (1 - fy) + (map[k + n] * (1 - fx) + map[k + n + 1] * fx) * fy;
};

/**
 * Forêt mêlée de sapins et de feuillus, de densité `woods(x, y)` 0..1. `treeTop` donne la hauteur
 * des arbres en un point ; `crown` dit ensuite si ce point est sur une couronne ronde.
 */
export function forest(woods, share = 0.4){
  let round = false;
  const treeTop = (x, y, h, r) => {
    if(r > 7200) return 0;
    const cell = 8.5, i0 = Math.floor(x / cell - 0.5), j0 = Math.floor(y / cell - 0.5), w = woods(x, y);
    let top = 0;
    if(w <= 0) return 0;
    for(let j = j0; j <= j0 + 1; j++) for(let i = i0; i <= i0 + 1; i++){
      if(hash(i, j, 301) > w * 0.92) continue;
      const dx = x - (i + 0.2 + 0.6 * hash(i, j, 302)) * cell, dy = y - (j + 0.2 + 0.6 * hash(i, j, 303)) * cell, d = Math.hypot(dx, dy);
      const leafy = hash(i, j, 305) < share, height = 9 + 10 * hash(i, j, 304);
      const v = leafy ? height * 0.75 * Math.sqrt(Math.max(0, 1 - (d / 5.6) ** 2)) : height * Math.max(0, 1 - d / 3.6);
      if(v > top){ top = v; round = leafy; }
    }
    return top * (0.8 + 0.4 * noise(x / 1.6, y / 1.6, 191));
  };
  return { treeTop, crown: () => round };
}

// même courbe que `encode` dans src/render/gl/shaders.ts
export const tone = c => { const x = c * 0.72; return clamp01((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)); };
const srgb = c => c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;

/**
 * Rend l'horizon colonne par colonne, du plus proche au plus lointain, puis l'écrit en PNG (si `file`) et rend ses pixels.
 * `heightAt(x, y)` : altitude ; `treeTop(x, y, h, r)` : hauteur des arbres à ajouter ;
 * `shade(x, y, h, r, out)` : couleur linéaire. `lights` : lampes lointaines { x, y, h, rgb, size (px) }. `near` et `far` bornent le relief visible.
 */
export function renderPanorama(file, { heightAt, treeTop, shade, eye, near, far, lights = [] }){
  const W2 = PANO_W * SS, H2 = PANO_H * SS, radPerPx = Math.PI * 2 / W2;
  const acc = new Float32Array(PANO_W * PANO_H * 4), col = [0, 0, 0];
  for(let cx = 0; cx < W2; cx++){
    const az = (cx + 0.5) * radPerPx - Math.PI, sx = Math.sin(az), sy = Math.cos(az);
    let filled = 0;                                          // lignes déjà peintes depuis le bas
    let pr = near, ph = heightAt(sx * near, sy * near), pa = -1;
    for(let r = near; r < far && filled < H2; r += Math.max(1.6, r * 0.0011)){
      const x = sx * r, y = sy * r, h = heightAt(x, y);
      const a = Math.atan2(h + treeTop(x, y, h, r) - eye, r), row = a / radPerPx;
      if(row > filled){
        const pRow = pa / radPerPx, last = Math.min(H2, Math.ceil(row - 0.5));
        for(let q = filled; q < last; q++){
          const t = row - pRow > 1e-6 ? clamp01((q + 0.5 - pRow) / (row - pRow)) : 1;
          const rr = pr + (r - pr) * t, hh = ph + (h - ph) * t;
          shade(sx * rr, sy * rr, hh, rr, col);
          const k = ((PANO_H - 1 - Math.floor(q / SS)) * PANO_W + Math.floor(cx / SS)) * 4;
          for(let c = 0; c < 3; c++) acc[k + c] += tone(col[c]);
          acc[k + 3] += 1;
        }
        filled = Math.max(filled, last);
      }
      pr = r; ph = h; pa = a;
    }
  }
  for(const { x, y, h, rgb, size } of lights){
    const r = Math.hypot(x, y), el = Math.atan2(h - eye, r);
    let hidden = false;
    for(let d = near; d < r - 60 && !hidden; d += 12) hidden = Math.atan2(heightAt(x / r * d, y / r * d) + treeTop(x / r * d, y / r * d, 0, d) - eye, d) > el;
    if(hidden) continue;
    const u = (Math.atan2(x, y) + Math.PI) / radPerPx / SS, v = PANO_H - el / radPerPx / SS, R = Math.ceil(size * 4);
    for(let j = -R; j <= R; j++) for(let i = -R; i <= R; i++){
      const px = Math.floor(u) + i, py = Math.floor(v) + j;
      if(px < 0 || px >= PANO_W || py < 0 || py >= PANO_H) continue;
      const k = (py * PANO_W + px) * 4, g = Math.exp(-(((px + 0.5 - u) ** 2 + (py + 0.5 - v) ** 2) / (size * size))) * acc[k + 3];
      for(let c = 0; c < 3; c++) acc[k + c] = Math.min(acc[k + 3], acc[k + c] + rgb[c] * g);
    }
  }
  if(file) writePng(file, acc);
  return acc;
}

/** `acc` : par pixel, somme de couleurs tonées (0..1) puis nombre d'échantillons ; 4 par pixel au plus. */
export function writePng(file, acc, height = PANO_H){
  const raw = Buffer.alloc((PANO_W * 4 + 1) * height);
  for(let y = 0; y < height; y++) for(let x = 0; x < PANO_W; x++){
    const k = (y * PANO_W + x) * 4, o = y * (PANO_W * 4 + 1) + 1 + x * 4, a = acc[k + 3];
    for(let c = 0; c < 3; c++) raw[o + c] = a ? Math.round(srgb(acc[k + c] / a) * 255) : 200;
    raw[o + 3] = Math.round(a / (SS * SS) * 255);
  }
  const crcT = Array.from({ length: 256 }, (_, i) => { let c = i; for(let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const chunk = (type, data) => {
    const b = Buffer.concat([Buffer.from(type), data]); let c = 0xffffffff;
    for(const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8);
    const l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(data.length); e.writeUInt32BE((c ^ 0xffffffff) >>> 0);
    return Buffer.concat([l, b, e]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(PANO_W, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}
