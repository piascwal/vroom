// Matières des compteurs, calculées une seule fois puis réutilisées image après image.
//
// Le boîtier (lunette, gorge, cadran, moyeu) est éclairé pixel par pixel : chaque point a une
// normale, qui réfléchit le ciel et le sol du paysage choisi. C'est ce reflet-là, et non un
// dégradé peint, qui fait lire du chrome. Une seule source de lumière pour tout : en haut à
// gauche, d'où l'ombre de la lunette sur le cadran et celle de l'aiguille en bas à droite.
//
// Toutes les longueurs sont en fraction du rayon extérieur de la lunette.

type RGB = [number, number, number];

/** Ce que le métal réfléchit : ciel du zénith à l'horizon, puis sol. */
export interface Surroundings { sky: string[]; ground: string | null; }

/** Ce qui est imprimé sur le cadran. */
export interface DialSpec {
  max: number;
  majorStep: number;
  redlineStart: number | null;
  isSpeed: boolean;
}

export const START_ANGLE = Math.PI * 0.75;
export const SPAN = Math.PI * 1.5;

/** Rayon extérieur en fraction du côté du canevas : le reste est la marge de l'ombre portée. */
export const OUTER = 0.468;
/** Direction de l'ombre portée (la lumière vient d'en haut à gauche). */
export const SHADOW: readonly [number, number] = [0.018, 0.034];

const LIP = 0.925;        // fin du jonc chromé
const SLOPE = 0.875;      // bas du chanfrein usiné : le cadran commence là, en creux
const DISC = 0.40;        // disque central tourné
const TICK_OUT = 0.838;
const FONT = '"Vroom Cadran", "Barlow Semi Condensed", "Arial Narrow", "Segoe UI", sans-serif';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function hexRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Grain figé : deux cadrans identiques doivent l'être au pixel près. */
function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function canvasOf(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  return [cv, cv.getContext('2d')!];
}

/** Fabrique la fonction « que voit-on dans la direction (x, y) ? » (y vers le bas). */
function reflector({ sky, ground }: Surroundings) {
  const bands = sky.map(hexRgb);
  const soil: RGB = ground ? hexRgb(ground) : [20, 24, 34];
  return (x: number, y: number, out: RGB): void => {
    const up = -y;
    const f = Math.pow(clamp01(1 - Math.max(0, up)), 1.5) * (bands.length - 1);
    const i = Math.min(bands.length - 2, Math.floor(f)), t = f - i;
    const above = smooth(-0.05, 0.03, up);
    // liseré sombre sous l'horizon : c'est lui qui donne au chrome son trait noir caractéristique
    const line = 1 - 0.72 * Math.exp(-(((up + 0.13) / 0.12) ** 2));
    const glow = 190 * Math.exp(-(((x + 0.5) / 0.30) ** 2) - (((up - 0.62) / 0.20) ** 2));
    for (let c = 0; c < 3; c++) {
      const s = bands[i][c] + (bands[Math.min(bands.length - 1, i + 1)][c] - bands[i][c]) * t;
      const g = soil[c] * (0.52 + 0.30 * up);
      out[c] = (g + (s - g) * above) * line * 0.92 + 16 + glow;
    }
  };
}

