// ---------------------------------------------------------------------
// 2. PHYSIQUE : vitesse <-> régime via rapports de boîte
// ---------------------------------------------------------------------
// rapports de boîte par défaut, utilisés par tout profil qui ne définit pas son propre
// profile.gearRatios — le nombre de rapports n'est plus limité à 8, il suit simplement
// la longueur du tableau (par défaut ou propre au profil)
export const DEFAULT_GEAR_RATIOS = [6.5, 4.1, 2.75, 2.05, 1.72, 1.46, 1.24, 1.05]; // resserrés : les 6 premiers rapports s'enchainent avant 130 km/h, 7e/8e ajoutés au-delà avec le même écart pour repousser le rupteur
// Calage d'origine, restauré à la demande : on tire chaque rapport jusqu'aux abords de la
// zone rouge avant de monter, et on ne rétrograde que quand le régime est vraiment retombé.
// Le registre « arcade » essayé entre-temps (montée à 60 % de la plage, rétrogradation à
// 30/45 %) multipliait les passages de vitesse, mais chaque changement se jouait au milieu
// du compte-tours, sur un écart de régime trop petit pour s'entendre — d'où des
// rétrogradations devenues discrètes. Les seuils restent exprimés en fractions de la plage
// ralenti-zone rouge (et non en RPM figés) pour rester réglables à l'atelier, mais leurs
// valeurs par défaut reproduisent l'ancien comportement : 0,97 de la plage vaut à peu près
// l'ancien « zone rouge moins 150 tr/min », quel que soit le moteur.
export const SHIFT_UP_FRAC_DEFAULT = 0.97;         // passage au rapport supérieur, en % de la plage
export const SHIFT_DOWN_COAST_DEFAULT = 0.24;      // rétrogradation pied levé
export const SHIFT_DOWN_BRAKE_DEFAULT = 0.42;      // rétrogradation au frein (frein moteur plus franc)
const FINAL_DRIVE = 3.9;
const WHEEL_FACTOR = 0.1131; // speed(km/h) = wheelRPM * WHEEL_FACTOR

/** Régime moteur pour une vitesse donnée sur un rapport (1 = premier). */
export function engineRPMForSpeed(speedKmh: number, gear: number, ratios: readonly number[]): number {
  const ratio = ratios[gear-1];
  const wheelRPM = speedKmh / WHEEL_FACTOR;
  return wheelRPM * ratio * FINAL_DRIVE;
}
/** Vitesse obtenue à un régime donné sur un rapport (1 = premier). */
export function speedForEngineRPM(rpm: number, gear: number, ratios: readonly number[]): number {
  const ratio = ratios[gear-1];
  const wheelRPM = rpm / (ratio * FINAL_DRIVE);
  return wheelRPM * WHEEL_FACTOR;
}
