// Vue « Numérique » : vitesse, rapport et régime en chiffres, rien d'autre. La route occupe
// tout l'écran ; les chiffres tiennent dans une bande basse discrète, assombrie juste ce qu'il
// faut pour se lire.
import { type CockpitView, clamp01, gearText, label, shiftLights } from './frame';

export const digitalView: CockpitView = {
  key: 'numerique',
  label: 'Numérique',
  draw(ctx, w, h, f) {
    const portrait = h > w;
    const unit = portrait ? w / 390 : Math.min(w / 1600, h / 900) * 1.6;
    const cy = h - (portrait ? 150 : 92) * unit;

    // voile bas, pour que les chiffres se détachent sans cartouche
    const g = ctx.createLinearGradient(0, cy - 110 * unit, 0, h);
    g.addColorStop(0, 'rgba(4,6,10,0)');
    g.addColorStop(1, 'rgba(4,6,10,.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, cy - 110 * unit, w, h - cy + 110 * unit);

    const cx = w / 2;
    // vitesse, grande, au centre
    label(ctx, String(Math.round(f.speed)), cx, cy, 74 * unit, '#f4f7fa');
    label(ctx, 'KM/H', cx, cy + 20 * unit, 12 * unit, 'rgba(244,247,250,.6)', { weight: 600 });
    // rapport à gauche, régime à droite
    const side = (portrait ? 118 : 170) * unit;
    const hot = f.rpm >= f.redline - 250 && f.running;
    label(ctx, gearText(f), cx - side, cy - 6 * unit, 44 * unit, hot ? '#ff3b3b' : '#5eead4');
    label(ctx, 'RAPPORT', cx - side, cy + 20 * unit, 10 * unit, 'rgba(244,247,250,.5)', { weight: 600 });
    label(ctx, (Math.round(f.rpm / 10) * 10).toLocaleString('fr-FR'), cx + side, cy - 6 * unit, 30 * unit, hot ? '#ff3b3b' : '#ff8c3c');
    label(ctx, 'TR/MIN', cx + side, cy + 20 * unit, 10 * unit, 'rgba(244,247,250,.5)', { weight: 600 });
    // fine jauge de régime sous les chiffres
    const bw = (portrait ? 300 : 420) * unit, by = cy + 36 * unit, bh = 3 * unit;
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.fillRect(cx - bw / 2, by, bw, bh);
    const fr = clamp01(f.rpm / f.maxRPM);
    ctx.fillStyle = hot ? '#ff3b3b' : '#ff8c3c';
    ctx.fillRect(cx - bw / 2, by, bw * fr, bh);
    shiftLights(ctx, cx - bw / 2, cy - 92 * unit, bw, 4 * unit, f, 16);
  },
};