/** Boîtier vide, sans graduations. `size` en pixels physiques. */
export function bakeBody(size: number, around: Surroundings): HTMLCanvasElement {
  const [cv, g] = canvasOf(size);
  const R = size * OUTER, c = size / 2, px = 1 / R;
  const img = g.createImageData(size, size), d = img.data;
  const env = reflector(around), hit: RGB = [0, 0, 0];

  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + 0.5 - c) * px, y = (j + 0.5 - c) * px, r = Math.hypot(x, y);
    if (r > 1 + px) continue;
    const ux = x / (r || 1), uy = y / (r || 1);
    const grain = hash(i, j) - 0.5;
    let cr: number, cg: number, cb: number;

    if (r > LIP) {
      // jonc bombé et poli : la normale bascule de l'extérieur vers l'intérieur
      const s = Math.min(1, ((r - LIP) / (1 - LIP)) * 2 - 1), tilt = s * 0.93, nz = Math.sqrt(1 - tilt * tilt);
      env(2 * nz * tilt * ux, 2 * nz * tilt * uy, hit);
      const edge = 1 - 0.55 * smooth(0.80, 1, Math.abs(s));
      cr = hit[0] * edge; cg = hit[1] * edge; cb = hit[2] * edge;
    } else if (r > SLOPE) {
      // chanfrein usiné au tour : pente vers le centre, reflet étiré le long des sillons
      const k = (r - SLOPE) / (LIP - SLOPE);
      env(-ux * 0.86, -uy * 0.86, hit);
      const facing = Math.abs(ux * -0.50 + uy * -0.866);
      const streak = 0.34 + 0.50 * Math.pow(facing, 10) + 0.16 * facing;
      const groove = 0.93 + 0.14 * hash(Math.floor(r * Math.min(R, 260)), 7);
      const depth = (0.42 + 0.58 * smooth(0, 0.55, k)) * (1 - 0.7 * smooth(0.93, 1, k));
      const m = streak * groove * depth;
      cr = (hit[0] * 0.55 + 92) * m; cg = (hit[1] * 0.55 + 95) * m; cb = (hit[2] * 0.55 + 100) * m;
    } else {
      // cadran noir mat, grain fin, éclairé d'en haut à gauche
      let v = 19 + 7 * (-0.5 * x - 0.866 * y) + grain * 3.4;
      if (r < DISC) {
        // disque central : sillons concentriques, deux éventails de lumière opposés
        const facing = Math.abs(ux * -0.64 + uy * -0.77);
        v += 3 + 15 * Math.pow(facing, 7) * smooth(0, 0.10, r) + (hash(Math.floor(r * Math.min(R, 300)), 3) - 0.5) * 5;
      }
      // filet entre le disque et la couronne : une arête prend la lumière, l'autre l'ombre
      const lipLight = ux * 0.5 + uy * 0.866, w = Math.max(0.006, px);
      v += 26 * lipLight * Math.exp(-(((r - DISC) / w) ** 2));
      // la lunette porte ombre sur le cadran en creux
      const sx = x - SHADOW[0] * 1.9, sy = y - SHADOW[1] * 1.9;
      v *= 1 - 0.82 * smooth(SLOPE - 0.10, SLOPE + 0.01, Math.hypot(sx, sy));
      v *= 1 - 0.5 * smooth(SLOPE - 0.03, SLOPE, r);
      cr = v * 0.97; cg = v; cb = v * 1.07;
    }

    const o = (j * size + i) * 4;
    d[o] = cr + grain; d[o + 1] = cg + grain; d[o + 2] = cb + grain;
    d[o + 3] = 255 * clamp01((1 - r) / px + 0.5);
  }

  // ombre portée du boîtier sur la route, puis le boîtier par-dessus
  const [metal, mg] = canvasOf(size);
  mg.putImageData(img, 0, 0);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.6)';
  g.shadowBlur = R * 0.045;
  g.shadowOffsetX = R * 0.006; g.shadowOffsetY = R * 0.018;
  g.drawImage(metal, 0, 0);
  g.restore();
  return cv;
}

export interface Tick { value: number; kind: 'major' | 'medium' | 'minor'; }

/** Graduations de l'échelle ; `dense` = assez de pixels pour les plus fines. */
export function ticksOf(spec: DialSpec, dense: boolean): Tick[] {
  const { max, majorStep, isSpeed } = spec;
  const parts = isSpeed ? (dense ? 4 : 2) : dense ? (max > 8000 ? 4 : 10) : 2;
  const ticks: Tick[] = [];
  for (let i = 0; i <= Math.round(max / majorStep) * parts; i++) {
    const value = (i * majorStep) / parts;
    ticks.push({ value, kind: i % parts === 0 ? 'major' : i % (parts / 2) === 0 ? 'medium' : 'minor' });
  }
  return ticks;
}

