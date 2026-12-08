// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { cameraState, drive, headingState, panoState, sceneState, spriteState, synthState } from '../cockpit/state';
import { ENGINES } from '../engine/profiles';
import { physics } from '../engine/transmission';
import { HORIZON, updateCamera, visionCanvas } from '../render/camera';
import { SCENES } from '../render/scenes';
import { farProps, roadProps } from '../render/scenery';
import { asteroids, bakeAsteroids, spaceBodies, startPlanetBaking } from '../render/space';
import { traffic } from '../render/traffic';
import { LAST_ENGINE_STORE, renderEngineList, selectEngine } from '../engine/user-engines';

export const engineDropdown = document.getElementById('engineDropdown');
const engineBtn = document.getElementById('engineBtn');
const enginePanel = document.getElementById('enginePanel');
export const engineBtnLabel = document.getElementById('engineBtnLabel');
const sceneBtn = document.getElementById('sceneBtn');
const scenePanel = document.getElementById('scenePanel');
const sceneBtnLabel = document.getElementById('sceneBtnLabel');

// deux boutons indépendants : ouvrir l'un ferme l'autre, un clic ailleurs ferme les deux
export function closeMenus(){
  enginePanel.hidden = true; engineBtn.classList.remove('open');
  scenePanel.hidden = true; sceneBtn.classList.remove('open');
}
function toggleMenu(btn, panel){
  const opening = panel.hidden;
  closeMenus();
  panel.hidden = !opening;
  btn.classList.toggle('open', opening);
}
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
drive.cruiseControlOn = false;
drive.cruiseTargetSpeed = 0; // vitesse verrouillée à l'activation, que le régulateur maintient

// --- choix du paysage : bouton et panneau propres, indépendants du moteur ---------------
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
  sceneDropdown.querySelectorAll('.engine-option').forEach(el => {
    el.classList.toggle('selected', el.dataset.key === key);
  });
  sceneBtnLabel.textContent = SCENES[key].name;
  closeMenus();
  try{ localStorage.setItem('vroomScene', key); }catch(e){}
}
// ambiance sonore (roulement, vent, pluie, tonnerre) : dans une vraie voiture, la route et
// l'air font déjà ce bruit-là — on doit pouvoir ne garder que le moteur
const ambienceRow = document.createElement('button');
const paintAmbience = () => { ambienceRow.textContent = 'Ambiance sonore : ' + (synthState.ambienceOn ? 'activée' : 'coupée'); };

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

  Object.keys(SCENES).forEach(key => {
    const row = document.createElement('div');
    row.className = 'engine-option' + (key === sceneState.currentSceneKey ? ' selected' : '');
    row.dataset.key = key;
    row.textContent = SCENES[key].name;
    row.addEventListener('click', () => selectScene(key));
    sceneDropdown.appendChild(row);
  });
  ambienceRow.type = 'button';
  ambienceRow.className = 'menu-action';
  paintAmbience();
  ambienceRow.addEventListener('click', () => {
    synthState.ambienceOn = !synthState.ambienceOn;
    paintAmbience();
    try{ localStorage.setItem('vroomAmbience', synthState.ambienceOn ? '1' : '0'); }catch(e){}
  });
  scenePanel.appendChild(ambienceRow);
  engineBtn.addEventListener('click', e => { e.stopPropagation(); toggleMenu(engineBtn, enginePanel); });
  sceneBtn.addEventListener('click', e => { e.stopPropagation(); toggleMenu(sceneBtn, scenePanel); });
  enginePanel.addEventListener('click', e => e.stopPropagation());
  scenePanel.addEventListener('click', e => e.stopPropagation());
  document.addEventListener('click', closeMenus);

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
