// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { cameraState, headingState, panoState, sceneState, spriteState, synthState } from '../cockpit/state';
import { drive } from '../cockpit/drive-state';
import { ENGINES } from '../engine/profiles';
import { physics } from '../engine/transmission';
import { HORIZON, updateCamera, visionCanvas } from '../render/camera';
import { SCENES } from '../render/scenes';
import { farProps, roadProps } from '../render/scenery';
import { asteroids, bakeAsteroids, spaceBodies, startPlanetBaking } from '../render/space';
import { traffic } from '../render/traffic';
import { actionTile, closePicker, initPicker, markSelected, sceneTile } from './picker';
import { LAST_ENGINE_STORE, renderEngineList, selectEngine } from '../engine/user-engines';

export const engineDropdown = document.getElementById('engineDropdown');
export const engineBtnLabel = document.getElementById('engineBtnLabel');
const sceneBtnLabel = document.getElementById('sceneBtnLabel');

export const rupteurBtn = document.getElementById('rupteurBtn');
export const antilagBtn = document.getElementById('antilagBtn');
export const nitroBtn = document.getElementById('nitroBtn');
export const powerBtn = document.getElementById('powerBtn');
export const gearVal = document.getElementById('gearVal');
export const spdStat = document.getElementById('spdStat');
export const rpmStat = document.getElementById('rpmStat');
export const pedalGas = document.getElementById('pedalGas');
export const pedalBrake = document.getElementById('pedalBrake');
export const capReadout = document.getElementById('capReadout');
export const capVal = document.getElementById('capVal');
export const fillGas = document.getElementById('fillGas');
export const fillBrake = document.getElementById('fillBrake');
const cruiseBtn = document.getElementById('cruiseBtn');

// --- choix du paysage : indépendant du moteur -----------------------------------------
const sceneDropdown = document.getElementById('sceneDropdown');

function selectScene(key){
  sceneState.currentSceneKey = key;
  cameraState.horizonFrac = SCENES[key].horizon || HORIZON;
  // Le canevas est dimensionné en pixels CSS ; sur un écran dense, le navigateur l'agrandit
  // en lissant, ce qui étalait chaque bord de bloc en dégradé flou. Pour le monde en blocs, on
  // lui demande d'agrandir au plus proche voisin : des carrés nets, quelle que soit la densité.
  visionCanvas.style.imageRendering = SCENES[key].pixelate ? 'pixelated' : '';
  if(SCENES[key].pixelate && visionCanvas.style.imageRendering !== 'pixelated') visionCanvas.style.imageRendering = 'crisp-edges';
  if(SCENES[key].deepSpace){
    startPlanetBaking();
    bakeAsteroids();
    spaceBodies.forEach(b => { b.key = null; });
    asteroids.forEach(a => { a.v = -1; });
  }
  updateCamera();
  panoState.panoCache = { key: null, cv: null, span: 0 };
  spriteState.decorCache = { key: null, pts: null }; // la silhouette d'horizon change avec la scène
  roadProps.forEach(pr => { pr.kind = null; }); // les arbres d'un désert n'ont rien à y faire
  farProps.forEach(pr => { pr.kind = null; });
  traffic.length = 0;   // on ne double pas un camion sur une piste spatiale
  headingState.sunBearing = null;                            // le soleil se refixe au cap courant
  markSelected('scene', key);
  sceneBtnLabel.textContent = SCENES[key].name;
  closePicker();
  try{ localStorage.setItem('vroomScene', key); }catch(e){}
}
// ambiance sonore (roulement, vent, pluie, tonnerre) : dans une vraie voiture, la route et
// l'air font déjà ce bruit-là — on doit pouvoir ne garder que le moteur
const ambience = actionTile('Ambiance sonore', () => {
  synthState.ambienceOn = !synthState.ambienceOn;
  paintAmbience();
  try{ localStorage.setItem('vroomAmbience', synthState.ambienceOn ? '1' : '0'); }catch(e){}
});
ambience.main.insertAdjacentHTML('beforeend', '<span class="pick-switch"></span>');
function paintAmbience(){
  ambience.tile.classList.toggle('on', synthState.ambienceOn);
  ambience.main.setAttribute('aria-pressed', String(synthState.ambienceOn));
}

// --- afficher / masquer le tableau de bord : la route occupe déjà tout l'écran derrière -
const gaugeToggle = document.getElementById('gaugeToggle');
function applyGaugeVisibility(hiddenState){
  document.body.classList.toggle('gauges-hidden', hiddenState);
  gaugeToggle.classList.toggle('off', hiddenState); // pilote aussi l'icône œil / œil barré
}

// Branchements exécutés une fois tous les modules chargés (appelé par main.ts).
export function initMenus(){
  cruiseBtn.addEventListener('click', () => {
    drive.cruiseControlOn = !drive.cruiseControlOn;
    if(drive.cruiseControlOn) drive.cruiseTargetSpeed = physics.speed;
    cruiseBtn.classList.toggle('on', drive.cruiseControlOn);
  });

  renderEngineList();
  try{
    const lastEngine = localStorage.getItem(LAST_ENGINE_STORE);
    if(lastEngine && ENGINES[lastEngine] && lastEngine !== 'custom') selectEngine(lastEngine);
  }catch(e){}
  engineBtnLabel.textContent = ENGINES[drive.currentEngineKey].name;

  Object.keys(SCENES).forEach(key => sceneDropdown.appendChild(sceneTile(key, SCENES[key], () => selectScene(key))));
  markSelected('scene', sceneState.currentSceneKey);
  paintAmbience();
  sceneDropdown.appendChild(ambience.tile);
  initPicker();

  try{
    const saved = localStorage.getItem('vroomScene');
    if(saved && SCENES[saved]) selectScene(saved);
  }catch(e){}
  sceneBtnLabel.textContent = SCENES[sceneState.currentSceneKey].name;
  gaugeToggle.addEventListener('click', () => {
    const next = !document.body.classList.contains('gauges-hidden');
    applyGaugeVisibility(next);
    try{ localStorage.setItem('vroomGaugesHidden', next ? '1' : '0'); }catch(e){}
  });
  try{ applyGaugeVisibility(localStorage.getItem('vroomGaugesHidden') === '1'); }catch(e){ applyGaugeVisibility(false); }
}
