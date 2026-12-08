// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { headingState } from '../cockpit/state';

// --- VIRAGES ---------------------------------------------------------------------------
// En mode réel, la courbure vient du cap : `pos.coords.heading` du GPS, complété par la
// boussole du téléphone quand elle est disponible. Ce n'est pas le cap lui-même qui compte
// mais sa vitesse de rotation — tourner de 20°/s, c'est un virage franc. En mode débug
// (pédales), faute de cap réel, on génère une route qui serpente d'elle-même.
export const CURVE_FULL_RATE = 22;   // deg/s au-delà desquels le virage est dessiné à fond
headingState.headingRate = 0;          // vitesse de rotation du cap, déduite chaque image du suivi lissé
headingState.lastHeadingDeg = null;
headingState.lastHeadingSample = 0;   // pour l'affichage brut (0..360°)
// Accumulateur continu (jamais de saut 359°→0°) et cap réellement suivi par la caméra,
// lissé image par image plutôt que recalculé à chaque relevé GPS. La fréquence des relevés
// watchPosition est très irrégulière selon navigateur/appareil (parfois plusieurs par
// seconde, parfois un toutes les 5-10 s sur un système qui économise la batterie) : asservir
// la courbure à un delta calculé ENTRE DEUX RELEVÉS la rendait fragile à ce rythme — le cap
// affiché changeait bien (lastHeadingDeg suit chaque relevé) mais la vitesse de rotation
// retombait à zéro avant d'avoir pu produire un virage visible. Le cap suivi progresse
// maintenant à chaque image, à une vitesse plafonnée, vers le dernier cap connu : la
// courbure ne dépend plus du rythme auquel le navigateur livre ses positions.
headingState.headingTargetDeg = null;
headingState.headingFollowed = null;
headingState.headingSource = null;     // 'gps' | 'trajet' | 'boussole' — d'où vient le cap, affiché en mode réel
headingState.lastFixLat = null;
headingState.lastFixLon = null;
headingState.roadCurve = 0;            // -1..1 lissé : ce qui est réellement dessiné
headingState.simCurve = 0;
headingState.simCurveTarget = 0;
headingState.simCurveTimer = 0;

export function applyHeadingSample(deg, tMs, source){
  if(deg == null || Number.isNaN(deg)) return;
  if(source) headingState.headingSource = source;
  if(headingState.headingTargetDeg == null){
    headingState.headingTargetDeg = deg;
    headingState.headingFollowed = deg;
  } else {
    let d = deg - (((headingState.headingTargetDeg % 360) + 360) % 360);
    while(d > 180) d -= 360;   // on repasse par le plus court chemin (359° -> 1° = +2°)
    while(d < -180) d += 360;
    headingState.headingTargetDeg += d;    // accumulateur continu, jamais de saut 359°→0°
  }
  headingState.lastHeadingDeg = deg;
  headingState.lastHeadingSample = tMs || Date.now();
}

function onDeviceHeading(e){
  // iOS expose un cap boussole direct ; ailleurs, alpha est un cap absolu compté à l'envers
  const compass = e.webkitCompassHeading;
  // la boussole ne sert que de dernier recours : le GPS et le trajet sont plus fiables en voiture
  if(headingState.headingSource === 'gps' || headingState.headingSource === 'trajet') return;
  if(compass != null && !Number.isNaN(compass)){ applyHeadingSample(compass, Date.now(), 'boussole'); return; }
  if(e.absolute && e.alpha != null) applyHeadingSample((360 - e.alpha) % 360, Date.now(), 'boussole');
}

let compassBound = false;
export function startCompass(){
  if(compassBound || typeof window.DeviceOrientationEvent === 'undefined') return;
  const bind = () => {
    window.addEventListener('deviceorientationabsolute', onDeviceHeading);
    window.addEventListener('deviceorientation', onDeviceHeading);
    compassBound = true;
  };
  // iOS exige une autorisation, demandée depuis un geste utilisateur (le bouton Démarrer)
  if(typeof DeviceOrientationEvent.requestPermission === 'function'){
    DeviceOrientationEvent.requestPermission().then(r => { if(r === 'granted') bind(); }).catch(() => {});
  } else {
    bind();
  }
}

// --- TRAFIC ----------------------------------------------------------------------------
// Des véhicules plus lents apparaissent devant, se rapprochent à la différence de vitesse
// réelle et finissent par sortir de l'écran quand on les double.
headingState.worldHeading = 0;         // cap cumulé, en degrés
headingState.sunBearing = null;        // azimut du soleil, fixé une fois pour toutes à la scène
