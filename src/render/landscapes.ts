// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { panoState, sceneState } from '../cockpit/state';
import { seededRandom } from '../audio/engine-wave';
import { visctx } from './camera';
import { rgba } from './paint';

// ---------------------------------------------------------------------
// 4f. PAYSAGES — panorama d'horizon, décor pré-rendu, texture de sol
// ---------------------------------------------------------------------
// Trois outils communs, que chaque scène active dans sa propre description :
//  · le panorama : ciel, nuages et reliefs en plusieurs plans, peints UNE fois dans une
//    bande plus large que l'écran, puis simplement décalée avec le cap ;
//  · les éléments de décor pré-rendus : un arbre est dessiné une fois, avec tout le détail
//    qu'on veut, puis recopié à l'échelle — ce qui coûte moins qu'une silhouette tracée à
//    chaque image et autorise un dessin autrement plus riche ;
//  · la texture du sol : des parcelles de teinte posées en perspective et ancrées à la
//    distance parcourue, pour que le sol ait une matière et qu'il défile.
function hexLerp(a, b, t){
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const k = Math.max(0, Math.min(1, t));
  const f = sh => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k);
  return '#' + ((1 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)).toString(16).slice(1);
}
const hexRgb = hex => { const n = parseInt(hex.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };

// Bruit lisse qui se referme sur lui-même : le panorama se répète bord à bord quand la
// voiture a fait le tour de l'horizon, donc ses reliefs doivent boucler sans marche.
function makeLoopNoise(seed){
  const rnd = seededRandom(seed);
  const tab = Array.from({ length: 2048 }, () => rnd());
  return (u, cells, salt) => {
    const L = Math.max(1, Math.round(cells));
    const x = (((u % 1) + 1) % 1) * L;
    const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
    const k = (salt || 0) * 389;
    const a = tab[((i % L) * 7 + k) & 2047], b = tab[(((i + 1) % L) * 7 + k) & 2047];
    return a + (b - a) * s;
  };
}
function fbmLoop(noise, u, cells, oct, salt){
  let v = 0, amp = 1, tot = 0;
  for(let o = 0; o < oct; o++){
    v += noise(u, cells << o, (salt || 0) + o) * amp;
    tot += amp; amp *= 0.5;
  }
  return v / tot;
}

const panoScale = (span, h) => Math.min(1, (span / h) / 10.6);

// Un plan de relief. Chaque colonne de pixels reçoit son propre dégradé : sa teinte dépend
// de la pente de la crête à cet endroit (versant tourné vers la lumière ou à l'ombre), d'un
// grain fin, et de la neige au-dessus d'une limite elle-même irrégulière. Le pied du relief
// se fond dans la teinte de brume : c'est ce qui sépare les plans les uns des autres.
export function panoRidge(g, span, h, o){
  const noise = makeLoopNoise(o.seed);
  // Les reliefs sont décrits pour un écran large. Sur un écran étroit (téléphone tenu
  // debout) la bande est bien moins longue pour la même hauteur de ciel : on y loge moins
  // de sommets, sinon ils se resserrent en aiguilles.
  const ks = panoScale(span, h);
  const cells = Math.max(2, Math.round((o.cells || 6) * ks)), oct = o.oct || 5;
  const hs = new Float32Array(span);
  for(let x = 0; x < span; x++){
    const u = x / span;
    let n = fbmLoop(noise, u, cells, oct, 0);
    if(o.ridged){
      // crêtes vives : le pli du bruit donne des arêtes, une enveloppe lente évite que tous
      // les sommets culminent à la même hauteur
      n = Math.pow(1 - Math.abs(2 * n - 1), o.sharp || 1.5) * (0.4 + 0.6 * noise(u, Math.max(2, cells / 2), 21));
    }
    let v = (o.base + o.amp * n) * h;
    if(o.trees) v += o.trees * h * Math.pow(noise(u, span / 5, 11), 1.6);   // cimes d'une lisière
    hs[x] = v;
  }
  // Éclairage par la pente de la crête. Calculé colonne par colonne et appliqué à toute la
  // hauteur, il dessinait des stries verticales : chaque petit accident de la crête tirait
  // un trait clair ou sombre jusqu'au pied. Il est donc lissé sur une quinzaine de pixels,
  // et ne vaut qu'en haut du versant : plus bas, la teinte revient vers la moyenne, comme
  // sur un vrai relief où la lumière rasante ne marque que les arêtes.
  const light = o.light || 1, relief = o.relief != null ? o.relief : 0.8;
  const raw = new Float32Array(span), lits = new Float32Array(span);
  for(let x = 0; x < span; x++){
    const slope = (hs[(x + 5) % span] - hs[(x - 5 + span) % span]) / 10 * light;
    raw[x] = 0.5 + slope * relief + (noise(x / span, o.grain || span / 40, 7) - 0.5) * (o.grainAmt != null ? o.grainAmt : 0.12);
  }
  for(let pass = 0; pass < 2; pass++){
    const src = pass ? lits.slice() : raw;
    let acc = 0;
    for(let i = -7; i <= 7; i++) acc += src[(i + span) % span];
    for(let x = 0; x < span; x++){
      lits[x] = acc / 15;
      acc += src[(x + 8) % span] - src[(x - 7 + span) % span];
    }
  }
  for(let x = 0; x < span; x++){
    const u = x / span, top = h - hs[x];
    const lit = Math.max(0, Math.min(1, lits[x]));
    const rock = hexLerp(o.shadow, o.lit, lit);
    const rockMid = hexLerp(o.shadow, o.lit, 0.5 + (lit - 0.5) * 0.35);
    const foot = hexLerp(rockMid, o.foot, o.haze != null ? o.haze : 0.6);
    const grad = g.createLinearGradient(0, top, 0, h);
    let start = 0;
    if(o.snow){
      // limite de neige nette et déchirée : de petites dents de roche y mordent, sans flou
      const line = (o.snow.line
        + (fbmLoop(noise, u, Math.max(3, Math.round(18 * ks)), 3, 3) - 0.5) * o.snow.vary * 1.6
        + (fbmLoop(noise, u, Math.round(span / 22), 3, 9) - 0.5) * o.snow.vary * 0.7
        - (lit - 0.5) * o.snow.vary * 0.9) * h;
      const depth = hs[x] - line;
      if(depth > 1){
        const p = Math.min(0.97, depth / hs[x]);
        const sn = hexLerp(o.snow.shadow, o.snow.lit, lit);
        const snLow = hexLerp(o.snow.shadow, o.snow.lit, 0.5 + (lit - 0.5) * 0.6);
        grad.addColorStop(0, sn); grad.addColorStop(p, snLow);
        grad.addColorStop(Math.min(1, p + 0.008), rock);
        start = p + 0.008;
      }
    }
    if(!start) grad.addColorStop(0, rock);
    grad.addColorStop(Math.min(1, Math.max(start, 0) + (1 - start) * 0.45), rockMid);
    grad.addColorStop(1, foot);
    g.fillStyle = grad;
    g.fillRect(x, top, 1, hs[x] + 1);
  }
}

// Nuages : des amas de bouffées à bord flou, le dessous à l'ombre dessiné d'abord, le dessus
// éclairé par-dessus. Chaque nuage est peint aussi un tour d'horizon plus loin de chaque
// côté, pour qu'aucun ne soit coupé net au raccord du panorama.
export function panoClouds(g, span, h, o){
  const rnd = seededRandom(o.seed);
  const puff = (x, y, r, rgb, a) => {
    // bouffée aplatie : un nuage est bien plus large que haut
    g.save();
    g.translate(x, y); g.scale(1, 0.55);
    const gr = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(0.72, `rgba(${rgb},${a * 0.8})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(-r, -r, r * 2, r * 2);
    g.restore();
  };
  const count = Math.max(2, Math.round(o.count * panoScale(span, h)));
  for(let c = 0; c < count; c++){
    const cx = rnd() * span, cy = (o.y0 + rnd() * (o.y1 - o.y0)) * h;
    const w = (o.w0 + rnd() * (o.w1 - o.w0)) * h;
    const th = w * (o.thick || 0.2) * (0.7 + rnd() * 0.6);
    const n = 14 + Math.floor(rnd() * 12);
    const puffs = [];
    for(let i = 0; i < n; i++){
      const t = rnd() * 2 - 1, env = 1 - t * t;
      const r = th * (0.3 + 0.7 * env) * (0.5 + rnd() * 0.6);
      puffs.push([t * w / 2, -r * 0.5 * env - rnd() * th * 0.2, r]);
    }
    [-span, 0, span].forEach(off => {
      const x0 = cx + off;
      if(x0 + w < 0 || x0 - w > span) return;
      puffs.forEach(p => puff(x0 + p[0], cy + p[1] + p[2] * 0.30, p[2], o.dark, o.alpha * 0.8));
      puffs.forEach(p => puff(x0 + p[0] - p[2] * 0.12, cy + p[1] - p[2] * 0.12, p[2] * 0.86, o.light, o.alpha));
    });
  }
}

// Tribunes : gradins pleins de spectateurs, toit en porte-à-faux sur poteaux. Vues de loin,
// ce sont la foule en milliers de points de couleur et l'ombre du toit sur les rangs du
// haut qui les font lire comme des tribunes et non comme des immeubles.
export function panoStands(g, span, h, o){
  const rnd = seededRandom(o.seed);
  const hz = c => hexLerp(c, o.fog, o.haze);
  const crowd = o.crowd.map(hz);
  const count = Math.max(2, Math.round(o.count * panoScale(span, h)));
  const stand = (x, w, H) => {
    const base = h, top = base - H;
    g.fillStyle = hz(o.frame);
    g.fillRect(x, top, w, H);
    const rows = 9, rh = H * 0.80 / rows;
    for(let r = 0; r < rows; r++){
      const y = top + H * 0.08 + r * rh;
      g.fillStyle = hz(r % 2 ? o.seat : o.seat2);
      g.fillRect(x, y, w, rh * 0.9);
      for(let px = x + 0.5; px < x + w - 0.5; px += 1.25){
        if(rnd() < 0.18) continue;                      // places vides
        g.fillStyle = crowd[Math.floor(rnd() * crowd.length)];
        g.fillRect(px, y + rnd() * rh * 0.3, 1, Math.max(1, rh * 0.55));
      }
    }
    // ombre portée du toit sur les rangs du haut
    const sh = g.createLinearGradient(0, top, 0, top + H * 0.45);
    sh.addColorStop(0, 'rgba(0,0,0,0.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh; g.fillRect(x, top, w, H * 0.45);
    g.fillStyle = hz(o.wall);                           // muret de pied
    g.fillRect(x, base - H * 0.10, w, H * 0.10);
    const roofY = top - H * 0.16;
    g.fillStyle = hz(o.post);
    for(let c = 0; c <= 6; c++) g.fillRect(x + c * (w - 2) / 6, roofY, Math.max(1, w * 0.004), H * 0.2);
    g.fillStyle = hz(o.roof);
    g.fillRect(x - w * 0.02, roofY, w * 1.04, Math.max(2, H * 0.06));
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(x - w * 0.02, roofY, w * 1.04, 1);
    g.fillStyle = 'rgba(0,0,0,0.25)';                   // flanc droit à l'ombre
    g.fillRect(x + w - Math.max(2, w * 0.02), top, Math.max(2, w * 0.02), H);
    // mâts de drapeaux sur le toit
    for(let f = 0; f < 3; f++){
      const fx = x + w * (0.2 + f * 0.3);
      g.fillStyle = hz(o.post); g.fillRect(fx, roofY - H * 0.32, 1, H * 0.32);
      g.fillStyle = crowd[Math.floor(rnd() * crowd.length)];
      g.fillRect(fx + 1, roofY - H * 0.32, Math.max(3, H * 0.16), Math.max(2, H * 0.1));
    }
  };
  for(let s = 0; s < count; s++){
    const w = h * (0.7 + rnd() * 1.1), H = h * (0.09 + rnd() * 0.06);
    const x0 = (s + rnd() * 0.5) / count * span;
    [-span, 0, span].forEach(off => {
      const x = x0 + off;
      if(x > span || x + w < 0) return;
      stand(Math.round(x), Math.round(w), Math.round(H));
    });
  }
}

// Mesas et buttes : des plateaux à sommet plat bordés de falaises, posés sur un talus
// d'éboulis. Le seuil adouci du bruit donne les sommets plats ; les strates horizontales,
// posées par-dessus en ne touchant que la roche déjà peinte, font lire la pierre sédimentaire.
export function panoMesa(g, span, h, o){
  const noise = makeLoopNoise(o.seed);
  const ks = panoScale(span, h);
  const cells = Math.max(2, Math.round(o.cells * ks));
  const hs = new Float32Array(span);
  for(let x = 0; x < span; x++){
    const u = x / span;
    const n = fbmLoop(noise, u, cells, 3, 0);
    const t = Math.max(0, Math.min(1, (n - o.thr) / o.soft));
    const plateau = t * t * (3 - 2 * t);
    let v = o.base + o.talus * n + plateau * o.top;
    v += plateau * (noise(u, Math.round(span / 25), 4) - 0.5) * o.rough;   // rebord un peu ébréché
    hs[x] = Math.max(0, v) * h;
  }
  const lits = new Float32Array(span), raw = new Float32Array(span);
  for(let x = 0; x < span; x++) raw[x] = 0.5 + (hs[(x + 3) % span] - hs[(x - 3 + span) % span]) / 6 * 0.9;
  let acc = 0;
  for(let i = -4; i <= 4; i++) acc += raw[(i + span) % span];
  for(let x = 0; x < span; x++){ lits[x] = acc / 9; acc += raw[(x + 5) % span] - raw[(x - 4 + span) % span]; }
  const lc = document.createElement('canvas');
  lc.width = span; lc.height = h;
  const lg = lc.getContext('2d');
  for(let x = 0; x < span; x++){
    if(hs[x] < 0.5) continue;
    const lit = Math.max(0, Math.min(1, lits[x]));
    const top = h - hs[x];
    const gr = lg.createLinearGradient(0, top, 0, h);
    gr.addColorStop(0, hexLerp(o.shadow, o.lit, lit));
    gr.addColorStop(0.5, hexLerp(o.shadow, o.lit, 0.5 + (lit - 0.5) * 0.4));
    gr.addColorStop(1, hexLerp(o.shadow, o.foot, 0.7));
    lg.fillStyle = gr;
    lg.fillRect(x, top, 1, hs[x] + 1);
  }
  lg.globalCompositeOperation = 'source-atop';
  const rnd = seededRandom(o.seed * 3 + 1);
  for(let y = 0; y < h;){
    const th = h * (0.005 + rnd() * 0.018);
    lg.fillStyle = rnd() < 0.55 ? `rgba(${o.band},${(0.06 + rnd() * 0.12).toFixed(3)})` : `rgba(255,236,210,${(0.04 + rnd() * 0.08).toFixed(3)})`;
    lg.fillRect(0, y, span, th);
    y += th + h * (0.002 + rnd() * 0.012);
  }
  const tg = lg.createLinearGradient(0, h * (1 - o.base - o.talus * 0.7), 0, h);   // éboulis clairs au pied
  tg.addColorStop(0, rgba(o.foot, 0)); tg.addColorStop(1, rgba(o.foot, 0.8));
  lg.fillStyle = tg; lg.fillRect(0, 0, span, h);
  g.drawImage(lc, 0, 0);
}

// Ciel nocturne : étoiles (plus rares qu'en plein espace, l'atmosphère en éteint beaucoup),
// et la lune, avec sa lueur et ses mers sombres.
export function panoNight(g, span, h, o){
  const rnd = seededRandom(o.seed);
  const n = Math.round(span * h / (o.starDensity || 1400));
  for(let i = 0; i < n; i++){
    const y = Math.pow(rnd(), 1.4) * h * 0.9, m = Math.pow(rnd(), 6);
    // les étoiles basses sont avalées par la brume de l'horizon
    const a = (0.25 + Math.min(0.75, m * 1.8)) * (1 - Math.pow(y / h, 3));
    g.fillStyle = `rgba(${['255,250,240', '220,230,255', '255,232,205'][i % 3]},${a.toFixed(2)})`;
    const sz = 0.6 + m * 1.6;
    g.fillRect(rnd() * span, y, sz, sz);
  }
  if(o.moon){
    const mx = span * o.moon.u, my = h * o.moon.v, mr = h * o.moon.r;
    [[mr * 9, 0.10], [mr * 4, 0.16], [mr * 1.8, 0.25]].forEach(([rr, a]) => {
      const gr = g.createRadialGradient(mx, my, 0, mx, my, rr);
      gr.addColorStop(0, `rgba(205,218,240,${a})`); gr.addColorStop(1, 'rgba(205,218,240,0)');
      g.fillStyle = gr; g.fillRect(mx - rr, my - rr, rr * 2, rr * 2);
    });
    g.save();
    g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.clip();
    const dg = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
    dg.addColorStop(0, '#f6f7f2'); dg.addColorStop(1, '#cfd3d6');
    g.fillStyle = dg; g.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    const mr2 = seededRandom(77);
    for(let i = 0; i < 9; i++){
      g.fillStyle = `rgba(120,128,140,${(0.18 + mr2() * 0.18).toFixed(2)})`;
      g.beginPath(); g.ellipse(mx + (mr2() - 0.5) * mr * 1.2, my + (mr2() - 0.5) * mr * 1.2, mr * (0.12 + mr2() * 0.25), mr * (0.1 + mr2() * 0.2), mr2() * 3, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
}
// Lumières lointaines : hameaux et fermes, petits points chauds groupés au pied des collines
export function panoLights(g, span, h, o){
  const rnd = seededRandom(o.seed);
  for(let c = 0; c < o.clusters; c++){
    const cx = rnd() * span, cy = h * (o.y0 + rnd() * (o.y1 - o.y0)), n = 2 + Math.floor(rnd() * o.per);
    for(let i = 0; i < n; i++){
      const x = cx + (rnd() - 0.5) * h * o.spread, y = cy + (rnd() - 0.5) * h * o.spread * 0.18;
      const gr = g.createRadialGradient(x, y, 0, x, y, 3.5);
      gr.addColorStop(0, `rgba(${o.rgb},0.5)`); gr.addColorStop(1, `rgba(${o.rgb},0)`);
      g.fillStyle = gr; g.fillRect(x - 4, y - 4, 8, 8);
      g.fillStyle = `rgba(${o.rgb},0.95)`; g.fillRect(x, y, 1, 1);
    }
  }
}

// Ligne d'immeubles : rectangles et gradins, fenêtres allumées au hasard (chaudes, froides,
// quelques étages de bureaux entièrement éclairés), feux rouges de balisage sur les toits.
export function panoSkyline(g, span, h, o){
  const rnd = seededRandom(o.seed);
  let x = -rnd() * 40;
  while(x < span){
    const w = o.w0 + rnd() * (o.w1 - o.w0), H = h * (o.h0 + Math.pow(rnd(), 1.8) * (o.h1 - o.h0));
    const top = h - H, bx = Math.round(x), bw = Math.round(w);
    g.fillStyle = hexLerp(o.body, o.fog, rnd() * 0.25);
    g.fillRect(bx, top, bw, H + 1);
    if(rnd() < 0.35){                                   // gradin au sommet
      const sw = bw * (0.4 + rnd() * 0.3);
      g.fillRect(bx + (bw - sw) / 2, top - H * 0.08, sw, H * 0.08 + 1);
      if(rnd() < 0.5){ g.fillRect(bx + bw / 2, top - H * 0.08 - H * 0.12, 1, H * 0.12); }   // antenne
    }
    g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(bx, top, Math.max(1, bw * 0.12), H);   // arête
    const cw = o.cell, chh = o.cell * 1.4;
    const office = rnd() < 0.3;
    for(let wy = top + chh; wy < h - chh; wy += chh){
      const floorLit = office && rnd() < 0.5;
      for(let wx = bx + cw * 0.6; wx < bx + bw - cw; wx += cw){
        if(!floorLit && rnd() > o.lit) continue;
        const r = rnd();
        g.fillStyle = r < 0.6 ? `rgba(255,${200 + Math.floor(rnd() * 30)},${120 + Math.floor(rnd() * 50)},${(0.5 + rnd() * 0.5) * o.bright})`
          : r < 0.85 ? `rgba(200,225,255,${(0.4 + rnd() * 0.5) * o.bright})` : `rgba(255,255,240,${0.9 * o.bright})`;
        g.fillRect(Math.round(wx), Math.round(wy), Math.max(1, Math.round(cw * 0.5)), Math.max(1, Math.round(chh * 0.45)));
      }
    }
    if(H > h * 0.3 && rnd() < 0.6){
      const gr = g.createRadialGradient(bx + bw / 2, top - 1, 0, bx + bw / 2, top - 1, 4);
      gr.addColorStop(0, 'rgba(255,40,30,0.9)'); gr.addColorStop(1, 'rgba(255,40,30,0)');
      g.fillStyle = gr; g.fillRect(bx + bw / 2 - 4, top - 5, 8, 8);
    }
    x += w + rnd() * o.gap;
  }
}

// Rideaux de pluie : des voiles obliques qui tombent de la base des nuages jusqu'à
// l'horizon, plus denses en bas — on voit l'averse avancer au loin
export function panoRainShafts(g, span, h, o){
  const rnd = seededRandom(o.seed);
  for(let i = 0; i < o.count; i++){
    const x = rnd() * span, w = h * (0.15 + rnd() * 0.35), top = h * (o.top + rnd() * 0.1), slant = w * 0.25;
    const gr = g.createLinearGradient(0, top, 0, h);
    gr.addColorStop(0, `rgba(${o.rgb},0)`); gr.addColorStop(0.5, `rgba(${o.rgb},${o.a * 0.6})`); gr.addColorStop(1, `rgba(${o.rgb},${o.a})`);
    g.fillStyle = gr;
    [-span, 0, span].forEach(off => {
      g.beginPath(); g.moveTo(x + off, top); g.lineTo(x + off + w, top); g.lineTo(x + off + w - slant, h); g.lineTo(x + off - slant, h); g.closePath(); g.fill();
    });
    g.strokeStyle = `rgba(${o.rgb},${o.a * 0.5})`; g.lineWidth = 1;
    for(let k = 0; k < w / 3; k++){
      const sx = x + rnd() * w;
      g.beginPath(); g.moveTo(sx, top + (h - top) * 0.3); g.lineTo(sx - slant, h); g.stroke();
    }
  }
}

export function getPanorama(sc, W, skyH){
  const key = sceneState.currentSceneKey + ':' + W + ':' + Math.round(skyH);
  if(panoState.panoCache.key === key) return panoState.panoCache;
  const span = Math.round(W * 2.4), h = Math.max(8, Math.round(skyH));
  const cv = document.createElement('canvas');
  cv.width = span; cv.height = h;
  sc.pano(cv.getContext('2d'), span, h, W);
  panoState.panoCache = { key, cv, span };
  return panoState.panoCache;
}

// --- décor pré-rendu ---------------------------------------------------------------------
// Chaque peintre dessine en MÈTRES, origine au pied de l'objet, y vers le haut négatif. La
// lumière vient toujours de la gauche, ombre portée à droite : un seul éclairage pour toute
// la scène, ce qui manquait le plus aux anciennes silhouettes. `A` est la palette de la scène.
const jag = (rnd, amt) => 1 + (rnd() * 2 - 1) * amt;
const groundShadow = (g, A, w, len) => {
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, `rgba(${A.shadow},0.42)`);
  gr.addColorStop(0.6, `rgba(${A.shadow},0.26)`);
  gr.addColorStop(1, `rgba(${A.shadow},0)`);
  g.save();
  g.translate(len * 0.45, 0.02);
  g.scale(w + len * 0.6, 0.20 + w * 0.07);
  g.fillStyle = gr;
  g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
  g.restore();
};

export const PROP_ART = {
  // Sapin : une dizaine d'étages de branches tombantes, chacun à bord dentelé, le flanc
  // gauche pris par la lumière. `A.snow` pose un manteau sur le dessus de chaque étage.
  snowfir: { h: 12.5, w: 9, variants: 4, paint(g, rnd, A){
    const H = 7.5 + rnd() * 4.5, W = H * (0.19 + rnd() * 0.05);
    groundShadow(g, A, W * 0.9, H * 0.28);
    g.fillStyle = A.trunk;
    g.fillRect(-H * 0.017, -H * 0.16, H * 0.034, H * 0.16);
    const tiers = 11 + Math.floor(rnd() * 4), step = H * 0.80 / tiers;
    const poly = (pts, col) => {
      g.fillStyle = col; g.beginPath();
      pts.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
      g.closePath(); g.fill();
    };
    for(let i = tiers - 1; i >= 0; i--){               // du bas vers la cime : chaque étage recouvre le précédent
      const t = (i + 1) / tiers;
      const yA = -H + i * step, th = step * (1.9 + rnd() * 0.5), yB = yA + th;
      const w = W * (0.12 + 0.88 * Math.pow(t, 0.9)) * jag(rnd, 0.12);
      const lean = (rnd() - 0.5) * w * 0.10;
      const teeth = 2 + Math.floor(t * 4);
      const edge = [];
      for(let k = 0; k <= teeth * 2; k++){
        const f = k / (teeth * 2) * 2 - 1;             // -1 .. 1 d'un bout à l'autre
        const droop = Math.abs(f) * th * 0.30;         // les branches tombent vers les bouts
        edge.push([lean + f * w, yB + droop - ((k % 2) ? th * (0.22 + rnd() * 0.14) : 0)]);
      }
      const apex = [lean * 0.3, yA];
      poly([apex].concat(edge.slice(0, teeth + 1), [[lean, yB]]), hexLerp(A.leaf, A.leafLit, 0.5 + rnd() * 0.35));
      poly([apex].concat(edge.slice(teeth), [[lean, yB]]), hexLerp(A.leaf, '#000000', 0.10 + rnd() * 0.14));
      if(A.snow){
        // la neige tient sur le dessus des branches : une bande le long de chaque versant,
        // d'où dépassent les pointes vertes
        [[-1, A.snow], [1, A.snowShade]].forEach(([sd, col]) => {
          const reach = 0.80 + rnd() * 0.16, tip = edge[sd < 0 ? 0 : teeth * 2];
          const tx = lean + (tip[0] - lean) * reach, ty = yA + (tip[1] - yA) * reach;
          poly([apex, [tx, ty - th * 0.06], [tx - sd * w * 0.10, ty + th * 0.10],
                [lean + sd * w * 0.42, yA + th * (0.60 + rnd() * 0.12)], [lean + sd * w * 0.12, yA + th * 0.34]], col);
        });
      }
    }
  } },
  // Buisson : une masse de feuillage basse, en grappe, éclairée à gauche
  shrub: { h: 2, w: 3.4, variants: 4, paint(g, rnd, A){
    const R = 0.55 + rnd() * 0.6, Hh = R * (0.8 + rnd() * 0.4);
    groundShadow(g, A, R * 1.1, Hh * 0.5);
    for(let i = 0; i < 40; i++){
      const a = Math.PI + rnd() * Math.PI, d = Math.sqrt(rnd());
      const x = Math.cos(a) * R * d, y = Math.sin(a) * Hh * d;
      g.fillStyle = hexLerp(A.leaf, A.leafLit, Math.max(0, Math.min(1, 0.45 - x / R * 0.35 - y / Hh * 0.35 + (rnd() - 0.5) * 0.4)));
      g.beginPath(); g.arc(x, y - R * 0.05, R * (0.2 + rnd() * 0.18), 0, Math.PI * 2); g.fill();
    }
  } },
  // Balise de bord de route : poteau blanc à bande noire et catadioptre, ambre à droite,
  // blanc à gauche — c'est le catadioptre qui s'allume dans les phares (voir glint)
  delineator: { h: 1.4, w: 0.8, variants: 2, paint(g, rnd, A){
    groundShadow(g, A, 0.12, 0.2);
    g.fillStyle = A.post || '#c9ccd0'; g.fillRect(-0.06, -1.05, 0.12, 1.05);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0.02, -1.05, 0.04, 1.05);
    g.fillStyle = '#16181b'; g.fillRect(-0.06, -1.05, 0.12, 0.26);
  }, glint: v => ({ y: 0.92, w: 0.07, h: 0.12, rgb: v ? '235,240,250' : '255,170,40', range: 200, halo: 0.22, glow: 0.7 }) },
  // Arbre nu : tronc et branches tracés par ramifications successives, comme un vrai
  // squelette d'arbre en hiver.
  baretree: { h: 9.5, w: 9, variants: 3, paint(g, rnd, A){
    const H = 5.5 + rnd() * 3;
    groundShadow(g, A, H * 0.10, H * 0.30);
    g.lineCap = 'round';
    const branch = (x, y, ang, len, wid, depth) => {
      const x2 = x + Math.sin(ang) * len, y2 = y - Math.cos(ang) * len;
      g.strokeStyle = A.bark; g.lineWidth = wid;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      if(wid > 0.05){                                 // filet de lumière sur le flanc gauche
        g.strokeStyle = A.barkLit; g.lineWidth = wid * 0.36;
        g.beginPath(); g.moveTo(x - wid * 0.26, y); g.lineTo(x2 - wid * 0.26, y2); g.stroke();
      }
      if(A.snow && depth > 0 && depth < 4 && Math.abs(ang) > 0.5){   // neige sur les branches couchées
        g.strokeStyle = A.snow; g.lineWidth = wid * 0.5;
        g.beginPath(); g.moveTo(x, y - wid * 0.4); g.lineTo(x2, y2 - wid * 0.4); g.stroke();
      }
      if(depth >= 5 || len < 0.18) return;
      const kids = depth === 0 ? 3 : 2 + (rnd() < 0.35 ? 1 : 0);
      for(let k = 0; k < kids; k++){
        const spread = (k / (kids - 1 || 1) - 0.5) * (0.85 + rnd() * 0.45);
        branch(x2, y2, ang * 0.55 + spread + (rnd() - 0.5) * 0.3, len * (0.62 + rnd() * 0.16), wid * 0.62, depth + 1);
      }
    };
    branch(0, 0, (rnd() - 0.5) * 0.12, H * 0.34, H * 0.045, 0);
  } },
  // Rocher : un contour irrégulier à fond plat, une face éclairée découpée en haut à gauche.
  rock: { h: 2.4, w: 6, variants: 4, paint(g, rnd, A){
    const rw = 0.6 + rnd() * 0.9, rh = rw * (0.55 + rnd() * 0.4);
    groundShadow(g, A, rw * 1.0, rh * 0.5);
    const n = 8, pts = [];
    for(let i = 0; i <= n; i++){
      const a = Math.PI * (1 - i / n);
      const r = (i === 0 || i === n) ? 1 : jag(rnd, 0.2);
      pts.push([Math.cos(a) * rw * r, -Math.sin(a) * rh * r]);
    }
    const poly = (list, col) => { g.fillStyle = col; g.beginPath(); list.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); };
    poly(pts, A.rock);
    const mid = [pts[4][0] + rw * 0.12, pts[4][1] * 0.42];
    poly([pts[0], pts[1], pts[2], pts[3], pts[4], mid, [pts[1][0] * 0.4, 0]], A.rockLit);
    poly([pts[4], pts[5], pts[6], mid], hexLerp(A.rock, A.rockLit, 0.4));
    if(A.snow){
      g.fillStyle = A.snow;
      g.beginPath(); g.moveTo(pts[1][0], pts[1][1]);
      for(let i = 2; i <= 6; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.quadraticCurveTo(mid[0], mid[1] - rh * 0.5, pts[1][0], pts[1][1]);
      g.fill();
    }
  } },
  // Jalon à neige : la perche orange et noire qui marque le bord de la route sous la neige.
  snowpole: { h: 3, w: 2.4, variants: 1, paint(g, rnd, A){
    groundShadow(g, A, 0.12, 0.7);
    for(let i = 0; i < 5; i++){
      g.fillStyle = (i % 2) ? '#22252a' : '#e2622a';
      g.fillRect(-0.045, -2.5 + i * 0.5, 0.09, 0.5);
    }
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(-0.045, -2.5, 0.03, 2.5);
    g.fillStyle = '#f4f4f0';
    g.fillRect(-0.06, -2.34, 0.12, 0.16);
  } },
  // --- circuit ---------------------------------------------------------------------------
  // Mur de pneus : trois rangs liés, posés contre le béton. Variante 1 : habillé d'une bande
  // de convoyeur aux couleurs de la piste, comme sur les circuits modernes.
  tyrestack: { h: 1.4, w: 3.6, variants: 2, paint(g, rnd, A, v){
    const R = 0.27, cols = 5, W = cols * R * 2;
    groundShadow(g, A, W * 0.55, 0.5);
    for(let r = 0; r < 3; r++){
      for(let c = 0; c < cols; c++){
        const x = -W / 2 + R + c * R * 2 + (r % 2 ? R * 0.15 : 0), y = -R - r * R * 1.84;
        g.fillStyle = '#1a1b1e'; g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#2e3035'; g.beginPath(); g.arc(x - R * 0.12, y - R * 0.12, R * 0.78, Math.PI * 0.8, Math.PI * 1.7); g.lineTo(x, y); g.fill();
        g.fillStyle = '#0c0d0f'; g.beginPath(); g.arc(x, y, R * 0.42, 0, Math.PI * 2); g.fill();
      }
    }
    if(v === 1){
      const top = -R * 2 - 2 * R * 1.84 + 0.05;
      for(let i = 0; i < 4; i++){
        g.fillStyle = i % 2 ? '#f0f0f0' : '#d0302b';
        g.fillRect(-W / 2 + i * W / 4, top, W / 4 + 0.01, -top - 0.04);
      }
      g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(-W / 2, top, W, 0.06);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(W * 0.3, top, W * 0.2, -top - 0.04);
    }
  } },
  // Poste de commissaire : petite cabine blanche à bande orange, auvent, drapeau vert
  marshal: { h: 3.4, w: 3, variants: 1, paint(g, rnd, A){
    groundShadow(g, A, 0.9, 1.2);
    g.fillStyle = '#e8ebee'; g.fillRect(-0.7, -2.1, 1.4, 2.1);
    g.fillStyle = '#c3c8cf'; g.fillRect(0.35, -2.1, 0.35, 2.1);          // flanc à l'ombre
    g.fillStyle = '#ef7a1f'; g.fillRect(-0.7, -0.75, 1.4, 0.22);
    g.fillStyle = '#26303a'; g.fillRect(-0.55, -1.75, 1.1, 0.6);          // vitre
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(-0.55, -1.75, 0.35, 0.6);
    g.fillStyle = '#7a828c'; g.fillRect(-0.85, -2.25, 1.7, 0.16);         // auvent
    g.fillStyle = '#5d656e'; g.fillRect(0.82, -3.3, 0.05, 3.3);           // mât
    g.fillStyle = '#1d9e4a'; g.fillRect(0.87, -3.25, 0.55, 0.36);
  } },
  // Panneau de freinage : chiffres noirs sur fond blanc, deux pieds
  distboard: { h: 2.0, w: 1.8, variants: 3, paint(g, rnd, A, v){
    groundShadow(g, A, 0.5, 0.6);
    g.fillStyle = '#4d545c';
    g.fillRect(-0.42, -0.9, 0.07, 0.9); g.fillRect(0.35, -0.9, 0.07, 0.9);
    g.fillStyle = '#1d1f23'; g.fillRect(-0.6, -1.72, 1.2, 0.86);
    g.fillStyle = '#f4f5f6'; g.fillRect(-0.55, -1.67, 1.1, 0.76);
    g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0.2, -1.67, 0.35, 0.76);
    const k = g.getTransform().a;
    g.save(); g.scale(1 / k, 1 / k);
    g.fillStyle = '#16181b';
    g.font = `900 ${Math.round(0.6 * k)}px Arial, Helvetica, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String((v + 1) * 100), 0, -1.28 * k);
    g.restore();
  } },
  // Peuplier : la haute colonne de feuillage qui borde tant de circuits européens
  poplar: { h: 22, w: 7, variants: 3, paint(g, rnd, A){
    const H = 16 + rnd() * 5, W = H * 0.13;
    groundShadow(g, A, W * 0.7, H * 0.12);
    g.fillStyle = A.trunk; g.fillRect(-0.18, -H * 0.12, 0.36, H * 0.12);
    for(let i = 0; i < 70; i++){
      const t = rnd(), y = -H * (0.08 + t * 0.9);
      const env = Math.sin(Math.PI * Math.min(1, t * 1.05)) * W * (0.6 + 0.4 * (1 - t));
      const x = (rnd() * 2 - 1) * env, r = W * (0.25 + rnd() * 0.25);
      g.fillStyle = hexLerp(A.leaf, A.leafLit, Math.max(0, Math.min(1, 0.55 - x / W * 0.6 + (rnd() - 0.5) * 0.4)));
      g.beginPath(); g.ellipse(x, y, r, r * 1.5, 0, 0, Math.PI * 2); g.fill();
    }
  } },
  // Feuillu : houppier en grappe de masses, éclairé à gauche
  roundtree: { h: 13, w: 12, variants: 3, paint(g, rnd, A){
    const H = 8 + rnd() * 4, R = H * 0.36;
    groundShadow(g, A, R * 0.8, H * 0.25);
    g.fillStyle = A.trunk; g.fillRect(-0.22, -H * 0.45, 0.44, H * 0.45);
    const cy = -H + R * 1.05;
    for(let i = 0; i < 46; i++){
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * R * 0.8;
      const x = Math.cos(a) * d * 1.1, y = cy + Math.sin(a) * d * 0.85, r = R * (0.28 + rnd() * 0.2);
      g.fillStyle = hexLerp(A.leaf, A.leafLit, Math.max(0, Math.min(1, 0.5 - x / R * 0.45 - (y - cy) / R * 0.35 + (rnd() - 0.5) * 0.3)));
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  } },
  // Pylône d'éclairage : mât en treillis et rampe de projecteurs
  lighttower: { h: 28, w: 6, variants: 1, paint(g, rnd, A){
    const H = 26;
    groundShadow(g, A, 0.8, 4);
    g.strokeStyle = A.steel; g.lineWidth = 0.14;
    g.beginPath(); g.moveTo(-0.9, 0); g.lineTo(-0.3, -H); g.moveTo(0.9, 0); g.lineTo(0.3, -H); g.stroke();
    g.lineWidth = 0.07; g.beginPath();
    for(let i = 0; i < 16; i++){
      const y0 = -i * H / 16, y1 = -(i + 1) * H / 16, w0 = 0.9 - 0.6 * i / 16, w1 = 0.9 - 0.6 * (i + 1) / 16;
      g.moveTo(-w0, y0); g.lineTo(w1, y1); g.moveTo(w0, y0); g.lineTo(-w1, y1);
    }
    g.stroke();
    g.fillStyle = A.steelDark; g.fillRect(-2.2, -H - 1.8, 4.4, 1.9);
    for(let r = 0; r < 2; r++) for(let c = 0; c < 5; c++){
      g.fillStyle = '#eef2f4'; g.fillRect(-2.0 + c * 0.82, -H - 1.65 + r * 0.85, 0.62, 0.62);
    }
  } },
  // --- désert ----------------------------------------------------------------------------
  // Saguaro : fût cannelé, bras qui partent à l'horizontale puis remontent. Un dégradé
  // latéral fait le volume (éclairé à gauche), les côtes verticales font le cactus.
  saguaro: { h: 10, w: 6, variants: 4, paint(g, rnd, A){
    const H = 4.5 + rnd() * 4, W = 0.48 + rnd() * 0.14;
    groundShadow(g, A, W * 1.3, H * 0.32);
    const shadeH = (x, w) => {
      const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
      gr.addColorStop(0, A.cactus); gr.addColorStop(0.22, A.cactusLit);
      gr.addColorStop(0.55, A.cactus); gr.addColorStop(1, A.cactusDark);
      return gr;
    };
    const column = (x, yBot, yTop, w) => {
      g.fillStyle = shadeH(x, w);
      g.beginPath();
      g.moveTo(x - w / 2, yBot); g.lineTo(x - w / 2, yTop + w / 2);
      g.arc(x, yTop + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, yBot); g.closePath(); g.fill();
      g.lineWidth = w * 0.045;
      [-0.30, -0.10, 0.10, 0.30].forEach(f => {
        g.strokeStyle = 'rgba(0,0,0,0.18)';
        g.beginPath(); g.moveTo(x + f * w, yBot); g.lineTo(x + f * w, yTop + w * 0.35); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.10)';
        g.beginPath(); g.moveTo(x + f * w - w * 0.05, yBot); g.lineTo(x + f * w - w * 0.05, yTop + w * 0.4); g.stroke();
      });
    };
    const arms = 1 + Math.floor(rnd() * 2.4);   // le saguaro sans bras existe, mais ne se reconnaît pas
    for(let i = 0; i < arms; i++){
      const side = i % 2 ? 1 : -1, aw = W * 0.72;
      const yJ = -H * (0.30 + rnd() * 0.25), out = W * (0.9 + rnd() * 0.6), up = H * (0.18 + rnd() * 0.22);
      const ax = side * out;
      const gr = g.createLinearGradient(0, yJ - aw / 2, 0, yJ + aw / 2);
      gr.addColorStop(0, A.cactusLit); gr.addColorStop(1, A.cactusDark);
      g.fillStyle = gr;
      g.fillRect(Math.min(0, ax), yJ - aw / 2, Math.abs(ax), aw);
      g.beginPath(); g.arc(ax, yJ, aw / 2, 0, Math.PI * 2); g.fill();
      column(ax, yJ, yJ - up, aw);
    }
    column(0, 0, -H, W);
  } },
  // Broussaille du désert : un dôme de petites feuilles gris-vert sur des tiges sèches
  scrub: { h: 1.8, w: 3.6, variants: 4, paint(g, rnd, A){
    const R = 0.6 + rnd() * 0.6, Hh = R * (0.7 + rnd() * 0.35);
    groundShadow(g, A, R * 1.1, Hh * 0.6);
    g.strokeStyle = A.wood; g.lineWidth = 0.03;
    g.beginPath();
    for(let i = 0; i < 9; i++){ const a = -Math.PI / 2 + (rnd() - 0.5) * 2.2; g.moveTo(0, 0); g.lineTo(Math.cos(a) * R * 0.9, Math.sin(a) * Hh); }
    g.stroke();
    for(let i = 0; i < 90; i++){
      const a = Math.PI + rnd() * Math.PI, d = Math.sqrt(rnd());
      const x = Math.cos(a) * R * d, y = Math.sin(a) * Hh * d - 0.04;
      const lt = Math.max(0, Math.min(1, 0.5 - x / R * 0.4 - (y / Hh) * 0.35 + (rnd() - 0.5) * 0.5));
      g.fillStyle = hexLerp(A.scrubDark, A.scrubLit, lt);
      g.beginPath(); g.arc(x, y, R * (0.07 + rnd() * 0.07), 0, Math.PI * 2); g.fill();
    }
  } },
  // Rochers rouges : deux ou trois blocs arrondis, face éclairée, strates
  redrock: { h: 3.2, w: 7, variants: 4, paint(g, rnd, A){
    const n = 2 + Math.floor(rnd() * 2);
    const blocks = [];
    for(let i = 0; i < n; i++){
      const rw = 0.5 + rnd() * 1.1;
      blocks.push({ x: (i - (n - 1) / 2) * 1.1 + (rnd() - 0.5) * 0.5, rw, rh: rw * (0.6 + rnd() * 0.5) });
    }
    groundShadow(g, A, n * 0.9, 1.2);
    blocks.sort((a, b) => b.rh - a.rh).forEach(b => {
      const pts = [];
      for(let i = 0; i <= 10; i++){
        const a = Math.PI * (1 - i / 10), r = (i === 0 || i === 10) ? 1 : jag(rnd, 0.12);
        pts.push([b.x + Math.cos(a) * b.rw * r, -Math.sin(a) * b.rh * r * (1 + (i > 2 && i < 8 ? 0.15 : 0))]);
      }
      const path = () => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
      const gr = g.createLinearGradient(b.x - b.rw, -b.rh, b.x + b.rw, 0);
      gr.addColorStop(0, A.rockLit); gr.addColorStop(0.5, A.rock); gr.addColorStop(1, A.rockDark);
      g.fillStyle = gr; path(); g.fill();
      g.save(); path(); g.clip();
      for(let y = -b.rh; y < 0; y += b.rh * (0.12 + rnd() * 0.12)){
        g.fillStyle = `rgba(70,25,10,${(0.08 + rnd() * 0.1).toFixed(3)})`;
        g.fillRect(b.x - b.rw, y, b.rw * 2, b.rh * 0.035);
      }
      g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(b.x - b.rw, -b.rh * 0.12, b.rw * 2, b.rh * 0.12);
      g.restore();
    });
  } },
  // Figuier de Barbarie : raquettes ovales piquées d'aréoles, quelques fruits roses
  pricklypear: { h: 2, w: 3, variants: 3, paint(g, rnd, A){
    groundShadow(g, A, 0.9, 0.6);
    const pads = [];
    const grow = (x, y, ang, sz, depth) => {
      pads.push([x, y, ang, sz]);
      if(depth > 2) return;
      const kids = 1 + Math.floor(rnd() * 2);
      for(let k = 0; k < kids; k++){
        const a2 = ang + (rnd() - 0.5) * 1.3;
        grow(x + Math.sin(a2) * sz * 1.5, y - Math.cos(a2) * sz * 1.5, a2, sz * (0.75 + rnd() * 0.15), depth + 1);
      }
    };
    grow(0, -0.28, 0, 0.30, 0);
    pads.forEach(([x, y, a, sz]) => {
      g.save(); g.translate(x, y); g.rotate(a);
      const gr = g.createLinearGradient(-sz * 0.7, 0, sz * 0.7, 0);
      gr.addColorStop(0, A.pearLit); gr.addColorStop(1, A.cactusDark);
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, sz * 0.66, sz, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(240,230,170,0.7)';
      for(let i = 0; i < 6; i++){ g.beginPath(); g.arc((rnd() - 0.5) * sz * 0.9, (rnd() - 0.5) * sz * 1.4, sz * 0.035, 0, Math.PI * 2); g.fill(); }
      if(rnd() < 0.35){ g.fillStyle = '#c4436a'; g.beginPath(); g.ellipse(0, -sz * 1.02, sz * 0.12, sz * 0.16, 0, 0, Math.PI * 2); g.fill(); }
      g.restore();
    });
  } },
  // Poteau télégraphique en bois, traverse et isolateurs : les câbles sont tirés à part,
  // d'un poteau au suivant
  telpole: { h: 8.2, w: 2.6, variants: 2, paint(g, rnd, A, v){
    groundShadow(g, A, 0.25, 2.4);
    const gr = g.createLinearGradient(-0.13, 0, 0.13, 0);
    gr.addColorStop(0, A.woodLit); gr.addColorStop(1, A.wood);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(-0.14, 0); g.lineTo(-0.10, -7.8); g.lineTo(0.10, -7.8); g.lineTo(0.14, 0); g.closePath(); g.fill();
    g.fillStyle = A.wood; g.fillRect(-1.0, -7.38, 2.0, 0.14);
    g.fillStyle = A.woodLit; g.fillRect(-1.0, -7.38, 2.0, 0.04);
    if(v) { g.strokeStyle = A.wood; g.lineWidth = 0.05; g.beginPath(); g.moveTo(-0.6, -7.25); g.lineTo(0, -6.7); g.lineTo(0.6, -7.25); g.stroke(); }
    [-0.85, 0.85].forEach(x => {
      g.fillStyle = '#8fb3a3'; g.fillRect(x - 0.05, -7.50, 0.10, 0.13);
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x - 0.05, -7.50, 0.03, 0.13);
    });
  } },
};

