// Générateur de l'horizon de la scène Désert : mesas et buttes de grès rouge.
//
//   node tools/paysages/mesas.mjs mesas.png
//   cwebp -q 82 -alpha_q 80 mesas.png -o src/assets/mesas.webp
//
// Mêmes repères que collines.mjs. Le soleil est celui de src/render/gl/scenes/desert.ts.
import { fbm, noise, renderPanorama, sampler, smooth } from './commun.mjs';

const OUT = process.argv[2] || 'mesas.png';
const SIZE = 22000, N = 1400, CELL = SIZE / N;
const SUN_AZ = -62 * Math.PI / 180, SUN_EL = 27 * Math.PI / 180;
const SUN = [Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.cos(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL)];

// Le « plan » des mesas est lisse et mis en carte ; la falaise, elle, est taillée à la demande
// (tourné pour avoir des buttes isolées droit devant au cap 0, et non une paroi continue)
const TURN = 80 * Math.PI / 180, C = Math.cos(TURN), S = Math.sin(TURN);
const plan = new Float32Array(N * N), rise = new Float32Array(N * N);
for(let j = 0; j < N; j++) for(let i = 0; i < N; i++){
  const x0 = (i + 0.5) * CELL - SIZE / 2, y0 = (j + 0.5) * CELL - SIZE / 2, r = Math.hypot(x0, y0);
  const x = x0 * C - y0 * S, y = y0 * C + x0 * S;
  plan[j * N + i] = fbm(x / 1500 + 3, y / 1500, 4, 19) * smooth(1300, 2300, r) + 0.05 * smooth(6000, 9000, r);
  rise[j * N + i] = 0.72 + 0.75 * fbm(x / 2600, y / 2600, 2, 23) + 0.45 * smooth(5200, 9000, r);
}
const planAt = sampler(plan, N, SIZE), riseAt = sampler(rise, N, SIZE);
const THR = 0.575;
function heightAt(x, y){
  const p0 = planAt(x, y);
  if(p0 < 0.40) return 10 * fbm(x / 300, y / 300, 2, 29);
  // cannelures de la paroi : le bord avance et recule d'un pilier à l'autre
  const p = p0 + 0.030 * (noise(x / 62, y / 62, 31) - 0.5) + 0.012 * (noise(x / 19, y / 19, 37) - 0.5);
  const talus = 74 * smooth(0.44, THR, p) ** 1.6, ledge = 34 * smooth(THR, THR + 0.007, p);
  const wall = 138 * smooth(THR + 0.018, THR + 0.030, p), cap = 16 * smooth(THR + 0.034, THR + 0.040, p) + 14 * smooth(THR + 0.05, THR + 0.2, p) * noise(x / 90, y / 90, 41);
  return riseAt(x, y) * (talus + ledge + wall + cap) + 10 * fbm(x / 300, y / 300, 2, 29) * (1 - smooth(0.44, 0.52, p));
}

const SUN_RGB = [3.7, 2.95, 2.1], SKY_RGB = [0.42, 0.56, 0.84], AIR = [0.62, 0.61, 0.68];
function shade(x, y, h, r, out){
  const e = Math.max(2.2, r * 0.0009);
  const gx = (heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e), gy = (heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e);
  const l = 1 / Math.sqrt(1 + gx * gx + gy * gy), steep = smooth(0.7, 1.7, Math.hypot(gx, gy));
  let ndl = Math.max(0, (-gx * SUN[0] - gy * SUN[1] + SUN[2]) * l);
  if(ndl > 0) for(let d = 14, k = 1; k > 0 && d < 900; d *= 1.45){
    k = smooth(-6, 3, h + d * Math.tan(SUN_EL) - heightAt(x + SUN[0] / Math.cos(SUN_EL) * d, y + SUN[1] / Math.cos(SUN_EL) * d)); ndl *= k;
  }
  // strates : bancs horizontaux de teintes et de duretés inégales
  const z = h / riseAt(x, y) + 5 * noise(x / 160, y / 160, 43), bed = noise(z / 9, 0, 47) * 0.6 + noise(z / 3.1, 0, 53) * 0.4;
  const rock = [0.40 + 0.17 * bed, 0.115 + 0.105 * bed, 0.042 + 0.055 * bed];
  const streak = 0.72 + 0.45 * noise(x / 9, y / 9, 59) * (0.6 + 0.4 * noise(z / 40, (x + y) / 14, 61));
  const scree = [0.43, 0.170, 0.075], sand = [0.52, 0.310, 0.160], t = smooth(6, 40, h);
  const scrub = 1 - 0.40 * smooth(0.56, 0.70, noise(x / 9, y / 9, 67) * 0.6 + fbm(x / 60, y / 60, 2, 71) * 0.4) * (1 - steep);
  const f = 1 - Math.exp(-Math.pow(r / 13000, 1.25)), ao = 0.6 + 0.4 * (1 - steep);
  for(let q = 0; q < 3; q++){
    const low = sand[q] + (scree[q] - sand[q]) * t, c = low * scrub * (1 - steep) + rock[q] * streak * steep;
    out[q] = c * (SUN_RGB[q] * ndl + SKY_RGB[q] * ao * 0.9 + SUN_RGB[q] * 0.055) * (1 - f) + AIR[q] * f;
  }
}

renderPanorama(OUT, { heightAt, treeTop: () => 0, shade, eye: 4, near: 760, far: 10900 });
