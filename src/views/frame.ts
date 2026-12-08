// Ce qu'une vue reçoit à chaque image : la conduite, déjà calculée par la boucle principale.
export interface ViewFrame {
  /** régime affiché (celui qu'on entend), tr/min */
  rpm: number;
  idleRPM: number;
  redline: number;
  maxRPM: number;
  /** km/h */
  speed: number;
  /** rapport engagé, 0 = point mort */
  gear: number;
  throttle: number;
  brake: number;
  running: boolean;
  /** -1..1 : virage dessiné par la route (négatif à gauche) */
  curve: number;
  nitro: 'ready' | 'active' | 'cooldown';
  /** 0..1 : flash de pétarade */
  flash: number;
  engineName: string;
  /** secondes depuis la dernière image, et temps écoulé */
  dt: number;
  t: number;
}

/** Une vue du carrousel : rien (route seule), les compteurs, un habitacle, un affichage tête haute… */
export interface CockpitView {
  key: string;
  label: string;
  /** dessin par image sur la toile de surimpression ; absent pour les vues faites en HTML */
  draw?(ctx: CanvasRenderingContext2D, w: number, h: number, f: ViewFrame): void;
  /** habitacle en 3D (WebGL) ; `draw` reste le dessin de secours sans WebGL */
  scene3d?: 'f1' | 'gt';
  /** hauteur de l'œil au-dessus de la route pour cette vue, en mètres (1,8 par défaut) */
  eyeHeight?: number;
}

// --- petits outils de dessin communs ----------------------------------------------------

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Rectangle à coins arrondis (le chemin seulement). */
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Texte à chiffres tabulaires, centré, avec ombre portée pour se lire sur la route. */
export function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, opts: { weight?: number; align?: CanvasTextAlign; shadow?: boolean; font?: string } = {}) {
  ctx.save();
  ctx.font = `${opts.weight ?? 700} ${size}px ${opts.font ?? "'Barlow Condensed', 'Barlow', system-ui, sans-serif"}`;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'alphabetic';
  if (opts.shadow !== false) { ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = size * 0.18; ctx.shadowOffsetY = size * 0.04; }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Rangée de témoins de passage : vert, ambre, rouge, qui s'allument sur le dernier tiers. */
export function shiftLights(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, f: ViewFrame, count = 12, blink = true) {
  const span = f.redline - f.idleRPM;
  const lit = Math.round(clamp01((f.rpm - (f.idleRPM + span * 0.62)) / (span * 0.38)) * count);
  const over = f.rpm >= f.redline - 120;
  const off = over && blink && Math.floor(f.t * 10) % 2 === 0;
  const gap = w * 0.012, sw = (w - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    const on = i < lit && !off;
    const col = i < count * 0.5 ? [110, 220, 90] : i < count * 0.83 ? [255, 140, 60] : [255, 59, 59];
    ctx.save();
    if (on) { ctx.shadowColor = `rgba(${col},.9)`; ctx.shadowBlur = h * 1.4; }
    ctx.fillStyle = on ? `rgb(${col})` : 'rgba(255,255,255,.13)';
    roundRect(ctx, x + i * (sw + gap), y, sw, h, h * 0.35);
    ctx.fill();
    ctx.restore();
  }
}

/** Texte du rapport : N à l'arrêt, sinon le numéro. */
export const gearText = (f: ViewFrame) => (!f.running ? '–' : f.speed < 0.5 ? 'N' : String(f.gear));
