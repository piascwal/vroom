// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { debugState, geoState } from '../cockpit/state';
import { physics } from '../engine/transmission';
import { startGeoWatch, stopGeoWatch } from '../gps/geo';

// débug (pédales manuelles) vs réel (vitesse GPS navigateur) — toujours désactivé au
// chargement, jamais mémorisé d'une visite à l'autre (sécurité : on ne veut jamais
// démarrer en pédales simulées sans un choix explicite de l'utilisateur ce jour-là)
debugState.debugMode = false;

// ---------------------------------------------------------------------
// 5b. BASCULE MODE DÉBUG
// ---------------------------------------------------------------------
const debugToggle = document.getElementById('debugToggle');
const debugPanel = document.getElementById('debugPanel');

function applyDebugUI(){
  debugToggle.classList.toggle('on', debugState.debugMode);
  // sert au verrouillage du défilement : la page ne défile qu'en mode débug (voir le CSS)
  document.body.classList.toggle('debug-on', debugState.debugMode);
  debugPanel.hidden = !debugState.debugMode;
  if(debugState.debugMode){
    stopGeoWatch();
    physics.throttle = 0; physics.brake = 0;
  } else {
    geoState.smoothedGpsSpeed = physics.speed;
    geoState.prevSpeedForAccel = physics.speed;
    if(physics.running) startGeoWatch();
  }
}

// Branchements exécutés une fois tous les modules chargés (appelé par main.ts).
export function initDebugToggle(){
  debugToggle.addEventListener('click', () => {
    debugState.debugMode = !debugState.debugMode;
    applyDebugUI();
  });

  applyDebugUI();
}