// --- coucher de soleil : contre-jour. Chaque masse est peinte deux fois, en couleur de
// liseré puis en silhouette décalée vers le bas : il reste un fin liseré doré sur le haut,
// celui que dessine un soleil rasant derrière les arbres.
const rimBlob = (g, A, x, y, rx, ry) => {
  g.fillStyle = A.rim; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = A.leaf; g.beginPath(); g.ellipse(x + rx * 0.03, y + ry * 0.10, rx * 0.99, ry * 0.97, 0, 0, Math.PI * 2); g.fill();
};
// Pin parasol : long fût nu et légèrement courbe, houppier large et plat
PROP_ART.stonepine = { h: 15, w: 14, variants: 4, paint(g, rnd, A){
  const H = 9 + rnd() * 5, lean = (rnd() - 0.5) * H * 0.18, W = H * (0.42 + rnd() * 0.18);
  groundShadow(g, A, W * 0.4, 1);
  g.strokeStyle = A.trunk; g.lineCap = 'round';
  g.lineWidth = H * 0.035;
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(lean * 0.2, -H * 0.45, lean, -H * 0.78); g.stroke();
  g.lineWidth = H * 0.016;
  g.beginPath(); g.moveTo(lean * 0.8, -H * 0.72); g.lineTo(lean - W * 0.3, -H * 0.84);
  g.moveTo(lean * 0.9, -H * 0.74); g.lineTo(lean + W * 0.28, -H * 0.86); g.stroke();
  const blobs = [];
  for(let i = 0; i < 42; i++){
    const t = rnd() * 2 - 1;
    blobs.push([lean + t * W * 0.46, -H * (0.85 + (1 - t * t) * 0.07 + rnd() * 0.035), W * (0.15 + rnd() * 0.11), H * (0.05 + rnd() * 0.03)]);
  }
  blobs.sort((a, b) => a[1] - b[1]).forEach(bb => rimBlob(g, A, bb[0], bb[1], bb[2], bb[3]));
} };
// Cyprès : une flamme sombre, haute et serrée
PROP_ART.tcypress = { h: 15, w: 3.4, variants: 4, paint(g, rnd, A){
  const H = 9 + rnd() * 5, W = H * (0.085 + rnd() * 0.03);
  groundShadow(g, A, W * 0.8, 1);
  g.fillStyle = A.trunk; g.fillRect(-W * 0.1, -H * 0.08, W * 0.2, H * 0.08);
  const flame = (col, dy) => {
    g.fillStyle = col; g.beginPath();
    g.moveTo(0, -H + dy);
    g.bezierCurveTo(W * 0.9, -H * 0.7 + dy, W * 1.05, -H * 0.25 + dy, W * 0.35, -H * 0.05 + dy);
    g.lineTo(-W * 0.35, -H * 0.05 + dy);
    g.bezierCurveTo(-W * 1.05, -H * 0.25 + dy, -W * 0.9, -H * 0.7 + dy, 0, -H + dy);
    g.fill();
  };
  flame(A.rim, 0);
  flame(A.leaf, H * 0.012);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  for(let i = 0; i < 9; i++){ g.beginPath(); g.ellipse((rnd() - 0.5) * W, -H * (0.15 + rnd() * 0.7), W * 0.3, H * 0.04, 0, 0, Math.PI * 2); g.fill(); }
} };
// Botte de foin ronde : face spiralée, flanc à l'ombre, liseré doré sur le dessus
PROP_ART.haybale = { h: 1.7, w: 2.6, variants: 3, paint(g, rnd, A){
  const R = 0.72 + rnd() * 0.1, Wd = 1.15;
  groundShadow(g, A, R * 1.4, 0.6);
  g.fillStyle = A.hayDark;
  g.fillRect(-Wd / 2, -R * 2, Wd, R * 2);
  g.beginPath(); g.ellipse(Wd / 2, -R, R * 0.38, R, 0, -Math.PI / 2, Math.PI / 2); g.fill();
  g.fillStyle = A.hay;
  g.beginPath(); g.ellipse(-Wd / 2, -R, R * 0.38, R, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = A.hayDark; g.lineWidth = 0.03;
  for(let i = 1; i < 6; i++){ g.beginPath(); g.ellipse(-Wd / 2, -R, R * 0.38 * i / 6, R * i / 6, 0, 0, Math.PI * 2); g.stroke(); }
  g.fillStyle = A.rim; g.fillRect(-Wd / 2, -R * 2, Wd, R * 0.08);
} };
// --- villages et campagne -------------------------------------------------------------------
// Bâtiment vu de trois quarts : un pignon de face, un long pan à droite qui fuit vers le fond,
// un toit à deux pentes. Les couleurs viennent de la palette de la scène (A.wall, A.roof…), la
// nuit (A.lit) une partie des fenêtres est allumée.
function building(g, rnd, A, o){
  const W = o.w * jag(rnd, 0.12), H = o.h * jag(rnd, 0.1), D = o.d * jag(rnd, 0.15), R = o.roof * W;
  const wall = o.wall || A.wall || '#cfc4b0', shade = o.wallShade || A.wallShade || hexLerp(wall, '#000000', 0.32);
  const roof = o.roofCol || A.roof || '#7a3b2a', roofShade = A.roofShade || hexLerp(roof, '#000000', 0.3);
  // fuite du pan latéral : presque horizontale. Avec l'œil à hauteur d'homme et la maison
  // en retrait, le pied du mur du fond ne remonte quasiment pas ; une fuite plus marquée
  // décollait l'arrière de la maison du sol.
  const dx = D * 0.5, dy = D * 0.025;
  groundShadow(g, A, W * 0.6 + dx * 0.5, H * 0.6);
  // pan latéral, à l'ombre
  g.fillStyle = shade;
  g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2 + dx, -dy); g.lineTo(W / 2 + dx, -H - dy); g.lineTo(W / 2, -H); g.closePath(); g.fill();
  // pignon
  g.fillStyle = wall; g.fillRect(-W / 2, -H, W, H);
  // contact au sol : soubassement sombre et herbe qui mord sur le pied des murs
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.fillRect(-W / 2, -0.35, W, 0.35);
  g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2 + dx, -dy); g.lineTo(W / 2 + dx, -dy - 0.35); g.lineTo(W / 2, -0.35); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-W / 2, -H); g.lineTo(0, -H - R); g.lineTo(W / 2, -H); g.closePath(); g.fill();
  // lumière rasante à gauche
  g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(-W / 2, -H, W * 0.08, H);
  // toit : pan qui fuit, débord au-dessus du pignon
  g.fillStyle = roof;
  g.beginPath(); g.moveTo(0, -H - R - 0.1); g.lineTo(W / 2 + 0.35, -H + 0.25); g.lineTo(W / 2 + 0.35 + dx, -H + 0.25 - dy); g.lineTo(dx, -H - R - 0.1 - dy); g.closePath(); g.fill();
  g.fillStyle = roofShade;
  g.beginPath(); g.moveTo(0, -H - R - 0.1); g.lineTo(-W / 2 - 0.35, -H + 0.25); g.lineTo(-W / 2 - 0.15, -H + 0.25); g.lineTo(0, -H - R + 0.15); g.closePath(); g.fill();
  if(o.snowRoof){
    g.fillStyle = A.snow || '#f4f7fb';
    g.beginPath(); g.moveTo(0, -H - R - 0.12); g.lineTo(W / 2 + 0.35, -H + 0.2); g.lineTo(W / 2 + 0.35 + dx, -H + 0.2 - dy); g.lineTo(dx, -H - R - 0.12 - dy); g.lineTo(dx * 0.9, -H - R + 0.2 - dy); g.lineTo(W / 2 + 0.1, -H + 0.55); g.lineTo(0, -H - R + 0.3); g.closePath(); g.fill();
  }
  // tuiles : quelques rangs sur le pan éclairé
  g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 0.05;
  for(let k = 1; k < 6; k++){
    const t = k / 6;
    g.beginPath(); g.moveTo(t * (W / 2 + 0.35), -H - R - 0.1 + t * (R + 0.35)); g.lineTo(t * (W / 2 + 0.35) + dx, -H - R - 0.1 + t * (R + 0.35) - dy); g.stroke();
  }
  // cheminée
  if(o.chimney !== false && rnd() < 0.8){
    const cx = dx * 0.6 + W * 0.15;
    g.fillStyle = hexLerp(wall, '#000000', 0.15); g.fillRect(cx, -H - R * 0.75 - dy * 0.6 - 1.1, 0.55, 1.2);
    g.fillStyle = '#2a2624'; g.fillRect(cx - 0.05, -H - R * 0.75 - dy * 0.6 - 1.2, 0.65, 0.15);
  }
  // fenêtres et porte sur le pignon, fenêtres sur le pan
  const win = (x, y, w, h, side) => {
    const lit = A.lit && rnd() < 0.55;
    g.fillStyle = lit ? (rnd() < 0.7 ? '#ffcf7a' : '#ffe3b0') : (A.glass || 'rgba(30,38,48,0.9)');
    if(side){ g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y - w * dy / D * 0.9); g.lineTo(x + w, y - w * dy / D * 0.9 + h); g.lineTo(x, y + h); g.closePath(); g.fill(); }
    else g.fillRect(x, y, w, h);
    if(!lit && o.shutters && !side){ g.fillStyle = o.shutters; g.fillRect(x - w * 0.4, y, w * 0.36, h); g.fillRect(x + w * 1.04, y, w * 0.36, h); }
  };
  if(o.door){ g.fillStyle = o.door; g.fillRect(-W * 0.1, -2.1, W * 0.2, 2.1); }
  const rows = Math.max(1, Math.floor(H / 2.8));
  for(let r = 0; r < rows; r++){
    const y = -H + 0.9 + r * 2.8;
    if(o.door && r === rows - 1){ win(-W * 0.38, y, W * 0.16, 1.1); win(W * 0.22, y, W * 0.16, 1.1); }
    else { win(-W * 0.3, y, W * 0.16, 1.1); win(W * 0.14, y, W * 0.16, 1.1); }
    for(let k = 0; k < Math.floor(D / 3); k++) win(W / 2 + (k + 0.4) * dx / (D / 3), y - (k + 0.4) * dy / (D / 3), dx / (D / 3) * 0.35, 1.0, true);
  }
}
// Maison de village : deux niveaux, volets
PROP_ART.house = { mirror: true, h: 13, w: 16, variants: 5, res: 22, paint(g, rnd, A){
  building(g, rnd, A, { w: 7, h: 5.4, d: 9, roof: 0.42, door: A.door || '#4a3424', shutters: A.shutters || '#5b6b58' });
} };
// Grange : large, basse, bardage de planches, grande porte
PROP_ART.barn = { mirror: true, h: 10, w: 18, variants: 3, res: 18, paint(g, rnd, A){
  const wood = A.barn || '#6e3b2c';
  building(g, rnd, A, { w: 9, h: 4.6, d: 12, roof: 0.36, wall: wood, roofCol: A.barnRoof || '#4b4f55', chimney: false });
  g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 0.06;
  for(let x = -4.2; x < 4.4; x += 0.45){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, -4.6); g.stroke(); }
  g.fillStyle = hexLerp(wood, '#000000', 0.45); g.fillRect(-1.6, -3.4, 3.2, 3.4);
  g.strokeStyle = 'rgba(235,225,205,0.5)'; g.lineWidth = 0.1;
  g.beginPath(); g.moveTo(-1.6, -3.4); g.lineTo(1.6, 0); g.moveTo(1.6, -3.4); g.lineTo(-1.6, 0); g.stroke();
} };
// Chalet : soubassement de pierre, étage en bois, toit large et enneigé
PROP_ART.chalet = { mirror: true, h: 13, w: 16, variants: 4, res: 22, paint(g, rnd, A){
  building(g, rnd, A, { w: 8, h: 5.2, d: 9, roof: 0.5, wall: A.chaletWood || '#7a5236', roofCol: '#4a4f57', snowRoof: true, door: '#3a2616', shutters: '#8a3a2a' });
  g.fillStyle = A.chaletStone || '#8d8f92'; g.fillRect(-4.1, -1.3, 8.2, 1.3);
  g.strokeStyle = 'rgba(0,0,0,0.2)'; g.lineWidth = 0.05;
  for(let y = -5.1; y < -1.4; y += 0.32){ g.beginPath(); g.moveTo(-4, y); g.lineTo(4, y); g.stroke(); }
  g.fillStyle = '#5a3a24'; g.fillRect(-4.3, -3.0, 8.6, 0.18);            // balcon
  for(let x = -4.2; x < 4.3; x += 0.4) g.fillRect(x, -3.0, 0.08, 1.0);
} };
// Mas de campagne toscane : enduit ocre, tuiles canal, petites fenêtres
PROP_ART.farmhouse = { mirror: true, h: 11, w: 17, variants: 4, res: 20, paint(g, rnd, A){
  building(g, rnd, A, { w: 9, h: 5.8, d: 10, roof: 0.26, wall: A.wall || '#d6a066', roofCol: A.roof || '#a24a2c', door: '#5a3a24', shutters: '#6a7a4a' });
} };
// Cabane abandonnée du désert : planches délavées, toit de tôle
PROP_ART.shack = { mirror: true, h: 6, w: 10, variants: 3, res: 26, paint(g, rnd, A){
  building(g, rnd, A, { w: 5, h: 3, d: 5, roof: 0.18, wall: A.wood || '#8a6a48', roofCol: '#7d7a74', chimney: false, door: '#2d2218' });
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.05;
  for(let x = -2.4; x < 2.5; x += 0.3){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (rnd() - 0.5) * 0.05, -3); g.stroke(); }
} };
// Vieux panneau publicitaire sur pieds : affiche délavée aux aplats de couleur
PROP_ART.billboard = { h: 9, w: 10, variants: 3, res: 22, paint(g, rnd, A, v){
  groundShadow(g, A, 3, 3);
  g.fillStyle = A.wood || '#5f4632';
  g.fillRect(-3, -5.2, 0.3, 5.2); g.fillRect(2.7, -5.2, 0.3, 5.2);
  g.fillRect(-3.1, -2.2, 6.2, 0.18);
  const cols = [['#d9c39a', '#b5473a', '#2f5d7c'], ['#e4d6b0', '#2f6d5a', '#c07a2a'], ['#cdbf9c', '#7a3a5a', '#3a3a3a']][v % 3];
  g.fillStyle = cols[0]; g.fillRect(-3.6, -8.4, 7.2, 3.4);
  g.fillStyle = cols[1]; g.fillRect(-3.3, -8.0, 3.4, 2.6);
  g.fillStyle = cols[2]; g.fillRect(0.4, -7.9, 2.8, 0.5); g.fillRect(0.4, -7.1, 2.2, 0.35); g.fillRect(0.4, -6.4, 2.6, 0.35);
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(-3.6, -8.4, 7.2, 0.4);
  g.fillStyle = 'rgba(0,0,0,0.12)'; for(let i = 0; i < 6; i++) g.fillRect(-3.6 + rnd() * 6.6, -8.4 + rnd() * 3, 0.6 + rnd(), 0.2);
} };
// Clôture de pré : poteaux de bois et deux lisses, 3 m de long
PROP_ART.fence = { h: 1.6, w: 4, variants: 2, paint(g, rnd, A){
  const wood = A.fenceWood || '#6b5440';
  g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(-1.5, -0.02, 3.2, 0.08);
  g.fillStyle = wood;
  [-1.5, 0, 1.5].forEach(x => g.fillRect(x - 0.06, -1.25 + rnd() * 0.08, 0.12, 1.25));
  g.fillRect(-1.6, -1.05, 3.2, 0.09); g.fillRect(-1.6, -0.6, 3.2, 0.09);
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(-1.6, -1.05, 3.2, 0.025);
} };
// Panneaux de route : entrée d'agglomération (bandeau blanc bordé de rouge) et limitation
PROP_ART.townsign = { h: 3, w: 2.4, variants: 1, res: 90, paint(g, rnd, A){
  groundShadow(g, A, 0.4, 0.6);
  g.fillStyle = A.post || '#9aa0a6'; g.fillRect(-0.05, -2.4, 0.1, 2.4);
  g.fillStyle = '#c8282c'; g.fillRect(-0.95, -2.9, 1.9, 0.85);
  g.fillStyle = '#f4f4f0'; g.fillRect(-0.86, -2.81, 1.72, 0.67);
  g.fillStyle = '#1c1c1c'; g.fillRect(-0.62, -2.6, 1.24, 0.12); g.fillRect(-0.45, -2.4, 0.9, 0.08);
}, glint: () => ({ y: 2.45, w: 1.6, h: 0.6, rgb: '255,240,235', range: 120, halo: 0.6, glow: 0.18 }) };
PROP_ART.speedsign = { h: 3, w: 1.4, variants: 2, res: 90, paint(g, rnd, A, v){
  groundShadow(g, A, 0.3, 0.6);
  g.fillStyle = A.post || '#9aa0a6'; g.fillRect(-0.04, -2.3, 0.08, 2.3);
  g.fillStyle = '#c8282c'; g.beginPath(); g.arc(0, -2.55, 0.42, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f6f6f2'; g.beginPath(); g.arc(0, -2.55, 0.32, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#151515'; g.font = 'bold 0.34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(v ? '90' : '50', 0, -2.53);
}, glint: () => ({ y: 2.55, w: 0.6, h: 0.6, rgb: '255,235,230', range: 110, halo: 0.4, glow: 0.15 }) };
// Boîte aux lettres au bout d'un chemin
PROP_ART.mailbox = { h: 1.5, w: 1, variants: 2, res: 110, paint(g, rnd, A, v){
  g.fillStyle = A.fenceWood || '#6b5440'; g.fillRect(-0.04, -1.05, 0.08, 1.05);
  g.fillStyle = v ? '#c9b23a' : '#4a5e7a';
  g.fillRect(-0.22, -1.38, 0.44, 0.34);
  g.beginPath(); g.ellipse(0, -1.38, 0.22, 0.1, 0, Math.PI, 0); g.fill();
  g.fillStyle = '#c8282c'; g.fillRect(0.18, -1.5, 0.04, 0.18);
} };
// --- ville --------------------------------------------------------------------------------
// Réverbère d'autoroute urbaine : mât sur le muret, crosse qui avance au-dessus de la voie,
// luminaire plat. La lampe elle-même est une source (glint « emit »), jamais noyée de nuit.
PROP_ART.citylamp = { h: 11, w: 6, variants: 2, paint(g, rnd, A, v){
  const dir = v ? 1 : -1;                // variante 0 : mât à droite, crosse vers la gauche
  g.fillStyle = A.steel; g.fillRect(-0.09, -9.6, 0.18, 9.6);
  g.fillStyle = A.steelLit; g.fillRect(-0.09, -9.6, 0.05, 9.6);
  g.strokeStyle = A.steel; g.lineWidth = 0.12; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, -9.4); g.quadraticCurveTo(dir * 0.3, -9.95, dir * 2.0, -9.85); g.stroke();
  g.fillStyle = '#2b2f36'; g.fillRect(dir * 2.0 - 0.45, -9.92, 0.9, 0.16);
}, glint: v => ({ y: 9.72, dx: (v ? 1 : -1) * 2.0, w: 0.75, h: 0.07, rgb: '255,230,180', emit: true, halo: 2.6, glow: 0.55 }) };
// Immeuble proche : façade sombre, trame de fenêtres dont une part allumée, arête éclairée
PROP_ART.cityblock = { h: 46, w: 26, variants: 6, res: 16, paint(g, rnd, A){
  const W = 12 + rnd() * 12, H = 16 + rnd() * 28;
  g.fillStyle = A.facade; g.fillRect(-W / 2, -H, W, H);
  g.fillStyle = A.facadeSide; g.fillRect(W / 2 - W * 0.16, -H, W * 0.16, H);
  g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(-W / 2, -H, W * 0.05, H);
  const cw = 1.8, ch = 3.1, office = rnd() < 0.4;
  for(let y = -H + 1.2; y < -1.6; y += ch){
    const floor = office && rnd() < 0.45;
    for(let x = -W / 2 + 0.7; x < W / 2 - W * 0.16 - 1; x += cw){
      if(!floor && rnd() > 0.32) continue;
      const r = rnd();
      g.fillStyle = r < 0.62 ? `rgb(255,${205 + Math.floor(rnd() * 25)},${130 + Math.floor(rnd() * 40)})` : r < 0.88 ? '#bcd8ff' : '#f4f2e6';
      g.fillRect(x, y, cw * 0.62, ch * 0.55);
    }
  }
  if(rnd() < 0.5){ g.fillStyle = '#ff3a2c'; g.fillRect(-0.2, -H - 0.4, 0.4, 0.4); }
  g.fillStyle = A.facade; g.fillRect(-W / 2 - 0.3, -H - 0.5, W + 0.6, 0.5);     // acrotère
} };
PROP_ART.fir = PROP_ART.snowfir;     // le même sapin, sans neige quand la palette n'en a pas
PROP_ART.oak = PROP_ART.roundtree;

