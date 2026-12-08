// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { geoState, headingState } from '../cockpit/state';
import { applyHeadingSample } from './heading';
import { bearingBetween, metresBetween } from './geo-math';

// vitesse réelle issue de la géolocalisation navigateur, utilisée quand debugMode est faux
let geoWatchId = null;
geoState.gpsSpeedKmh = null;      // dernière vitesse GPS connue (km/h), null si indisponible
geoState.smoothedGpsSpeed = 0;    // vitesse lissée injectée dans physics.speed
geoState.prevSpeedForAccel = 0;   // pour déduire une accélération/freinage "virtuels" du delta de vitesse réelle

// ---------------------------------------------------------------------
// 5. UI / INPUT
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// 4b. GÉOLOCALISATION — vitesse réelle quand le mode débug est désactivé
// ---------------------------------------------------------------------
export function startGeoWatch(){
  if(geoWatchId != null) return;
  if(!('geolocation' in navigator)) return;
  geoWatchId = navigator.geolocation.watchPosition(
    pos => {
      const spd = pos.coords.speed; // m/s, peut être null selon le capteur
      geoState.gpsSpeedKmh = (spd == null || Number.isNaN(spd)) ? null : Math.max(0, spd * 3.6);
      const c = pos.coords;
      const moving = spd == null || spd > 1.2;
      const moved = headingState.lastFixLat == null ? 0 : metresBetween(headingState.lastFixLat, headingState.lastFixLon, c.latitude, c.longitude);
      // cap : seulement exploitable en mouvement, sinon le GPS le renvoie nul ou erratique
      if(moving && c.heading != null && !Number.isNaN(c.heading)){
        applyHeadingSample(c.heading, pos.timestamp, 'gps');
      } else if(moving && headingState.lastFixLat != null && moved > 4){
        // repli : le cap se déduit du trajet entre deux points, dès que le déplacement
        // dépasse le bruit du GPS (sinon on lirait une direction au hasard à l'arrêt)
        applyHeadingSample(bearingBetween(headingState.lastFixLat, headingState.lastFixLon, c.latitude, c.longitude), pos.timestamp, 'trajet');
      }
      // le point de référence suit toujours le trajet, y compris quand le cap vient du GPS :
      // si celui-ci vient à manquer, le repli doit repartir d'un point récent
      if(headingState.lastFixLat == null || moved > 4){ headingState.lastFixLat = c.latitude; headingState.lastFixLon = c.longitude; }
    },
    () => { geoState.gpsSpeedKmh = null; },
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
  );
}

// à l'arrêt du suivi, on oublie le cap : mieux vaut afficher « aucun » qu'une valeur figée
function resetHeading(){
  headingState.lastHeadingDeg = null; headingState.lastHeadingSample = 0;
  headingState.headingTargetDeg = null; headingState.headingFollowed = null;
  headingState.headingRate = 0; headingState.headingSource = null; headingState.lastFixLat = null; headingState.lastFixLon = null;
}

export function stopGeoWatch(){
  if(geoWatchId != null){
    navigator.geolocation.clearWatch(geoWatchId);
    geoWatchId = null;
  }
  geoState.gpsSpeedKmh = null;
  resetHeading();
}
