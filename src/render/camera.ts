// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { cameraState } from '../cockpit/state';

// ---------------------------------------------------------------------
// 4c. VISION VITESSE — route en perspective + particules, pour "voir" la vitesse
// ---------------------------------------------------------------------
export const visionCanvas = document.getElementById('visionCanvas');
export const visctx = visionCanvas.getContext('2d');
// toile plein écran, en arrière-plan de toute la page : sa résolution suit la fenêtre
// --- CAMÉRA ----------------------------------------------------------------------------
// Un seul modèle de perspective pour tout ce qui a une distance : tt = camNear / distance,
// tt valant 0 à l'horizon et 1 au bas de l'écran.
// Ce qui appartient au paysage et non à la route (le soleil, les silhouettes d'horizon) se
// place au contraire par rapport au cap monde : c'est la voiture qui tourne, pas le décor.
//
// La hauteur de caméra décide de l'impression de vitesse bien plus que la vitesse
// elle-même : au ras du sol le bitume s'écarte violemment sous le capot, en position haute
// il défile mollement. Dans une caméra sténopé à hauteur h et focale f, un point du sol à
// la distance d se projette en y = horizon + f·h/d, et la demi-chaussée (4 m) y mesure
// f·4/d pixels. En posant tt = (y-horizon)/(H-horizon), il vient :
//     demi-chaussée(tt) = 4·(H-horizon)·tt / h        — ne dépend que de la hauteur
//     camNear           = f·h / (H-horizon)
// La pente de la chaussée mesure donc directement la hauteur de caméra. L'ancienne valeur
// (0,48·W) correspondait à 4 m sur grand écran et 13 m sur téléphone : la vue d'un car.
// hauteur de l'œil : cameraState.eyeHeight (1,8 m hors habitacle) — c'est le réglage de l'impression de vitesse
const CAM_F_FRAC = 0.72;      // focale en fraction de largeur d'écran (champ ≈ 70°)
export const HORIZON = 0.28;         // position de l'horizon, en fraction de la hauteur d'écran
export const CAM_FOV = 70;           // degrés de paysage couverts par la largeur de l'écran
export let camNear = 6;              // mètres : distance du bas de l'écran (recalculé au redimensionnement)
export let roadSlope = 400;          // pixels de demi-chaussée par unité de tt

/** Focale en pixels. Hors habitacle, 0,72 × largeur (≈ 70° de champ). Dans un habitacle, un
 *  champ plus large (≈ 90° en paysage, ≈ 80° en hauteur sur téléphone), celui d'une caméra
 *  embarquée : sans lui on ne verrait que le volant. La scène 3D prend la même focale. */
export function focalPx(W, H){
  return cameraState.cockpit ? Math.max(0.5 * W, 0.596 * H) : CAM_F_FRAC * W;
}

export function updateCamera(){
  const W = visionCanvas.width, H = visionCanvas.height;
  const below = H - H * cameraState.horizonFrac;
  // En portrait, la hauteur voulue étalerait la chaussée sur près de dix largeurs d'écran
  // et il ne resterait que du bitume : on plafonne, quitte à relever un peu la caméra.
  // Dans un habitacle, le bas de l'écran est caché par la voiture : on garde la vraie
  // hauteur d'œil, sans plafond, pour que la route et la voiture 3D tombent d'accord.
  const low = cameraState.eyeHeight < 1.5;
  roadSlope = Math.min(4 * below / cameraState.eyeHeight, W * (low ? 12 : 1.9));
  camNear = focalPx(W, H) * 4 / roadSlope;
}
function resizeVisionCanvas(){
  visionCanvas.width = window.innerWidth;
  visionCanvas.height = window.innerHeight;
  updateCamera();
}
resizeVisionCanvas();
window.addEventListener('resize', resizeVisionCanvas);
const VISION_PARTICLES = 46;
export const visionParticles = Array.from({ length: VISION_PARTICLES }, () => ({
  angle: Math.random() * 2 - 1, // -1..1, position latérale relative au point de fuite
  z: Math.random(),             // 0 = au point de fuite (loin), 1 = au bord de l'écran (proche)
  sway: Math.random() * Math.PI * 2, // phase de balancement (flocons, poussière)
  size: Math.random(),               // dispersion des tailles
}));

// --- VITESSE DE DÉFILEMENT --------------------------------------------------------------
// Un écran couvre un champ de vision bien plus étroit qu'un pare-brise : à vitesse réelle,
// le défilement y paraît toujours trop lent. On l'amplifie donc d'un facteur constant, de
// sorte que 130 km/h donnent à voir ce que la version précédente ne montrait qu'à 240.
// Seul le défilement est concerné — compteurs, régime et rapports restent la vraie vitesse.
export const VISUAL_SPEED = 240 / 130;   // ≈ 1,85
export const visualMps = kmh => Math.max(0, kmh) / 3.6 * VISUAL_SPEED;
