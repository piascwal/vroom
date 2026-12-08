// Vue « HUD course » : la grappe de l'ancien prototype de cadran « HUD Forza »,
// posée en bas à droite sur la route, sans cartouche ni lunette : arc de compte-tours avec sa
// zone rouge, témoins de passage au-dessus, rapport au centre, vitesse dessous.
import { type CockpitView, clamp01, gearText, label, shiftLights } from './frame';

const SWEEP = 240, A0 = 150; // degrés : l'arc s'ouvre vers le bas

export const raceHudView: CockpitView = {
  key: 'hud',
  label: 'HUD course',
  draw(ctx, w, h, f) {
    const portrait = h > w;
    // même emprise que le prototype : un quart de largeur en paysage, 62 % en portrait
    const size = portrait ? w * 0.62 : Math.min(w * 0.25, 235 * (w / 1100));
    const s = size / 220;                                  // le prototype est dessiné sur 220 unités
    const ox = portrait ? w - w * 0.05 - size : w - w * 0.035 - size;
    const oy = portrait ? h - h * 0.11 - 230 * s : h - h * 0.06 - 230 * s;
    const cx = ox + 110 * s, cy = oy + 30 * s + 110 * s, R = 90 * s;
    const maxDisp = Math.ceil(f.maxRPM / 500) * 500;
    const pt = (a: number, r: number) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];

    // assombrissement radial derrière la grappe : la seule chose qui la sépare de la route
    const rg = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.6);
    rg.addColorStop(0, 'rgba(4,6,10,.55)');
    rg.addColorStop(1, 'rgba(4,6,10,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(cx - R * 1.7, cy - R * 1.7, R * 3.4, R * 3.4);

    shiftLights(ctx, cx - 95 * s, oy, 190 * s, 4 * s, f, 12);

    ctx.save();
    ctx.lineCap = 'round';
    // arc de fond
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = 9 * s;
    ctx.beginPath(); ctx.arc(cx, cy, R, A0 * Math.PI / 180, (A0 + SWEEP) * Math.PI / 180); ctx.stroke();
    // valeur
    const hot = f.rpm >= f.redline - 250 && f.running;
    const fr = clamp01(f.rpm / maxDisp);
    if (fr > 0.002) {
      ctx.strokeStyle = hot ? '#ff3b3b' : '#ff8c3c';
      ctx.shadowColor = hot ? 'rgba(255,59,59,.75)' : 'rgba(255,140,60,.6)';
      ctx.shadowBlur = (hot ? 8 : 5) * s;
      ctx.beginPath(); ctx.arc(cx, cy, R, A0 * Math.PI / 180, (A0 + SWEEP * fr) * Math.PI / 180); ctx.stroke();
    }
    ctx.restore();
    // graduations tous les 500 tr/min, majeures tous les 1 000
    ctx.save();
    ctx.strokeStyle = 'rgba(244,247,250,.7)';
    for (let rv = 0; rv <= maxDisp; rv += 500) {
      const major = rv % 1000 === 0;
      const a = A0 + (rv / maxDisp) * SWEEP;
      const [x1, y1] = pt(a, (major ? 72 : 77) * s), [x2, y2] = pt(a, 81 * s);
      ctx.lineWidth = (major ? 2 : 1) * s;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    // zone rouge : un arc fin à l'extérieur
    ctx.strokeStyle = 'rgba(255,59,59,.85)';
    ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.arc(cx, cy, 101 * s, (A0 + (f.redline / maxDisp) * SWEEP) * Math.PI / 180, (A0 + SWEEP) * Math.PI / 180); ctx.stroke();
    ctx.restore();

    label(ctx, gearText(f), cx, cy + 14 * s, 64 * s, hot ? '#ff3b3b' : '#f4f7fa');
    label(ctx, String(Math.round(f.speed)), cx - 8 * s, cy + 46 * s, 24 * s, '#f4f7fa');
    label(ctx, 'KM/H', cx + 22 * s, cy + 46 * s, 9 * s, 'rgba(244,247,250,.6)', { align: 'left', weight: 600 });
    label(ctx, (Math.round(f.rpm / 10) * 10).toLocaleString('fr-FR'), cx + 70 * s, cy + 86 * s, 14 * s, 'rgba(244,247,250,.85)', { align: 'right' });
    label(ctx, 'TR/MIN', cx + 74 * s, cy + 86 * s, 8 * s, 'rgba(244,247,250,.5)', { align: 'left', weight: 600 });
    label(ctx, f.engineName.toUpperCase(), cx + 102 * s, cy + 104 * s, 8 * s, 'rgba(244,247,250,.4)', { align: 'right', weight: 600 });
  },
};
