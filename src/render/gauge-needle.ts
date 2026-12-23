// Mécanique d'une aiguille de compteur : calcul pur, sans DOM.
//
// Une vraie aiguille a une masse et un ressort : elle rattrape la valeur au lieu de la suivre,
// la dépasse d'un cheveu, et rebondit quand elle retombe sur sa butée. Les positions sont en
// fraction de la course (0 = butée basse, 1 = fond d'échelle).

export interface NeedleSpec {
  /** pulsation propre en rad/s : plus elle est haute, plus l'aiguille est vive */
  omega: number;
  /** amortissement : 1 = aucun dépassement */
  zeta: number;
}
export interface Needle { pos: number; vel: number; }

/** Compte-tours : vif, il doit montrer les coups de gaz et le rebond du rupteur. */
export const TACH_NEEDLE: NeedleSpec = { omega: 34, zeta: 0.72 };
/** Tachymètre : plus lourd, il lisse les relevés GPS. */
export const SPEED_NEEDLE: NeedleSpec = { omega: 15, zeta: 0.88 };

const STOP_HIGH = 1.012;          // la butée haute est juste après la dernière graduation
const BOUNCE = 0.28;              // part de vitesse rendue par une butée
const SUBSTEP = 1 / 240;

export function stepNeedle(n: Needle, target: number, dt: number, spec: NeedleSpec): void {
  const goal = Math.max(0, Math.min(1, target));
  const steps = Math.max(1, Math.ceil(dt / SUBSTEP)), h = dt / steps;
  for (let i = 0; i < steps; i++) {
    n.vel += (spec.omega * spec.omega * (goal - n.pos) - 2 * spec.zeta * spec.omega * n.vel) * h;
    n.pos += n.vel * h;
    if (n.pos < 0) { n.pos = 0; n.vel = Math.abs(n.vel) * BOUNCE; }
    if (n.pos > STOP_HIGH) { n.pos = STOP_HIGH; n.vel = -Math.abs(n.vel) * BOUNCE; }
  }
}

/** Durée du balayage à la mise du contact, en secondes. */
export const SWEEP_S = 1.25;

/** Position demandée par le balayage, `t` secondes après le contact ; null une fois terminé. */
export function sweepTarget(t: number): number | null {
  if (t < 0 || t >= SWEEP_S) return null;
  const up = 0.55, x = t / SWEEP_S;
  const k = x < up ? x / up : 1 - (x - up) / (1 - up);
  return k * k * (3 - 2 * k);
}
