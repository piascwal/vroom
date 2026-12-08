// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { drive, userEngineState } from '../cockpit/state';
import { ENGINES } from './profiles';
import { DEFAULT_GEAR_RATIOS, SHIFT_DOWN_BRAKE_DEFAULT, SHIFT_DOWN_COAST_DEFAULT, SHIFT_UP_FRAC_DEFAULT } from './gearbox';
import { setEngineProfile } from '../audio/synth';
import { closeMenus, engineBtnLabel, engineDropdown } from '../ui/menus';
import { hideWorkshop, openWorkshop, populateBaseSelect } from '../ui/workshop';

// --- moteurs créés par l'utilisateur ---------------------------------------------------
// L'atelier ne sert à rien si le moteur composé disparaît en fermant la page : les moteurs
// enregistrés vivent dans le stockage local du navigateur, jamais ailleurs (rien n'est
// envoyé nulle part), et rejoignent la liste des moteurs livrés. Leur clé est préfixée pour
// ne jamais écraser un moteur de l'application ni le slot de travail `custom`.
userEngineState.editingEngineKey = null; // moteur enregistré en cours de modification (voir l'atelier)
const USER_ENGINE_PREFIX = 'user:';
const USER_ENGINE_STORE = 'vroomEngines';
export const LAST_ENGINE_STORE = 'vroomEngine';
export let userEngines = {};

