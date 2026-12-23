// Générateur du massif de la scène Montagne : relief érodé puis rendu en panorama de 360°.
//
//   node tools/paysages/massif.mjs massif.png
//   cwebp -q 80 -alpha_q 80 massif.png -o src/assets/massif.webp
//
// Le relief vient d'une érosion fluviale (loi de puissance du courant, schéma implicite de
// Braun et Willett) : l'eau creuse les vallées, ce sont les crêtes qui restent. Ce calcul est
// trop long pour être fait au chargement de la page, d'où une image produite une fois.
// Repère : x vers la droite, y vers l'avant (cap 0), la voiture au centre. Tout est en mètres.
import { fbm, hash, noise, renderPanorama, sampler, smooth } from './commun.mjs';

const OUT = process.argv[2] || 'massif.png';
const SIZE = 22000;                 // côté de la carte
// Doit rester égal à `sun` dans src/render/gl/scenes/mountain.ts : le massif et le bord de
// route partagent le même soleil.
const SUN_AZ = -78 * Math.PI / 180, SUN_EL = 25 * Math.PI / 180;

// Vitesse de soulèvement : une plaine autour de la voiture, des massifs séparés au-delà.
function upliftAt(x, y){
  const r = Math.hypot(x, y), az = Math.atan2(x, y);
  const wx = x + (fbm(x / 3000, y / 3000, 3, 71) - 0.5) * 2600, wy = y + (fbm(x / 3000, y / 3000, 3, 83) - 0.5) * 2600;
  const blobs = smooth(0.30, 0.68, fbm(wx / 3900 + 3.1, wy / 3900 + 1.7, 3, 5));
  const ring = smooth(2500, 7000, r + (fbm(Math.cos(az) * 3, Math.sin(az) * 3, 2, 31) - 0.5) * 1800);
  // le sommet principal, légèrement à gauche de l'axe de départ
  const hero = Math.exp(-(((x + 750) / 1500) ** 2 + ((y - 6900) / 1500) ** 2));
  return ring * (0.10 + 0.90 * blobs) + hero * 0.55;
}

// --- érosion ----------------------------------------------------------------------------
function erode(h, n, iterations, dt){
  const cell = SIZE / n, N = n * n;
  const recv = new Int32Array(N), dist = new Float32Array(N), area = new Float32Array(N), up = new Float32Array(N);
  const count = new Int32Array(N + 1), donors = new Int32Array(N), stack = new Int32Array(N), rough = new Float32Array(N);
  for(let j = 0; j < n; j++) for(let i = 0; i < n; i++){
    const x = (i + 0.5) * cell - SIZE / 2, y = (j + 0.5) * cell - SIZE / 2;
    up[j * n + i] = upliftAt(x, y);
    rough[j * n + i] = 0.6 + 0.8 * fbm(x / 900, y / 900, 3, 47);     // roche plus ou moins tendre
  }
  const D = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2]];
  const K = 0.0016, m = 0.45, maxSlope = 0.86;
  for(let it = 0; it < iterations; it++){
    count.fill(0);
    for(let j = 0; j < n; j++) for(let i = 0; i < n; i++){
      const k = j * n + i;
      let best = k, bs = 0, bd = cell;
      if(i > 0 && j > 0 && i < n - 1 && j < n - 1 && up[k] > 0.004){
        for(const [dx, dy, l] of D){
          const q = k + dx + dy * n, s = (h[k] - h[q]) / l;
          if(s > bs){ bs = s; best = q; bd = l * cell; }
        }
      }
      recv[k] = best; dist[k] = bd; if(best !== k) count[best + 1]++;
    }
    for(let k = 0; k < N; k++) count[k + 1] += count[k];
    const pos = count.slice(0, N);
    for(let k = 0; k < N; k++) if(recv[k] !== k) donors[pos[recv[k]]++] = k;
    let sp = 0, top = 0;                       // ordre aval -> amont
    for(let k = 0; k < N; k++) if(recv[k] === k) stack[top++] = k;
    while(sp < top){ const k = stack[sp++]; for(let q = count[k]; q < count[k + 1]; q++) stack[top++] = donors[q]; }
    area.fill(cell * cell);
    for(let s = N - 1; s >= 0; s--){ const k = stack[s]; if(recv[k] !== k) area[recv[k]] += area[k]; }
    for(let s = 0; s < N; s++){
      const k = stack[s], q = recv[k];
      if(q === k){ if(up[k] <= 0.004) h[k] *= 0.98; else h[k] += up[k] * dt * 0.2; continue; }
      const f = K * rough[k] * Math.pow(area[k], m) * dt / dist[k];
      let v = (h[k] + up[k] * dt + f * h[q]) / (1 + f);
      const lim = h[q] + maxSlope * dist[k] * (0.75 + 0.5 * rough[k]);
      if(v > lim) v = lim;                     // au-delà, la paroi s'éboule
      h[k] = v;
    }
  }
}
function upsample(h, n){
  const n2 = n * 2, out = new Float32Array(n2 * n2);
  for(let j = 0; j < n2; j++) for(let i = 0; i < n2; i++){
    const x = Math.max(0, Math.min(n - 1.001, (i - 0.5) / 2)), y = Math.max(0, Math.min(n - 1.001, (j - 0.5) / 2));
    const a = Math.floor(x), b = Math.floor(y), fx = x - a, fy = y - b, k = b * n + a;
    out[j * n2 + i] = (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fy) + (h[k + n] * (1 - fx) + h[k + n + 1] * fx) * fy
      + (hash(i, j, 3) - 0.5) * SIZE / n2 * 0.12;
  }
  return out;
}

