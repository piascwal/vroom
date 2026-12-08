// Matières des habitacles 3D, fabriquées au chargement sur des toiles : aucune image à
// télécharger. Chaque matière a une carte de couleur et, surtout, une carte de normales qui
// donne le relief (tissage du carbone, grain du cuir, fibres de l'alcantara, crans d'un pneu).
import * as THREE from 'three';

/** Générateur pseudo-aléatoire à graine : les textures sont identiques d'une visite à l'autre,
 *  et Math.random n'est pas touché (le décor en dépend). */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bruit de valeur périodique (pour que la texture se répète sans couture), plusieurs octaves. */
function noiseField(n: number, cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(n * n);
  const r = rng(seed);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const c = cells << o;
    const grid = new Float32Array(c * c);
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    for (let y = 0; y < n; y++) {
      const gy = (y / n) * c, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < n; x++) {
        const gx = (x / n) * c, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
        const a = grid[(y0 % c) * c + (x0 % c)], b = grid[(y0 % c) * c + ((x0 + 1) % c)];
        const d = grid[((y0 + 1) % c) * c + (x0 % c)], e = grid[((y0 + 1) % c) * c + ((x0 + 1) % c)];
        out[y * n + x] += amp * ((a + (b - a) * sx) + ((d + (e - d) * sx) - (a + (b - a) * sx)) * sy);
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Carte de normales tirée d'une carte de hauteurs (différences centrées, bords repliés). */
function normalFromHeight(h: Float32Array, n: number, strength: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const l = h[y * n + ((x - 1 + n) % n)], r = h[y * n + ((x + 1) % n)];
    const u = h[((y - 1 + n) % n) * n + x], d = h[((y + 1) % n) * n + x];
    let nx = (l - r) * strength, ny = (d - u) * strength, nz = 1;
    const len = Math.hypot(nx, ny, nz);
    nx /= len; ny /= len; nz /= len;
    const i = (y * n + x) * 4;
    img.data[i] = (nx * 0.5 + 0.5) * 255;
    img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
    img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c, false);
}

function tex(c: HTMLCanvasElement, color = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Couleur tirée d'une hauteur : deux teintes mêlées, plus un léger grain. */
function colorFromHeight(h: Float32Array, n: number, dark: [number, number, number], light: [number, number, number]) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const k = h[i];
    img.data[i * 4] = dark[0] + (light[0] - dark[0]) * k;
    img.data[i * 4 + 1] = dark[1] + (light[1] - dark[1]) * k;
    img.data[i * 4 + 2] = dark[2] + (light[2] - dark[2]) * k;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c);
}

export interface Surface { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap?: THREE.Texture }

const cache = new Map<string, Surface>();
function once(key: string, make: () => Surface): Surface {
  let s = cache.get(key);
  if (!s) { s = make(); cache.set(key, s); }
  return s;
}

/** Carbone sergé 2/2 : des mèches qui changent de sens une case sur deux. Le reflet change
 *  avec l'angle de vue grâce aux normales, comme sur une vraie pièce vernie. */
export const carbon = () => once('carbon', () => {
  const n = 256, cells = 8, s = n / cells;
  const h = new Float32Array(n * n);
  const shade = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const cx = Math.floor(x / s), cy = Math.floor(y / s);
    // sergé 2/2 : le sens des mèches change toutes les deux cases, en diagonale
    const horiz = Math.floor((cx + cy) / 2) % 2 === 0;
    const fx = (x % s) / s, fy = (y % s) / s;
    const along = horiz ? fy : fx;            // position dans la largeur de la mèche
    const bulge = Math.sin(along * Math.PI);  // la mèche est bombée
    const fibre = 0.5 + 0.5 * Math.sin((horiz ? fx : fy) * Math.PI * 2 * 6) * 0.15;
    h[y * n + x] = bulge * 0.85 + fibre * 0.15;
    shade[y * n + x] = (horiz ? 0.35 : 0.65) * (0.6 + 0.4 * bulge);
  }
  return {
    map: colorFromHeight(shade, n, [10, 11, 13], [42, 45, 52]),
    normalMap: normalFromHeight(h, n, 2.5),
  };
});

/** Alcantara : un velours mat, fibres fines et irrégulières. */
export const suede = () => once('suede', () => {
  const n = 256;
  const h = noiseField(n, 32, 3, 11);
  const c = noiseField(n, 8, 3, 12);
  for (let i = 0; i < c.length; i++) c[i] = c[i] * 0.6 + h[i] * 0.4;
  return { map: colorFromHeight(c, n, [20, 21, 24], [40, 41, 45]), normalMap: normalFromHeight(h, n, 1.6) };
});