const isUserEngine = key => key.indexOf(USER_ENGINE_PREFIX) === 0;
const numOr = (v, def) => { const n = parseFloat(v); return isNaN(n) ? def : n; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Le contenu du stockage local n'est pas digne de confiance (édité à la main, écrit par une
// version plus ancienne, tronqué) : chaque champ est relu et borné aux mêmes limites que les
// curseurs de l'atelier, pour qu'un profil abîmé ne puisse pas casser la synthèse.
export function sanitizeEngine(raw){
  if(!raw || typeof raw !== 'object') return null;
  const maxRPM = Math.round(clamp(numOr(raw.maxRPM, 7000), 2000, 10000));
  const p = {
    name: String(raw.name || 'Mon moteur').slice(0, 40),
    cylinders: Math.round(clamp(numOr(raw.cylinders, 6), 1, 16)),
    idleRPM: Math.round(clamp(numOr(raw.idleRPM, 800), 300, 1500)),
    maxRPM,
    redline: Math.round(clamp(numOr(raw.redline, maxRPM - 200), 2000, maxRPM)),
    harmonics: (Array.isArray(raw.harmonics) ? raw.harmonics : []).map(h => numOr(h, 0)).filter(h => h > 0),
    roughness: clamp(numOr(raw.roughness, 0.3), 0, 1),
    brightness: clamp(numOr(raw.brightness, 0.9), 0, 2),
    crackle: clamp(numOr(raw.crackle, 0), 0, 1),
    turbo: !!raw.turbo,
    growl: clamp(numOr(raw.growl, 0), 0, 1),
    mechanical: clamp(numOr(raw.mechanical, 0), 0, 1),
    funkyWah: !!raw.funkyWah,
    rumble: clamp(numOr(raw.rumble, 0), 0, 1),
    pipeHz: clamp(numOr(raw.pipeHz, 100), 55, 190),
    popLength: clamp(numOr(raw.popLength, 1), 0.3, 2.5),
    limiterCutMs: clamp(numOr(raw.limiterCutMs, 40), 5, 90),
    antilagWeight: clamp(numOr(raw.antilagWeight, 1.8), 0.4, 3),
    gearRatios: (Array.isArray(raw.gearRatios) ? raw.gearRatios : []).map(g => numOr(g, 0)).filter(g => g > 0),
    shiftUpFrac: clamp(numOr(raw.shiftUpFrac, SHIFT_UP_FRAC_DEFAULT), 0.2, 0.99),
    shiftDownCoastFrac: clamp(numOr(raw.shiftDownCoastFrac, SHIFT_DOWN_COAST_DEFAULT), 0, 0.9),
    shiftDownBrakeFrac: clamp(numOr(raw.shiftDownBrakeFrac, SHIFT_DOWN_BRAKE_DEFAULT), 0, 0.9),
  };
  if(!p.harmonics.length) p.harmonics = [1, 2, 3];
  if(!p.gearRatios.length) p.gearRatios = DEFAULT_GEAR_RATIOS.slice();
  if(Array.isArray(raw.firingPattern) && raw.firingPattern.length){
    p.firingPattern = raw.firingPattern.map(f => numOr(f, 0));
  }
  return p;
}

function loadUserEngines(){
  let stored = null;
  try{ stored = JSON.parse(localStorage.getItem(USER_ENGINE_STORE) || 'null'); }catch(e){ stored = null; }
  if(!stored || typeof stored !== 'object') return;
  Object.keys(stored).forEach(key => {
    if(!isUserEngine(key)) return;
    const p = sanitizeEngine(stored[key]);
    if(p){ userEngines[key] = p; ENGINES[key] = p; }
  });
}

export function persistUserEngines(){
  try{ localStorage.setItem(USER_ENGINE_STORE, JSON.stringify(userEngines)); }catch(e){}
}

export function userEngineKey(name){
  const diacritics = new RegExp('[' + String.fromCharCode(0x0300) + '-' + String.fromCharCode(0x036f) + ']', 'g');
  const slug = name.toLowerCase().normalize('NFD').replace(diacritics, '').replace(/[^a-z0-9]+/g, '').slice(0, 20) || 'moteur';
  let key = USER_ENGINE_PREFIX + slug, n = 2;
  while(ENGINES[key]){ key = USER_ENGINE_PREFIX + slug + n; n++; }
  return key;
}

export function selectEngine(key){
  drive.currentEngineKey = key;
  setEngineProfile(key);
  engineDropdown.querySelectorAll('.engine-option').forEach(el => {
    el.classList.toggle('selected', el.dataset.key === key);
  });
  engineBtnLabel.textContent = ENGINES[key].name;
  closeMenus();
  if(key !== 'custom'){ try{ localStorage.setItem(LAST_ENGINE_STORE, key); }catch(e){} }
}

// La liste se reconstruit à chaque création/suppression : les moteurs de l'utilisateur y
// portent leurs propres commandes (modifier, supprimer), là où on les choisit.
export function renderEngineList(){
  engineDropdown.innerHTML = '';
  Object.keys(ENGINES).forEach(key => {
    // `custom` est le brouillon de l'atelier, pas un moteur de la liste : on ne l'affiche
    // que tant qu'il est effectivement joué, pour pouvoir y revenir
    if(key === 'custom' && drive.currentEngineKey !== 'custom') return;
    const row = document.createElement('div');
    row.className = 'engine-option' + (key === drive.currentEngineKey ? ' selected' : '');
    row.dataset.key = key;
    const label = document.createElement('span');
    label.className = 'name';
    label.textContent = ENGINES[key].name;
    row.appendChild(label);
    row.addEventListener('click', () => selectEngine(key));
    if(isUserEngine(key)){
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'row-act';
      edit.textContent = '✎';
      edit.title = 'Modifier ce moteur';
      edit.addEventListener('click', e => { e.stopPropagation(); openWorkshop(key, key); });
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'row-act';
      del.textContent = '✕';
      del.title = 'Supprimer ce moteur';
      del.addEventListener('click', e => { e.stopPropagation(); deleteUserEngine(key); });
      row.appendChild(edit);
      row.appendChild(del);
    }
    engineDropdown.appendChild(row);
  });
}

export function deleteUserEngine(key){
  if(!userEngines[key]) return;
  if(!window.confirm('Supprimer « ' + ENGINES[key].name + ' » ?')) return;
  delete userEngines[key];
  delete ENGINES[key];
  persistUserEngines();
  if(userEngineState.editingEngineKey === key){ userEngineState.editingEngineKey = null; hideWorkshop(); }
  if(drive.currentEngineKey === key) selectEngine('mecanique');
  renderEngineList();
  populateBaseSelect();
}

// Branchements exécutés une fois tous les modules chargés (appelé par main.ts).
export function loadSavedEngines(){
  loadUserEngines();
}