const t0 = Date.now(), log = s => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', s);
let n = 256;
let H = new Float32Array(n * n).map((_, k) => hash(k % n, (k / n) | 0, 1) * 20);
erode(H, n, 260, 14); log('érosion 256');
H = upsample(H, n); n *= 2; erode(H, n, 110, 10); log('érosion 512');
H = upsample(H, n); n *= 2; erode(H, n, 50, 6); log('érosion 1024');
H = upsample(H, n); n *= 2; erode(H, n, 14, 3); log('érosion 2048');
let peak = 0; for(const v of H) if(v > peak) peak = v;
const TOP = 1850;                                           // altitude du plus haut sommet au-dessus de la route
for(let k = 0; k < H.length; k++) H[k] *= TOP / peak;
// un léger lissage retire les marches des huit directions d'écoulement
{ const c = H.slice(); for(let j = 1; j < n - 1; j++) for(let i = 1; i < n - 1; i++){ const k = j * n + i;
  H[k] = c[k] * 0.4 + (c[k - 1] + c[k + 1] + c[k - n] + c[k + n]) * 0.11 + (c[k - n - 1] + c[k - n + 1] + c[k + n - 1] + c[k + n + 1]) * 0.04; } }
const cell = SIZE / n;
const heightAt = sampler(H, n, SIZE);

// --- lumière : ombres portées et occlusion, calculées sur la carte ----------------------
const SUN = [Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.cos(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL)];
const shadowMap = new Float32Array(n * n), aoMap = new Float32Array(n * n);
{ const tanEl = Math.tan(SUN_EL), sx = Math.sin(SUN_AZ), sy = Math.cos(SUN_AZ);
  const dirs = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4 + 0.3), Math.sin(k * Math.PI / 4 + 0.3)]);
  for(let j = 0; j < n; j++) for(let i = 0; i < n; i++){
    const x = (i + 0.5) * cell - SIZE / 2, y = (j + 0.5) * cell - SIZE / 2, h0 = H[j * n + i];
    let lit = 1;
    for(let d = cell * 1.5; d < 5200; d *= 1.07){
      const clear = (h0 + d * tanEl - heightAt(x + sx * d, y + sy * d)) / (d * 0.016 + 6);   // pénombre
      if(clear < lit){ lit = clear; if(lit <= -1){ lit = -1; break; } }
      if(h0 + d * tanEl > TOP) break;
    }
    shadowMap[j * n + i] = smooth(-1, 1, lit);
    let occ = 0;
    for(const [dx, dy] of dirs){
      let m = 0;
      for(let d = cell * 2; d < 900; d *= 1.8) m = Math.max(m, (heightAt(x + dx * d, y + dy * d) - h0) / d);
      occ += m / Math.sqrt(1 + m * m);
    }
    aoMap[j * n + i] = 1 - occ / 8;
  }
}
log('ombres');
const shadowAt = sampler(shadowMap, n, SIZE), aoAt = sampler(aoMap, n, SIZE);

// --- forêt ------------------------------------------------------------------------------
const forestAt = (x, y, h) => smooth(0.40, 0.50, fbm(x / 420, y / 420, 4, 211) + 0.06 - h / 5000) * smooth(520, 330, h + (fbm(x / 260, y / 260, 3, 17) - 0.5) * 300);
// Un conifère par maille de 9 m, planté de travers : c'est un cône posé sur le relief. Renvoie
// la hauteur du cône à cet endroit et, dans `tree`, de quel côté de la cime on se trouve.
const TREE = 9, tree = { h: 0, dx: 0, dy: 0, tone: 0 };
function treeAt(x, y, density){
  tree.h = 0;
  const i0 = Math.floor(x / TREE - 0.5), j0 = Math.floor(y / TREE - 0.5);
  for(let j = j0; j <= j0 + 1; j++) for(let i = i0; i <= i0 + 1; i++){
    if(hash(i, j, 7) > density) continue;
    const dx = x - (i + 0.2 + 0.6 * hash(i, j, 8)) * TREE, dy = y - (j + 0.2 + 0.6 * hash(i, j, 9)) * TREE;
    const H1 = 11 + 11 * hash(i, j, 10), v = H1 * (1 - Math.hypot(dx, dy) / (H1 * 0.27));
    if(v > tree.h){ tree.h = v; tree.dx = dx; tree.dy = dy; tree.tone = hash(i, j, 11); }
  }
  return tree.h;
}

