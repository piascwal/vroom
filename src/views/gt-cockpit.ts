// Vue « Voiture de course » : à la place du pilote d'une GT fermée. On regarde la route à
// travers le pare-brise : le pavillon et l'arceau en haut, les montants inclinés sur les
// côtés, le rétroviseur intérieur, la planche de bord mate avec son tableau numérique, et le
// volant rond au premier plan, qui suit les virages. La route est celle de la scène en cours.
import { type CockpitView, type ViewFrame, clamp01, gearText, label, roundRect, shiftLights } from './frame';

/** Tube d'arceau : un trait épais avec un reflet clair sur le dessus. */
function tube(ctx: CanvasRenderingContext2D, pts: [number, number][], width: number, color = '#c9cdd3') {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]); };
  ctx.strokeStyle = '#08090b'; ctx.lineWidth = width * 1.25; path(); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = width; path(); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = width * 0.45; ctx.translate(0, width * 0.22); path(); ctx.stroke();
  ctx.translate(0, -width * 0.44);
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = width * 0.18; path(); ctx.stroke();
  ctx.restore();
}

/** Volant rond à trois branches, méplat en bas, centré en (cx, cy), rayon r. */
function wheel(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, angle: number, f: ViewFrame) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = r * 0.12; ctx.shadowOffsetY = r * 0.05;
  // jante : un anneau en alcantara, avec un méplat en bas
  const rim = r * 0.13;
  ctx.lineWidth = rim; ctx.strokeStyle = '#17191d';
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI * 0.62, Math.PI * 2.38);
  ctx.closePath();
  ctx.stroke();
  ctx.shadowColor = 'transparent';
  // reflet sur le haut de la jante, et repère de centre en haut
  ctx.strokeStyle = 'rgba(200,210,225,.12)'; ctx.lineWidth = rim * 0.25;
  ctx.beginPath(); ctx.arc(0, 0, r + rim * 0.2, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = rim * 1.02;
  ctx.beginPath(); ctx.arc(0, 0, r, Math.PI * 1.47, Math.PI * 1.53); ctx.stroke();
  // trois branches et moyeu
  ctx.fillStyle = '#202328';
  for (const a of [Math.PI, 0]) {
    ctx.save(); ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(r * 0.2, -r * 0.16); ctx.lineTo(r * 0.95, -r * 0.12); ctx.lineTo(r * 0.95, r * 0.14); ctx.lineTo(r * 0.2, r * 0.22);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(-r * 0.14, r * 0.2); ctx.lineTo(r * 0.14, r * 0.2); ctx.lineTo(r * 0.09, r * 0.95); ctx.lineTo(-r * 0.09, r * 0.95);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#16181c';
  roundRect(ctx, -r * 0.3, -r * 0.24, r * 0.6, r * 0.48, r * 0.1); ctx.fill();
  // boutons sur les branches
  const btn: [number, number, string][] = [[-0.55, -0.02, '#d8342f'], [-0.75, 0.02, '#2fb5c8'], [0.55, -0.02, '#f2c230'], [0.75, 0.02, '#e8e2d2']];
  for (const [bx, by, c] of btn) {
    ctx.fillStyle = '#0b0c0f'; ctx.beginPath(); ctx.arc(bx * r, by * r, r * 0.065, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(bx * r, by * r, r * 0.042, 0, Math.PI * 2); ctx.fill();
  }
  // nitro au centre du moyeu
  ctx.fillStyle = f.nitro === 'active' ? '#8b6bff' : f.nitro === 'ready' ? '#2ecc71' : '#4a1414';
  roundRect(ctx, -r * 0.12, -r * 0.06, r * 0.24, r * 0.12, r * 0.04); ctx.fill();
  ctx.restore();
}

/** Tableau de bord numérique, derrière le volant. */
function dash(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, f: ViewFrame) {
  ctx.save();
  ctx.fillStyle = '#05070a';
  roundRect(ctx, x, y, w, h, h * 0.08); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.stroke();
  shiftLights(ctx, x + w * 0.06, y + h * 0.08, w * 0.88, h * 0.07, f, 10);
  // barre de régime en escalier
  const bars = 24, bx = x + w * 0.06, bw = w * 0.88, by = y + h * 0.24, bh = h * 0.13;
  const frac = clamp01(f.rpm / f.maxRPM), red = f.redline / f.maxRPM;
  for (let i = 0; i < bars; i++) {
    const p = (i + 1) / bars;
    const on = p <= frac + 1e-6;
    ctx.fillStyle = on ? (p > red ? '#ff3b3b' : p > red * 0.85 ? '#ff8c3c' : '#5eead4') : 'rgba(255,255,255,.08)';
    const hh = bh * (0.45 + 0.55 * p);
    ctx.fillRect(bx + (i / bars) * bw, by + bh - hh, bw / bars - Math.max(1, w * 0.004), hh);
  }
  const hot = f.rpm >= f.redline - 250 && f.running;
  label(ctx, gearText(f), x + w * 0.5, y + h * 0.86, h * 0.48, hot ? '#ff3b3b' : '#f4f7fa', { shadow: false });
  label(ctx, String(Math.round(f.speed)), x + w * 0.2, y + h * 0.72, h * 0.24, '#f4f7fa', { shadow: false });
  label(ctx, 'KM/H', x + w * 0.2, y + h * 0.88, h * 0.09, 'rgba(244,247,250,.5)', { shadow: false, weight: 600 });
  label(ctx, String(Math.round(f.rpm / 100) * 100), x + w * 0.8, y + h * 0.72, h * 0.2, '#ff8c3c', { shadow: false });
  label(ctx, 'TR/MIN', x + w * 0.8, y + h * 0.88, h * 0.09, 'rgba(244,247,250,.5)', { shadow: false, weight: 600 });
  ctx.restore();
}

export const gtCockpitView: CockpitView = {
  key: 'gt',
  label: 'Voiture de course',
  scene3d: 'gt',
  eyeHeight: 1.05,
  draw(ctx, w, h, f) {
    const portrait = h > w;
    const unit = portrait ? w / 390 : w / 1600;
    // une GT est plus raide et plus lourde qu'une monoplace : vibrations plus sèches
    const shake = f.running ? (0.5 + clamp01(f.speed / 250) * 1.3) * unit : 0;
    const sx = Math.sin(f.t * 61) * shake, sy = Math.sin(f.t * 83 + 2) * shake * 1.2;
    ctx.save();
    ctx.translate(sx, sy);
    const cx = w / 2;

    // --- pavillon : bande sombre en haut, bord intérieur légèrement cintré
    const roofY = portrait ? h * 0.10 : h * 0.13;
    ctx.fillStyle = '#0c0d10';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, roofY * 1.3);
    ctx.quadraticCurveTo(cx, roofY * 0.8, 0, roofY * 1.3);
    ctx.closePath(); ctx.fill();

    // --- planche de bord : un bandeau mat qui monte vers le centre (casquette du tableau)
    const dashY = portrait ? h * 0.60 : h * 0.62;
    const dg = ctx.createLinearGradient(0, dashY - 30 * unit, 0, h);
    dg.addColorStop(0, '#1d2026'); dg.addColorStop(0.15, '#121418'); dg.addColorStop(1, '#060709');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.moveTo(0, dashY + 20 * unit);
    ctx.quadraticCurveTo(w * 0.25, dashY, cx - w * (portrait ? 0.30 : 0.16), dashY - 4 * unit);
    ctx.quadraticCurveTo(cx, dashY - (portrait ? 46 : 56) * unit, cx + w * (portrait ? 0.30 : 0.16), dashY - 4 * unit);
    ctx.quadraticCurveTo(w * 0.75, dashY, w, dashY + 20 * unit);
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
    // reflet de la planche dans le bas du pare-brise
    const refl = ctx.createLinearGradient(0, dashY - 70 * unit, 0, dashY);
    refl.addColorStop(0, 'rgba(120,135,155,0)'); refl.addColorStop(1, 'rgba(120,135,155,.07)');
    ctx.fillStyle = refl; ctx.fillRect(0, dashY - 70 * unit, w, 70 * unit);
    // arête éclairée de la planche
    ctx.strokeStyle = 'rgba(200,210,225,.14)'; ctx.lineWidth = 1.5 * unit;
    ctx.beginPath();
    ctx.moveTo(0, dashY + 20 * unit);
    ctx.quadraticCurveTo(w * 0.25, dashY, cx - w * (portrait ? 0.30 : 0.16), dashY - 4 * unit);
    ctx.quadraticCurveTo(cx, dashY - (portrait ? 46 : 56) * unit, cx + w * (portrait ? 0.30 : 0.16), dashY - 4 * unit);
    ctx.quadraticCurveTo(w * 0.75, dashY, w, dashY + 20 * unit);
    ctx.stroke();

    // --- montants de pare-brise : deux larges bandes inclinées
    const aTop = portrait ? w * 0.04 : w * 0.15, aBot = portrait ? -w * 0.04 : w * 0.0, aW = (portrait ? 40 : 96) * unit;
    for (const sd of [-1, 1]) {
      const xt = sd < 0 ? aTop : w - aTop, xb = sd < 0 ? aBot : w - aBot;
      const g = ctx.createLinearGradient(xb, 0, xb + sd * aW, 0);
      g.addColorStop(0, '#08090b'); g.addColorStop(1, '#14161a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sd < 0 ? 0 : w, 0);
      ctx.lineTo(xt + sd * aW * 0.6, 0);
      ctx.lineTo(xt + sd * aW * 0.6, roofY * 1.1);
      ctx.lineTo(xb + sd * aW, dashY + 30 * unit);
      ctx.lineTo(sd < 0 ? 0 : w, dashY + 30 * unit);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(200,210,225,.10)'; ctx.lineWidth = 1.5 * unit;
      ctx.beginPath(); ctx.moveTo(xt + sd * aW * 0.6, roofY * 1.1); ctx.lineTo(xb + sd * aW, dashY + 30 * unit); ctx.stroke();
    }

    // --- arceau : tubes le long des montants et barre transversale sous le pavillon
    const tw = (portrait ? 9 : 13) * unit;
    for (const sd of [-1, 1]) {
      const xt = sd < 0 ? aTop + aW * 0.9 : w - aTop - aW * 0.9;
      const xb = sd < 0 ? aBot + aW * 1.35 : w - aBot - aW * 1.35;
      tube(ctx, [[xt, roofY * 0.95], [xb, dashY + 40 * unit]], tw, '#5a6069');
    }
    tube(ctx, [[aTop + aW * 0.9, roofY * 0.95], [w - aTop - aW * 0.9, roofY * 0.95]], tw, '#5a6069');

    // --- rétroviseur intérieur
    const mw = portrait ? w * 0.30 : w * 0.13, mh = mw * 0.26, my = roofY * 1.15;
    ctx.fillStyle = '#121418';
    ctx.fillRect(cx - 3 * unit, roofY * 0.8, 6 * unit, my - roofY * 0.8);
    roundRect(ctx, cx - mw / 2, my, mw, mh, mh * 0.3); ctx.fill();
    const mg = ctx.createLinearGradient(0, my, 0, my + mh);
    mg.addColorStop(0, '#59677a'); mg.addColorStop(0.5, '#2a313c'); mg.addColorStop(0.55, '#16191e'); mg.addColorStop(1, '#0b0c0f');
    ctx.fillStyle = mg;
    roundRect(ctx, cx - mw * 0.46, my + mh * 0.12, mw * 0.92, mh * 0.76, mh * 0.2); ctx.fill();

    // --- tableau numérique dans la casquette, derrière le volant
    const dw = portrait ? w * 0.52 : w * 0.20, dh = dw * 0.42;
    const dashTop = dashY - h * 0.01;
    dash(ctx, cx - dw / 2, dashTop, dw, dh, f);

    // --- volant au premier plan, coupé par le bas de l'écran ; il suit le virage
    const r = portrait ? w * 0.36 : h * 0.22;
    wheel(ctx, cx, dashTop + dh + h * 0.008 + r, r, f.curve * 0.5, f);

    // flash de pétarade : un reflet chaud sur la planche
    if (f.flash > 0.02) {
      ctx.fillStyle = `rgba(255,140,60,${0.08 * f.flash})`;
      ctx.fillRect(0, dashY, w, h - dashY);
    }
    ctx.restore();
  },
};
