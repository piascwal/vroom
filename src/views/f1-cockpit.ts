// Vue « Cockpit F1 » : à la place du pilote d'une monoplace. Le halo devant les yeux, les
// bords de la coque en carbone, le nez qui file vers la route, les deux roues avant qui
// tournent, les rétroviseurs sur les pontons, et le volant à écran au premier plan, qui suit
// les virages. Tout est dessiné à la main sur la toile de surimpression ; la route est celle
// de la scène en cours, derrière.
import { type CockpitView, type ViewFrame, clamp01, gearText, label, roundRect } from './frame';

let carbon: CanvasPattern | null = null;
/** Tissage carbone : un sergé 2/2 très sombre, à peine visible, qui suffit à dire « matière ». */
function carbonPattern(ctx: CanvasRenderingContext2D, unit: number): CanvasPattern | null {
  if (carbon) return carbon;
  const c = document.createElement('canvas');
  const n = Math.max(6, Math.round(6 * unit));
  c.width = c.height = n * 2;
  const g = c.getContext('2d')!;
  g.fillStyle = '#111317';
  g.fillRect(0, 0, n * 2, n * 2);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const lg = g.createLinearGradient(i * n, j * n, i * n + n, j * n + n);
    const a = (i + j) % 2 ? ['#1b1e24', '#0d0f12'] : ['#0d0f12', '#1a1d22'];
    lg.addColorStop(0, a[0]); lg.addColorStop(1, a[1]);
    g.fillStyle = lg;
    g.fillRect(i * n, j * n, n, n);
  }
  carbon = ctx.createPattern(c, 'repeat');
  return carbon;
}

/** Roue avant : pneu lisse, flanc avec marquages qui défilent selon la vitesse. */
function frontWheel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, f: ViewFrame, side: number) {
  ctx.save();
  // pneu vu de trois quarts arrière : un bloc arrondi, plus sombre vers l'extérieur
  const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, side < 0 ? '#050506' : '#1d1f23');
  g.addColorStop(1, side < 0 ? '#1d1f23' : '#050506');
  ctx.fillStyle = g;
  roundRect(ctx, x - w / 2, y - h / 2, w, h, w * 0.32);
  ctx.fill();
  // bande de roulement : fines stries horizontales qui défilent vers le bas
  ctx.beginPath();
  roundRect(ctx, x - w / 2, y - h / 2, w, h, w * 0.32);
  ctx.clip();
  const travel = (f.t * f.speed * 0.9) % 1;
  ctx.fillStyle = 'rgba(255,255,255,.05)';
  for (let k = -1; k < 9; k++) {
    const yy = y - h / 2 + ((k + travel) / 8) * h;
    ctx.fillRect(x - w / 2, yy, w, h * 0.012);
  }
  ctx.restore();
  // reflet du ciel sur le haut du pneu : c'est lui qui détache la roue du décor sombre
  ctx.save();
  const top = ctx.createLinearGradient(0, y - h / 2, 0, y - h / 2 + h * 0.22);
  top.addColorStop(0, 'rgba(170,185,205,.30)'); top.addColorStop(1, 'rgba(170,185,205,0)');
  ctx.fillStyle = top;
  roundRect(ctx, x - w / 2, y - h / 2, w, h * 0.22, w * 0.32); ctx.fill();
  // liseré sur le bord intérieur, côté route
  ctx.strokeStyle = 'rgba(200,210,225,.20)'; ctx.lineWidth = Math.max(1, w * 0.012);
  const ex = x + (side < 0 ? w / 2 - w * 0.02 : -w / 2 + w * 0.02);
  ctx.beginPath(); ctx.moveTo(ex, y - h * 0.38); ctx.lineTo(ex, y + h * 0.3); ctx.stroke();
  ctx.restore();
}

function mirror(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, stalkTo: [number, number]) {
  ctx.save();
  ctx.strokeStyle = '#121418';
  ctx.lineWidth = h * 0.18;
  ctx.beginPath(); ctx.moveTo(x, y + h * 0.4); ctx.lineTo(stalkTo[0], stalkTo[1]); ctx.stroke();
  ctx.fillStyle = '#16181d';
  roundRect(ctx, x - w / 2, y - h / 2, w, h, h * 0.45); ctx.fill();
  // le miroir lui-même : ciel clair en haut, route sombre en bas
  const g = ctx.createLinearGradient(0, y - h * 0.38, 0, y + h * 0.38);
  g.addColorStop(0, '#5d6b7c'); g.addColorStop(0.45, '#2c3440'); g.addColorStop(0.5, '#1a1d22'); g.addColorStop(1, '#0c0d10');
  ctx.fillStyle = g;
  roundRect(ctx, x - w * 0.42, y - h * 0.36, w * 0.84, h * 0.72, h * 0.34); ctx.fill();
  ctx.restore();
}