const spriteCache = new Map();
export function getSprite(sceneKey, sc, kind, seed, forced){
  const spec = PROP_ART[kind];
  if(!spec) return null;
  // la graine sert aussi à éclaircir le décor (nearSparse, farSparse) : on en tire la
  // variante autrement, sinon les éléments conservés seraient tous de la même variante
  const variant = forced != null ? forced % spec.variants : Math.floor(((seed * 7.31) % 1) * spec.variants) % spec.variants;
  const key = sceneKey + '|' + kind + '|' + variant;
  let e = spriteCache.get(key);
  if(e) return e;
  const ppm = spec.res || Math.min(110, 360 / spec.h);   // `res` : pixels par mètre imposés (grands éléments vus de près)
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(spec.w * ppm) + 4;
  cv.height = Math.ceil((spec.h + 0.5) * ppm) + 4;
  const ax = cv.width * 0.42, ay = cv.height - 0.42 * ppm;   // l'ombre porte à droite : pied décalé à gauche
  const g = cv.getContext('2d');
  g.translate(ax, ay); g.scale(ppm, ppm);
  spec.paint(g, seededRandom(kind.length * 977 + variant * 7919 + 13), sc.art, variant);
  // version « noyée dans la brume » : la même découpe, dans la teinte du lointain. La
  // superposer plus ou moins fort teinte l'objet sans jamais le rendre transparent.
  const fog = document.createElement('canvas');
  fog.width = cv.width; fog.height = cv.height;
  const fg = fog.getContext('2d');
  fg.drawImage(cv, 0, 0);
  fg.globalCompositeOperation = 'source-in';
  fg.fillStyle = sc.fog.color;
  fg.fillRect(0, 0, fog.width, fog.height);
  e = { cv, fog, ppm, ax, ay };
  spriteCache.set(key, e);
  return e;
}
export function drawSprite(e, x, y, pxPerM, fog){
  const k = pxPerM / e.ppm, dw = e.cv.width * k, dh = e.cv.height * k;
  if(dh < 1.5) return;
  const dx = x - e.ax * k, dy = y - e.ay * k;
  visctx.drawImage(e.cv, dx, dy, dw, dh);
  if(fog > 0.02){
    const a = visctx.globalAlpha;
    visctx.globalAlpha = a * fog;
    visctx.drawImage(e.fog, dx, dy, dw, dh);
    visctx.globalAlpha = a;
  }
}
// brume selon la distance : nulle devant le capot, maximale au fond du décor
export function fogAt(sc, dist){
  const f = sc.fog;
  return Math.max(0, Math.min(1, (dist - f.start) / (f.end - f.start))) * f.max;
}