// --- matière ----------------------------------------------------------------------------
const SUN_RGB = [3.3, 2.95, 2.45], SKY_RGB = [0.42, 0.62, 0.98], HAZE = [0.60, 0.74, 0.90];
function shadePoint(x, y, h, r, out){
  // relief plus fin que la carte : il n'agit que sur la normale, et s'efface avec la distance
  const e = Math.max(cell, r * 0.0011);
  const det = Math.min(1, 5200 / r);
  const micro = (px, py) => (fbm(px / 95, py / 95, 4, 101) * 60 + Math.abs(fbm(px / 210, py / 210, 3, 131) - 0.5) * 170) * det;
  const m0 = micro(x, y);
  let gx = (heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e), gy = (heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e);
  const steepBase = Math.hypot(gx, gy);
  const rocky = smooth(0.35, 1.0, steepBase);
  const me = Math.max(5, r * 0.0009);
  const mx = (micro(x + me, y) - m0) / me, my = (micro(x, y + me) - m0) / me;
  gx += mx * (0.10 + 0.55 * rocky); gy += my * (0.10 + 0.55 * rocky);
  const il = 1 / Math.sqrt(1 + gx * gx + gy * gy), nx = -gx * il, ny = -gy * il, nz = il;
  const steep = Math.hypot(gx, gy);
  const patch = fbm(x / 260, y / 260, 4, 17);
  // la neige tient sur ce qui n'est pas trop raide, et mieux en altitude
  const snow = 1 - smooth(1.13, 1.27, steepBase * 0.55 + steep * 0.45 + (patch - 0.5) * 0.55 + (fbm(x / 38, y / 38 + h / 22, 3, 19) - 0.5) * 0.42);
  const forest = forestAt(x, y, h), th = r < 5200 ? treeAt(x, y, forest) : 0;
  const strata = noise(h / 26 + patch * 5, patch * 3, 9) * 0.5 + noise(h / 9, x / 400, 12) * 0.25;
  const rk = 0.040 + 0.075 * strata;
  let cr = rk * 1.08, cg = rk * 1.0, cb = rk * 0.95;
  const s = snow; cr += (0.88 - cr) * s; cg += (0.90 - cg) * s; cb += (0.93 - cb) * s;
  let tnx = 0, tny = 0, inner = 1;
  if(th > 0){
    const l = Math.hypot(tree.dx, tree.dy) || 1; tnx = tree.dx / l; tny = tree.dy / l;
    const frost = 0.015 + 0.15 * tree.tone * noise(x / 1.7, (y + th * 2) / 1.7, 23);
    cr = 0.020 + frost; cg = 0.034 + frost; cb = 0.036 + frost * 1.05;
    inner = 0.35 + 0.65 * smooth(0, 14, th);                 // le pied des arbres est dans l'ombre
  } else if(forest > 0){
    const f = forest * (r < 5200 ? 0.35 : 0.72), tr = 0.10 * noise(x / 23, y / 23, 23);
    cr += (0.03 + tr - cr) * f; cg += (0.046 + tr - cg) * f; cb += (0.052 + tr - cb) * f;
    if(r < 5200) inner = 1 - 0.5 * forest;
  }
  const ndl = th > 0 ? Math.max(0, 0.25 + 0.75 * (tnx * SUN[0] + tny * SUN[1])) : Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]), sh = shadowAt(x, y), ao = aoAt(x, y);
  const sun = ndl * sh * inner, sky = (0.45 + 0.55 * nz) * ao * inner, bounce = 0.16 * (1 - nz * 0.5) * ao;
  const fog = 1 - Math.exp(-Math.pow(r / 15500, 1.25)), mist = Math.exp(-h / 150) * smooth(700, 3600, r) * 0.72;
  const k = 1 - (1 - fog) * (1 - mist);
  const L = [cr, cg, cb];
  for(let c = 0; c < 3; c++){
    const lit = L[c] * (SUN_RGB[c] * sun + SKY_RGB[c] * sky + SUN_RGB[c] * bounce * 0.5);
    out[c] = lit * (1 - k) + HAZE[c] * k;
  }
}

renderPanorama(OUT, {
  heightAt, shade: shadePoint, eye: 6, near: 900, far: 10900,
  treeTop: (x, y, h, r) => r < 5200 && h < 700 ? treeAt(x, y, forestAt(x, y, h)) : 0,
});
log(OUT);