/** Impression du cadran. `lit` = la couche rétroéclairée, posée par-dessus quand le contact est mis. */
export function bakePrint(size: number, spec: DialSpec, lit: boolean): HTMLCanvasElement {
  const [cv, g] = canvasOf(size);
  const R = size * OUTER, dense = R > 150;
  const { max, majorStep, redlineStart, isSpeed } = spec;
  const ink = lit ? '#fff6e6' : '#a9adb1', red = lit ? '#ff4a32' : '#a5281d';
  const angleOf = (v: number) => START_ANGLE + (v / max) * SPAN;
  g.translate(size / 2, size / 2);
  g.scale(R, R);
  if (lit) { g.shadowColor = 'rgba(255,226,178,0.55)'; g.shadowBlur = R * 0.022; }

  // zone rouge : bande pleine jusqu'au fond d'échelle, qui remplace les graduations fines
  if (redlineStart != null && redlineStart < max) {
    const a0 = angleOf(redlineStart), a1 = angleOf(max);
    g.lineWidth = 0.042;
    g.strokeStyle = red;
    g.beginPath(); g.arc(0, 0, TICK_OUT - 0.021, a0, a1 + 0.0085); g.stroke();
  }

  for (const { value, kind } of ticksOf(spec, dense)) {
    const a = angleOf(value), hot = redlineStart != null && value >= redlineStart;
    if (hot && kind !== 'major') continue;
    const len = kind === 'major' ? 0.115 : kind === 'medium' ? 0.078 : 0.048;
    g.lineWidth = (kind === 'major' ? 0.017 : kind === 'medium' ? 0.010 : 0.006) * (dense ? 1 : 1.5);
    g.strokeStyle = hot ? red : ink;
    g.globalAlpha = kind === 'minor' ? 0.72 : 1;
    g.beginPath();
    g.moveTo(Math.cos(a) * TICK_OUT, Math.sin(a) * TICK_OUT);
    g.lineTo(Math.cos(a) * (TICK_OUT - len), Math.sin(a) * (TICK_OUT - len));
    g.stroke();
  }
  g.globalAlpha = 1;

  // Le texte se dessine en pixels : à l'échelle du rayon, sa taille serait sous l'unité et
  // certains navigateurs l'arrondiraient.
  g.scale(1 / R, 1 / R);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const write = (text: string, x: number, y: number, h: number) => {
    g.font = `600 ${h * R}px ${FONT}`;
    // centré sur la hauteur réelle des chiffres, pas sur la ligne de la police
    const m = g.measureText(text);
    g.fillText(text, x * R, y * R + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  };
  for (let v = 0; v <= max; v += majorStep) {
    const a = angleOf(v), at = isSpeed ? 0.605 : 0.60;
    g.fillStyle = redlineStart != null && v >= redlineStart ? red : ink;
    write(String(isSpeed ? v : v / 1000), Math.cos(a) * at, Math.sin(a) * at, isSpeed ? (dense ? 0.128 : 0.142) : 0.20);
  }
  g.fillStyle = ink;
  g.globalAlpha = lit ? 0.85 : 0.8;
  if (isSpeed) write('km/h', 0, 0.50, 0.115);
  else { write('tr/min', 0, 0.46, 0.115); write('× 1000', 0, 0.59, 0.095); }
  return cv;
}

/** Moyeu et verre : tout ce qui passe devant l'aiguille. */
export function bakeFront(size: number, around: Surroundings): HTMLCanvasElement {
  const [cv, g] = canvasOf(size);
  const R = size * OUTER, c = size / 2, hub = 0.115;

  // capuchon noir satiné, bombé, avec son ombre
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.75)';
  g.shadowBlur = R * 0.05;
  g.shadowOffsetX = R * SHADOW[0]; g.shadowOffsetY = R * SHADOW[1];
  g.fillStyle = '#0c0d0f';
  g.beginPath(); g.arc(c, c, R * hub, 0, Math.PI * 2); g.fill();
  g.restore();
  const dome = g.createRadialGradient(c - R * 0.045, c - R * 0.06, 0, c, c, R * hub);
  dome.addColorStop(0, '#5b6067'); dome.addColorStop(0.28, '#2f3338'); dome.addColorStop(0.75, '#131518'); dome.addColorStop(1, '#08090a');
  g.fillStyle = dome;
  g.beginPath(); g.arc(c, c, R * hub, 0, Math.PI * 2); g.fill();
  const rim = g.createLinearGradient(c - R * hub * 0.5, c - R * hub, c + R * hub * 0.5, c + R * hub);
  rim.addColorStop(0, 'rgba(255,255,255,0.42)'); rim.addColorStop(0.45, 'rgba(255,255,255,0.04)'); rim.addColorStop(1, 'rgba(255,255,255,0.10)');
  g.strokeStyle = rim;
  g.lineWidth = Math.max(1, R * 0.006);
  g.beginPath(); g.arc(c, c, R * (hub - 0.005), 0, Math.PI * 2); g.stroke();

  // verre : le ciel s'y reflète en haut, coupé net par une courbe, et les bords s'assombrissent
  g.save();
  g.beginPath(); g.arc(c, c, R * SLOPE, 0, Math.PI * 2); g.clip();
  const [r, gr, b] = hexRgb(around.sky[around.sky.length - 1]).map(v => Math.round(v * 0.5 + 127));
  const sheen = g.createLinearGradient(c - R * 0.45, c - R * 0.85, c + R * 0.10, c + R * 0.05);
  sheen.addColorStop(0, `rgba(${r},${gr},${b},0.17)`);
  sheen.addColorStop(1, `rgba(${r},${gr},${b},0.015)`);
  g.fillStyle = sheen;
  g.beginPath();
  g.arc(c, c, R * (SLOPE - 0.025), Math.PI * 0.93, Math.PI * 1.80);
  g.quadraticCurveTo(c + R * 0.05, c - R * 0.36, c - R * (SLOPE - 0.025) * Math.cos(Math.PI * 0.07), c + R * (SLOPE - 0.025) * Math.sin(Math.PI * 0.07));
  g.fill();
  const edge = g.createRadialGradient(c, c, R * 0.70, c, c, R * SLOPE);
  edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,0.30)');
  g.fillStyle = edge;
  g.fillRect(0, 0, size, size);
  g.restore();
  return cv;
}