/** Cuir grainé / plastique moussé de planche de bord : cellules rondes serrées. */
export const leather = () => once('leather', () => {
  const n = 256, r = rng(21);
  const h = new Float32Array(n * n).fill(1);
  // grain : des creux posés au hasard, chacun un petit cratère doux
  for (let k = 0; k < 1400; k++) {
    const cx = r() * n, cy = r() * n, rad = 2 + r() * 4;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const d = Math.hypot(dx, dy) / rad;
      if (d >= 1) continue;
      const x = (Math.floor(cx + dx) + n) % n, y = (Math.floor(cy + dy) + n) % n;
      h[y * n + x] = Math.min(h[y * n + x], 0.55 + 0.45 * d * d);
    }
  }
  const base = noiseField(n, 4, 2, 22);
  const col = new Float32Array(n * n);
  for (let i = 0; i < col.length; i++) col[i] = base[i] * 0.5 + h[i] * 0.5;
  return { map: colorFromHeight(col, n, [16, 17, 19], [33, 34, 38]), normalMap: normalFromHeight(h, n, 2.2) };
});

/** Caoutchouc de poignée : picots réguliers. */
export const gripRubber = () => once('grip', () => {
  const n = 128, s = 8;
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = (x % s) / s - 0.5, fy = (y % s) / s - 0.5;
    h[y * n + x] = Math.max(0, 1 - Math.hypot(fx, fy) * 2.4);
  }
  const c = noiseField(n, 8, 2, 31);
  return { map: colorFromHeight(c, n, [14, 14, 16], [24, 24, 27]), normalMap: normalFromHeight(h, n, 2.4) };
});

/** Bande de roulement d'un pneu lisse : quelques rainures d'usure, gomme granuleuse. */
export const tyreTread = () => once('tread', () => {
  const n = 128;
  const g = noiseField(n, 32, 2, 41);
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const groove = Math.abs(((x / n) * 3) % 1 - 0.5) < 0.03 ? 0.3 : 1;
    h[y * n + x] = groove * (0.85 + 0.15 * g[y * n + x]);
  }
  return { map: colorFromHeight(g, n, [12, 12, 13], [26, 26, 28]), normalMap: normalFromHeight(h, n, 1.5) };
});

/** Flanc de pneu : anneau de couleur et lettrage simulé (traits), en coordonnées de disque. */
export function tyreSidewall(ring: string) {
  return once('side' + ring, () => {
    const n = 256, c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d')!;
    g.fillStyle = '#141416'; g.fillRect(0, 0, n, n);
    g.translate(n / 2, n / 2);
    g.strokeStyle = ring; g.lineWidth = n * 0.025;
    g.beginPath(); g.arc(0, 0, n * 0.41, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(230,230,235,.75)';
    for (let k = 0; k < 2; k++) {
      g.save(); g.rotate(k * Math.PI + 0.4);
      for (let i = 0; i < 10; i++) { g.rotate(0.06); g.fillRect(-n * 0.006, -n * 0.47, n * 0.012, n * 0.035); }
      g.restore();
    }
    const h = new Float32Array(n * n).fill(0.5);
    return { map: tex(c), normalMap: normalFromHeight(h, n, 0) };
  });
}

/** Peinture de livrée : fond sombre, bande centrale orange bordée de filets blancs (axe u). */
export function liveryStripe(base: string, stripe: string) {
  return once('livery' + base + stripe, () => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 16;
    const g = c.getContext('2d')!;
    g.fillStyle = base; g.fillRect(0, 0, 256, 16);
    g.fillStyle = '#e9ecef'; g.fillRect(256 * 0.455, 0, 256 * 0.09, 16);
    g.fillStyle = stripe; g.fillRect(256 * 0.465, 0, 256 * 0.07, 16);
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    const h = new Float32Array(16 * 16).fill(0.5);
    return { map: t, normalMap: normalFromHeight(h, 16, 0) };
  });
}

/** Poussière et traces sur une vitre : surtout en bas, où l'essuie-glace ne passe pas. */
export const glassDirt = () => once('dirt', () => {
  const n = 256;
  const h = noiseField(n, 6, 4, 51);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    // arc balayé par l'essuie-glace : plus propre au milieu
    const dx = (x / n - 0.5) * 2, dy = 1 - y / n;
    const swept = Math.hypot(dx * 0.8, dy * 1.1) < 0.95 ? 0.35 : 1;
    const a = Math.max(0, h[i] - 0.45) * 2 * swept;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 200;
    img.data[i * 4 + 3] = Math.min(255, a * 90);
  }
  g.putImageData(img, 0, 0);
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return { map: t, normalMap: t };
});

/** Les textures de surface se répètent : on règle la densité par matière. */
export function repeat(s: Surface, u: number, v: number): Surface {
  const clone = (t: THREE.Texture) => { const c = t.clone(); c.repeat.set(u, v); c.needsUpdate = true; return c; };
  return { map: clone(s.map), normalMap: clone(s.normalMap) };
}