/** Volant à écran, centré en (cx, cy), largeur w ; tourne de `angle` radians. */
function wheel(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, angle: number, f: ViewFrame) {
  const h = w * 0.62;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  // ombre portée du volant sur ce qui est derrière
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = w * 0.05; ctx.shadowOffsetY = w * 0.02;
  // corps : un plateau rectangulaire, haut arrondi, poignées sur les côtés
  ctx.fillStyle = '#17191d';
  ctx.beginPath();
  ctx.moveTo(-w * 0.36, -h * 0.42);
  ctx.quadraticCurveTo(0, -h * 0.58, w * 0.36, -h * 0.42);
  ctx.lineTo(w * 0.40, h * 0.30);
  ctx.quadraticCurveTo(0, h * 0.42, -w * 0.40, h * 0.30);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  // poignées caoutchoutées
  for (const sd of [-1, 1]) {
    const g = ctx.createLinearGradient(sd * w * 0.36, 0, sd * w * 0.5, 0);
    g.addColorStop(0, '#202227'); g.addColorStop(1, '#0a0b0d');
    ctx.fillStyle = g;
    roundRect(ctx, sd > 0 ? w * 0.34 : -w * 0.5, -h * 0.36, w * 0.16, h * 0.78, w * 0.07);
    ctx.fill();
    // gant : une forme simple, sombre, avec un liseré de couleur
    ctx.fillStyle = '#23262c';
    roundRect(ctx, sd > 0 ? w * 0.355 : -w * 0.505, -h * 0.22, w * 0.15, h * 0.36, w * 0.06);
    ctx.fill();
    ctx.fillStyle = '#ff8c3c';
    ctx.fillRect(sd > 0 ? w * 0.36 : -w * 0.5, h * 0.06, w * 0.14, h * 0.025);
  }
  // témoins de passage le long du haut
  const n = 15, span = f.redline - f.idleRPM;
  const lit = Math.round(clamp01((f.rpm - (f.idleRPM + span * 0.55)) / (span * 0.45)) * n);
  const blink = f.rpm >= f.redline - 120 && Math.floor(f.t * 12) % 2 === 0;
  for (let i = 0; i < n; i++) {
    const x = -w * 0.28 + (i / (n - 1)) * w * 0.56;
    const y = -h * 0.42 + Math.pow((i - (n - 1) / 2) / ((n - 1) / 2), 2) * h * 0.05;
    const col = i < 5 ? '110,220,90' : i < 10 ? '255,59,59' : '90,140,255';
    const on = i < lit && !blink;
    ctx.save();
    if (on) { ctx.shadowColor = `rgba(${col},1)`; ctx.shadowBlur = w * 0.02; }
    ctx.fillStyle = on ? `rgb(${col})` : 'rgba(255,255,255,.08)';
    ctx.beginPath(); ctx.arc(x, y, w * 0.0115, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // écran
  const sw = w * 0.34, sh = h * 0.40;
  ctx.fillStyle = '#05070a';
  roundRect(ctx, -sw / 2, -h * 0.30, sw, sh, w * 0.012); ctx.fill();
  const hot = f.rpm >= f.redline - 250 && f.running;
  label(ctx, gearText(f), 0, -h * 0.30 + sh * 0.70, sh * 0.62, hot ? '#ff3b3b' : '#f4f7fa', { shadow: false });
  label(ctx, String(Math.round(f.speed)), -sw * 0.32, -h * 0.30 + sh * 0.46, sh * 0.24, '#5eead4', { shadow: false });
  label(ctx, 'KM/H', -sw * 0.32, -h * 0.30 + sh * 0.64, sh * 0.10, 'rgba(244,247,250,.5)', { shadow: false, weight: 600 });
  label(ctx, String(Math.round(f.rpm / 100) * 100), sw * 0.32, -h * 0.30 + sh * 0.46, sh * 0.20, '#ff8c3c', { shadow: false });
  label(ctx, 'TR/MIN', sw * 0.32, -h * 0.30 + sh * 0.64, sh * 0.10, 'rgba(244,247,250,.5)', { shadow: false, weight: 600 });
  // barre de régime au bas de l'écran
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  ctx.fillRect(-sw * 0.42, -h * 0.30 + sh * 0.84, sw * 0.84, sh * 0.05);
  ctx.fillStyle = hot ? '#ff3b3b' : '#ff8c3c';
  ctx.fillRect(-sw * 0.42, -h * 0.30 + sh * 0.84, sw * 0.84 * clamp01(f.rpm / f.maxRPM), sh * 0.05);
  // boutons et molettes : des pastilles de couleur, comme sur un vrai volant
  const knobs: [number, number, string][] = [
    [-0.27, -0.02, '#d8342f'], [-0.21, 0.10, '#f2c230'], [-0.27, 0.20, '#2fb5c8'],
    [0.27, -0.02, '#14805a'], [0.21, 0.10, '#e8e2d2'], [0.27, 0.20, '#7a5ac9'],
  ];
  for (const [kx, ky, c] of knobs) {
    ctx.fillStyle = '#0b0c0f';
    ctx.beginPath(); ctx.arc(kx * w, ky * h, w * 0.026, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(kx * w, ky * h, w * 0.017, 0, Math.PI * 2); ctx.fill();
  }
  // deux molettes rotatives sous l'écran
  for (const sd of [-1, 1]) {
    const x = sd * w * 0.09, y = h * 0.20;
    ctx.fillStyle = '#2a2d33';
    ctx.beginPath(); ctx.arc(x, y, w * 0.035, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8d96a3'; ctx.lineWidth = w * 0.004;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.025 * Math.cos(sd), y - w * 0.025 * Math.sin(1)); ctx.stroke();
  }
  // témoin nitro (le « bouton de dépassement »)
  ctx.fillStyle = f.nitro === 'active' ? '#8b6bff' : f.nitro === 'ready' ? '#2ecc71' : '#4a1414';
  roundRect(ctx, -w * 0.05, h * 0.28, w * 0.10, h * 0.05, h * 0.02); ctx.fill();
  ctx.restore();
}

export const f1CockpitView: CockpitView = {
  key: 'f1',
  label: 'Cockpit F1',
  scene3d: 'f1',
  eyeHeight: 0.72,
  draw(ctx, w, h, f) {
    const portrait = h > w;
    const unit = portrait ? w / 390 : w / 1600;
    // vibrations : le châssis tremble un peu plus vite on va
    const shake = f.running ? (0.4 + clamp01(f.speed / 250) * 1.6) * unit : 0;
    const sx = Math.sin(f.t * 53) * shake, sy = Math.sin(f.t * 71 + 1) * shake;
    ctx.save();
    ctx.translate(sx, sy);

    const cx = w / 2;
    const rimY = portrait ? h * 0.74 : h * 0.70;     // haut des bords de coque au centre

    // roues avant, de part et d'autre du nez, à moitié hors champ
    const ww = portrait ? w * 0.26 : w * 0.15, wh = portrait ? h * 0.17 : h * 0.34;
    const wy = portrait ? h * 0.58 : h * 0.50;
    const wx = (sd: number) => cx + sd * (w / 2 - ww * 0.42);
    // bras de suspension, du nez aux moyeux : deux tubes profilés par côté
    ctx.lineCap = 'round';
    for (const sd of [-1, 1]) {
      for (const [y0, y1, lw] of [[0.57, 0.47, 7], [0.63, 0.53, 6]] as const) {
        ctx.strokeStyle = '#0b0c0f'; ctx.lineWidth = lw * unit;
        ctx.beginPath(); ctx.moveTo(cx + sd * w * 0.03, h * y0); ctx.lineTo(wx(sd) - sd * ww * 0.45, h * y1); ctx.stroke();
        ctx.strokeStyle = 'rgba(200,210,225,.10)'; ctx.lineWidth = 1.2 * unit;
        ctx.beginPath(); ctx.moveTo(cx + sd * w * 0.03, h * y0 - lw * unit * 0.4); ctx.lineTo(wx(sd) - sd * ww * 0.45, h * y1 - lw * unit * 0.4); ctx.stroke();
      }
      frontWheel(ctx, wx(sd), wy, ww, wh, f, sd);
    }

    // le nez, qui file vers l'horizon
    const noseTop = portrait ? h * 0.55 : h * 0.52;
    const ng = ctx.createLinearGradient(0, noseTop, 0, rimY);
    ng.addColorStop(0, '#2a2e35'); ng.addColorStop(1, '#14161a');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.012, noseTop);
    ctx.lineTo(cx + w * 0.012, noseTop);
    ctx.lineTo(cx + w * (portrait ? 0.16 : 0.075), rimY + 4 * unit);
    ctx.lineTo(cx - w * (portrait ? 0.16 : 0.075), rimY + 4 * unit);
    ctx.closePath(); ctx.fill();
    // liseré de livrée sur l'arête du nez
    ctx.strokeStyle = '#ff8c3c'; ctx.lineWidth = 2.5 * unit;
    ctx.beginPath(); ctx.moveTo(cx, noseTop + 2 * unit); ctx.lineTo(cx, rimY); ctx.stroke();

    // bords de la coque : deux flancs en carbone qui remontent vers les coins
    const pat = carbonPattern(ctx, unit);
    ctx.fillStyle = pat ?? '#121418';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, portrait ? h * 0.66 : h * 0.56);
    ctx.bezierCurveTo(w * 0.14, portrait ? h * 0.66 : h * 0.58, w * 0.28, rimY - 10 * unit, cx - w * 0.07, rimY);
    ctx.lineTo(cx + w * 0.07, rimY);
    ctx.bezierCurveTo(w * 0.72, rimY - 10 * unit, w * 0.86, portrait ? h * 0.66 : h * 0.58, w, portrait ? h * 0.66 : h * 0.56);
    ctx.lineTo(w, h);
    ctx.closePath(); ctx.fill();
    // arête éclairée du bord de coque
    ctx.strokeStyle = 'rgba(200,210,225,.18)'; ctx.lineWidth = 2 * unit;
    ctx.beginPath();
    ctx.moveTo(0, portrait ? h * 0.66 : h * 0.56);
    ctx.bezierCurveTo(w * 0.14, portrait ? h * 0.66 : h * 0.58, w * 0.28, rimY - 10 * unit, cx - w * 0.07, rimY);
    ctx.lineTo(cx + w * 0.07, rimY);
    ctx.bezierCurveTo(w * 0.72, rimY - 10 * unit, w * 0.86, portrait ? h * 0.66 : h * 0.58, w, portrait ? h * 0.66 : h * 0.56);
    ctx.stroke();
    // garniture du baquet, plus sombre, au ras du bas
    const pad = ctx.createLinearGradient(0, rimY, 0, h);
    pad.addColorStop(0, 'rgba(0,0,0,0)'); pad.addColorStop(1, 'rgba(0,0,0,.65)');
    ctx.fillStyle = pad; ctx.fillRect(0, rimY, w, h - rimY);

    // rétroviseurs sur les pontons
    const my = portrait ? h * 0.565 : h * 0.47, mw = portrait ? w * 0.16 : w * 0.08, mh = mw * 0.48;
    const mx = portrait ? 0.30 : 0.22;
    mirror(ctx, w * mx, my, mw, mh, [w * (mx + 0.03), my + mh * 1.6]);
    mirror(ctx, w * (1 - mx), my, mw, mh, [w * (1 - mx - 0.03), my + mh * 1.6]);

    // halo : la colonne devant les yeux et l'arceau qui passe au-dessus
    const haloW = (portrait ? 11 : 16) * unit;
    const hg = ctx.createLinearGradient(cx - haloW, 0, cx + haloW, 0);
    hg.addColorStop(0, '#08090b'); hg.addColorStop(0.5, '#23262c'); hg.addColorStop(1, '#08090b');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(cx - haloW * 0.35, rimY);
    ctx.lineTo(cx + haloW * 0.35, rimY);
    ctx.lineTo(cx + haloW * 0.6, h * 0.10);
    ctx.lineTo(cx - haloW * 0.6, h * 0.10);
    ctx.closePath(); ctx.fill();
    // arceau : une bande sombre en haut d'écran, qui plonge vers les côtés
    ctx.fillStyle = '#0b0c0f';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w, 0);
    ctx.lineTo(w, h * (portrait ? 0.20 : 0.30));
    ctx.bezierCurveTo(w * 0.80, h * 0.10, w * 0.62, h * 0.075, cx, h * 0.075);
    ctx.bezierCurveTo(w * 0.38, h * 0.075, w * 0.20, h * 0.10, 0, h * (portrait ? 0.20 : 0.30));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(200,210,225,.14)'; ctx.lineWidth = 2 * unit;
    ctx.beginPath();
    ctx.moveTo(w, h * (portrait ? 0.20 : 0.30));
    ctx.bezierCurveTo(w * 0.80, h * 0.10, w * 0.62, h * 0.075, cx, h * 0.075);
    ctx.bezierCurveTo(w * 0.38, h * 0.075, w * 0.20, h * 0.10, 0, h * (portrait ? 0.20 : 0.30));
    ctx.stroke();

    // volant, au premier plan, coupé par le bas de l'écran ; il suit le virage
    const wheelW = portrait ? w * 0.86 : w * 0.36;
    wheel(ctx, cx, portrait ? h * 0.90 : h * 0.86, wheelW, f.curve * 0.45, f);

    // flash de pétarade : un reflet chaud sur le carbone
    if (f.flash > 0.02) {
      ctx.fillStyle = `rgba(255,140,60,${0.10 * f.flash})`;
      ctx.fillRect(0, rimY, w, h - rimY);
    }
    ctx.restore();
  },
};