// --- aiguille ---------------------------------------------------------------------------
const TIP = 0.775, TAIL = -0.20;

/** Contour d'un flanc de l'aiguille : `side` vaut -1, 1, ou 0 pour l'aiguille entière. */
function needlePath(g: CanvasRenderingContext2D, R: number, side: -1 | 0 | 1): void {
  const thick = R < 150 ? 1.45 : 1.1;     // sur un petit cadran, une aiguille à l'échelle serait un cheveu
  const profile = [[TIP, 0.0055], [0, 0.020], [-0.10, 0.026], [TAIL, 0.026]].map(([x, w]) => [x * R, w * R * thick]);
  g.beginPath();
  g.moveTo(TIP * R, 0);
  if (side) {
    for (const [x, w] of profile) g.lineTo(x, side * w);
    g.lineTo(TAIL * R, 0);
  } else {
    for (const [x, w] of profile) g.lineTo(x, -w);
    for (const [x, w] of [...profile].reverse()) g.lineTo(x, w);
  }
  g.closePath();
}

/** Ombre floue de l'aiguille, pointée à droite : il suffit ensuite de la tourner. */
export function bakeNeedleShadow(size: number): HTMLCanvasElement {
  const [cv, g] = canvasOf(size);
  const R = size * OUTER;
  g.translate(size / 2, size / 2);
  g.shadowColor = 'rgba(0,0,0,0.85)';
  g.shadowBlur = R * 0.028;
  g.shadowOffsetX = size * 2;             // seule l'ombre tombe dans le canevas
  g.translate(-size * 2, 0);
  needlePath(g, R, 0);
  g.fill();
  return cv;
}

/** Aiguille laquée à deux pans : chacun s'éclaire selon l'angle qu'il présente à la lumière. */
export function drawNeedle(g: CanvasRenderingContext2D, R: number, angle: number, lit: number): void {
  for (const side of [-1, 1] as const) {
    // normale du pan dans le plan du cadran, face à la lumière venue d'en haut à gauche
    const nx = -Math.sin(angle) * side, ny = Math.cos(angle) * side;
    const k = 0.70 + 0.30 * (-0.5 * nx - 0.866 * ny) + 0.18 * lit;
    const paint = g.createLinearGradient(-0.10 * R, 0, -0.02 * R, 0);
    paint.addColorStop(0, `rgb(${34 * k + 6},${35 * k + 6},${38 * k + 6})`);     // contrepoids noir
    paint.addColorStop(1, `rgb(${Math.min(255, 262 * k)},${(82 + 22 * lit) * k},${(26 + 14 * lit) * k})`);
    g.fillStyle = paint;
    needlePath(g, R, side);
    g.fill();
  }
}
