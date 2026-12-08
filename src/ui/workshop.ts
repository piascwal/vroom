// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { userEngineState } from '../cockpit/state';
import { drive } from '../cockpit/drive-state';
import { ENGINES } from '../engine/profiles';
import { DEFAULT_GEAR_RATIOS, SHIFT_DOWN_BRAKE_DEFAULT, SHIFT_DOWN_COAST_DEFAULT, SHIFT_UP_FRAC_DEFAULT } from '../engine/gearbox';
import { setEngineProfile } from '../audio/synth';
import { closeMenus, engineBtnLabel, powerBtn } from './menus';
import { deleteUserEngine, persistUserEngines, renderEngineList, sanitizeEngine, selectEngine, userEngineKey, userEngines } from '../engine/user-engines';
import { holdRev } from './controls';

// ---------------------------------------------------------------------
// 5c. ATELIER SON (débug) — composer un moteur aux curseurs, puis exporter
// ---------------------------------------------------------------------
const HARMONIC_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8];
const sdBaseSelect = document.getElementById('sdBaseSelect');
const sdName = document.getElementById('sdName');
const sdControls = {
  cylinders: document.getElementById('sdCylinders'),
  idleRPM: document.getElementById('sdIdle'),
  maxRPM: document.getElementById('sdMaxRpm'),
  redline: document.getElementById('sdRedline'),
  roughness: document.getElementById('sdRoughness'),
  brightness: document.getElementById('sdBrightness'),
  crackle: document.getElementById('sdCrackle'),
  growl: document.getElementById('sdGrowl'),
  rumble: document.getElementById('sdRumble'),
  mechanical: document.getElementById('sdMechanical'),
  shiftUpFrac: document.getElementById('sdShiftUp'),
  shiftDownCoastFrac: document.getElementById('sdShiftDownCoast'),
  shiftDownBrakeFrac: document.getElementById('sdShiftDownBrake'),
  pipeHz: document.getElementById('sdPipeHz'),
  popLength: document.getElementById('sdPopLength'),
  limiterCutMs: document.getElementById('sdLimiterCut'),
  antilagWeight: document.getElementById('sdAntilag'),
};
// réglages globaux d'allure constante : ils ne dépendent pas du moteur choisi
const sdSteady = {
  band: document.getElementById('sdSteadyBand'),
  hold: document.getElementById('sdSteadyHold'),
  level: document.getElementById('sdSteadyLevel'),
};
const sdGearCount = document.getElementById('sdGearCount');
const sdGearList = document.getElementById('sdGearList');
const sdTurbo = document.getElementById('sdTurbo');
const sdFunky = document.getElementById('sdFunky');
const sdHarmonicsContainer = document.getElementById('sdHarmonics');
const soundDesignPanel = document.getElementById('soundDesignPanel');
const sdExportBtn = document.getElementById('sdExportBtn');
const sdExportOutput = document.getElementById('sdExportOutput');
const sdExportHint = document.getElementById('sdExportHint');
const sdExportHintDefault = sdExportHint.textContent;

// « Partir de » liste aussi les moteurs déjà enregistrés : on compose souvent une variante
// d'un moteur qu'on a soi-même réglé, pas seulement d'un moteur livré.
export function populateBaseSelect(){
  const previous = sdBaseSelect.value;
  sdBaseSelect.innerHTML = '';
  Object.keys(ENGINES).forEach(key => {
    if(key === 'custom') return;
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = ENGINES[key].name;
    sdBaseSelect.appendChild(opt);
  });
  if(previous && ENGINES[previous]) sdBaseSelect.value = previous;
}

// --- boîte de vitesses : une glissière par rapport, plutôt qu'une liste de nombres séparés
// par des virgules. Personne ne devine ce qu'un champ « Rapports » attend, alors qu'une
// rangée de rapports numérotés se lit comme le tableau de démultiplications d'une fiche
// technique. Les valeurs sont tenues décroissantes : une boîte dont le 3e rapport serait
// plus court que le 2e n'a pas de sens et rendrait la boîte automatique erratique.
function renderGearList(){
  const ratios = ENGINES.custom.gearRatios || DEFAULT_GEAR_RATIOS;
  sdGearList.innerHTML = '';
  ratios.forEach((ratio, i) => {
    const row = document.createElement('div');
    row.className = 'sd-gear';
    const tag = document.createElement('span');
    tag.className = 'g';
    tag.textContent = i === 0 ? '1re' : (i + 1) + 'e';
    const range = document.createElement('input');
    range.type = 'range';
    range.min = 0.5; range.max = 8; range.step = 0.05;
    range.value = ratio;
    range.style.setProperty('--pct', ((ratio - 0.5) / 7.5) * 100);
    const val = document.createElement('span');
    val.className = 'v';
    val.textContent = ratio.toFixed(2);
    range.addEventListener('input', () => {
      const list = ENGINES.custom.gearRatios;
      // bornes : jamais plus court que le rapport précédent, jamais plus long que le suivant
      const upper = i > 0 ? list[i - 1] : 8;
      const lower = i < list.length - 1 ? list[i + 1] : 0.5;
      const v = Math.max(lower, Math.min(upper, parseFloat(range.value)));
      range.value = v;
      range.style.setProperty('--pct', ((v - 0.5) / 7.5) * 100);
      val.textContent = v.toFixed(2);
      list[i] = v;
      onSoundDesignChange(false);
    });
    row.appendChild(tag); row.appendChild(range); row.appendChild(val);
    sdGearList.appendChild(row);
  });
}

// ajouter/retirer des rapports : on prolonge l'étagement existant au lieu d'inventer une
// valeur arbitraire, pour que la boîte reste cohérente quel que soit le nombre de rapports
function setGearCount(n){
  const list = (ENGINES.custom.gearRatios || DEFAULT_GEAR_RATIOS).slice();
  while(list.length > n) list.pop();
  while(list.length < n){
    const last = list[list.length - 1];
    const step = list.length >= 2 ? last / list[list.length - 2] : 0.85;
    list.push(Math.max(0.5, +(last * Math.min(0.97, step)).toFixed(2)));
  }
  ENGINES.custom.gearRatios = list;
  renderGearList();
  onSoundDesignChange(false);
}

function syncSoundDesignControls(){
  const p = ENGINES.custom;
  sdControls.cylinders.value = p.cylinders;
  sdControls.idleRPM.value = p.idleRPM;
  sdControls.maxRPM.value = p.maxRPM;
  sdControls.redline.value = p.redline;
  sdControls.roughness.value = p.roughness;
  sdControls.brightness.value = p.brightness;
  sdControls.crackle.value = p.crackle;
  sdControls.growl.value = p.growl || 0;
  sdControls.rumble.value = p.rumble != null ? p.rumble : 0;
  sdControls.pipeHz.value = p.pipeHz != null ? p.pipeHz : Math.max(70, Math.min(135, 132 - p.cylinders * 3));
  sdControls.popLength.value = p.popLength != null ? p.popLength : 1;
  sdControls.limiterCutMs.value = p.limiterCutMs != null ? p.limiterCutMs : 40;
  sdControls.antilagWeight.value = p.antilagWeight != null ? p.antilagWeight : 1.8;
  sdSteady.band.value = drive.STEADY_BAND_KMH;
  sdSteady.hold.value = drive.STEADY_HOLD_S;
  sdSteady.level.value = drive.STEADY_LEVEL;
  sdControls.mechanical.value = p.mechanical || 0;
  sdControls.shiftUpFrac.value = p.shiftUpFrac ?? SHIFT_UP_FRAC_DEFAULT;
  sdControls.shiftDownCoastFrac.value = p.shiftDownCoastFrac ?? SHIFT_DOWN_COAST_DEFAULT;
  sdControls.shiftDownBrakeFrac.value = p.shiftDownBrakeFrac ?? SHIFT_DOWN_BRAKE_DEFAULT;
  if(!p.gearRatios) p.gearRatios = DEFAULT_GEAR_RATIOS.slice();
  sdGearCount.value = p.gearRatios.length;
  renderGearList();
  sdTurbo.checked = !!p.turbo;
  sdFunky.checked = !!p.funkyWah;
  Array.from(sdHarmonicsContainer.querySelectorAll('input')).forEach(cb => {
    cb.checked = p.harmonics.includes(parseFloat(cb.dataset.h));
  });
  updateSoundDesignLabels();
}

function updateSoundDesignLabels(){
  document.getElementById('sdCylindersVal').textContent = sdControls.cylinders.value;
  document.getElementById('sdIdleVal').textContent = sdControls.idleRPM.value;
  document.getElementById('sdMaxRpmVal').textContent = sdControls.maxRPM.value;
  document.getElementById('sdRedlineVal').textContent = sdControls.redline.value;
  document.getElementById('sdRoughnessVal').textContent = parseFloat(sdControls.roughness.value).toFixed(2);
  document.getElementById('sdBrightnessVal').textContent = parseFloat(sdControls.brightness.value).toFixed(2);
  document.getElementById('sdCrackleVal').textContent = parseFloat(sdControls.crackle.value).toFixed(2);
  document.getElementById('sdGrowlVal').textContent = parseFloat(sdControls.growl.value).toFixed(2);
  document.getElementById('sdRumbleVal').textContent = parseFloat(sdControls.rumble.value).toFixed(2);
  document.getElementById('sdPipeHzVal').textContent = Math.round(sdControls.pipeHz.value) + ' Hz';
  document.getElementById('sdPopLengthVal').textContent = parseFloat(sdControls.popLength.value).toFixed(2) + '×';
  document.getElementById('sdLimiterCutVal').textContent = Math.round(sdControls.limiterCutMs.value) + ' ms';
  document.getElementById('sdAntilagVal').textContent = parseFloat(sdControls.antilagWeight.value).toFixed(2);
  document.getElementById('sdSteadyBandVal').textContent = '± ' + parseFloat(sdSteady.band.value).toFixed(1) + ' km/h';
  document.getElementById('sdSteadyHoldVal').textContent = parseFloat(sdSteady.hold.value).toFixed(1) + ' s';
  document.getElementById('sdSteadyLevelVal').textContent = Math.round(parseFloat(sdSteady.level.value) * 100) + ' %';
  document.getElementById('sdMechanicalVal').textContent = parseFloat(sdControls.mechanical.value).toFixed(2);
  document.getElementById('sdShiftUpVal').textContent = Math.round(parseFloat(sdControls.shiftUpFrac.value) * 100) + ' %';
  document.getElementById('sdShiftDownCoastVal').textContent = Math.round(parseFloat(sdControls.shiftDownCoastFrac.value) * 100) + ' %';
  document.getElementById('sdShiftDownBrakeVal').textContent = Math.round(parseFloat(sdControls.shiftDownBrakeFrac.value) * 100) + ' %';
  const gearN = ENGINES.custom.gearRatios ? ENGINES.custom.gearRatios.length : DEFAULT_GEAR_RATIOS.length;
  document.getElementById('sdGearCountVal').textContent = gearN + (gearN > 1 ? ' rapports' : ' rapport');
  updateSliderFill();
}

// Le remplissage ambre de chaque glissière n'existe pas nativement : le rail est peint par
// un dégradé qui s'arrête à --pct, qu'on recalcule ici pour toutes les glissières d'un coup.
function updateSliderFill(){
  soundDesignPanel.querySelectorAll('input[type=range]').forEach(el => {
    const min = parseFloat(el.min), max = parseFloat(el.max);
    const pct = max > min ? ((parseFloat(el.value) - min) / (max - min)) * 100 : 0;
    el.style.setProperty('--pct', pct);
  });
}

function applySoundDesignBase(key){
  const src = ENGINES[key];
  ENGINES.custom = {
    name: sdName.value.trim() || 'Atelier (réglable)',
    cylinders: src.cylinders, idleRPM: src.idleRPM, maxRPM: src.maxRPM, redline: src.redline,
    harmonics: src.harmonics.slice(),
    roughness: src.roughness, brightness: src.brightness, crackle: src.crackle,
    turbo: !!src.turbo, growl: src.growl || 0, mechanical: src.mechanical || 0, funkyWah: !!src.funkyWah,
    rumble: src.rumble != null ? src.rumble : 0,
    pipeHz: src.pipeHz, popLength: src.popLength,
    limiterCutMs: src.limiterCutMs, antilagWeight: src.antilagWeight,
    firingPattern: src.firingPattern ? src.firingPattern.slice() : undefined,
    gearRatios: (src.gearRatios || DEFAULT_GEAR_RATIOS).slice(),
    shiftUpFrac: src.shiftUpFrac ?? SHIFT_UP_FRAC_DEFAULT,
    shiftDownCoastFrac: src.shiftDownCoastFrac ?? SHIFT_DOWN_COAST_DEFAULT,
    shiftDownBrakeFrac: src.shiftDownBrakeFrac ?? SHIFT_DOWN_BRAKE_DEFAULT,
  };
  syncSoundDesignControls();
  selectEngine('custom');
  sdExportHint.textContent = sdExportHintDefault;
}

function onSoundDesignChange(needsRebuild){
  if(workshopOpen) workshopDirty = true; // conditionne la confirmation à la sortie
  if(drive.currentEngineKey !== 'custom') selectEngine('custom');
  const p = ENGINES.custom;
  p.name = sdName.value.trim() || 'Atelier (réglable)';
  p.cylinders = parseInt(sdControls.cylinders.value, 10);
  p.idleRPM = parseInt(sdControls.idleRPM.value, 10);
  p.maxRPM = parseInt(sdControls.maxRPM.value, 10);
  p.redline = Math.min(parseInt(sdControls.redline.value, 10), p.maxRPM);
  sdControls.redline.value = p.redline; // la zone rouge ne dépasse jamais le régime max
  p.roughness = parseFloat(sdControls.roughness.value);
  p.brightness = parseFloat(sdControls.brightness.value);
  p.crackle = parseFloat(sdControls.crackle.value);
  p.growl = parseFloat(sdControls.growl.value);
  p.rumble = parseFloat(sdControls.rumble.value);
  p.pipeHz = parseFloat(sdControls.pipeHz.value);
  p.popLength = parseFloat(sdControls.popLength.value);
  p.limiterCutMs = parseFloat(sdControls.limiterCutMs.value);
  p.antilagWeight = parseFloat(sdControls.antilagWeight.value);
  drive.STEADY_BAND_KMH = parseFloat(sdSteady.band.value);
  drive.STEADY_HOLD_S = parseFloat(sdSteady.hold.value);
  drive.STEADY_LEVEL = parseFloat(sdSteady.level.value);
  p.mechanical = parseFloat(sdControls.mechanical.value);
  p.turbo = sdTurbo.checked;
  p.funkyWah = sdFunky.checked;
  p.harmonics = HARMONIC_OPTIONS.filter(h => sdHarmonicsContainer.querySelector(`input[data-h="${h}"]`).checked);
  if(p.harmonics.length === 0) p.harmonics = [1];
  p.shiftUpFrac = parseFloat(sdControls.shiftUpFrac.value);
  p.shiftDownCoastFrac = parseFloat(sdControls.shiftDownCoastFrac.value);
  p.shiftDownBrakeFrac = parseFloat(sdControls.shiftDownBrakeFrac.value);
  engineBtnLabel.textContent = p.name;
  updateSoundDesignLabels();
  // rugosité (détune des oscillateurs) et harmoniques (nombre d'oscillateurs) sont fixées à
  // la création du banc d'oscillateurs : il faut le reconstruire pour les entendre changer
  if(needsRebuild) setEngineProfile('custom');
}
// rugosité, rombissement et nombre de cylindres définissent les tables d'onde : il faut
// reconstruire le banc d'oscillateurs pour les entendre changer
// le nombre de cylindres, la rugosité, le rombissement, la brillance et la résonance du
// tube sont figés à la construction des tables d'onde et des filtres : il faut reconstruire
const REBUILD_CONTROLS = ['roughness', 'rumble', 'cylinders', 'brightness', 'pipeHz'];


// --- atelier : ouverture depuis le menu Moteur, et enregistrement ----------------------
const soundDesignSheet = document.getElementById('soundDesignSheet');
const sdSheetTitle = document.getElementById('sdSheetTitle');
const sdCloseBtn = document.getElementById('sdCloseBtn');
const sdSaveBtn = document.getElementById('sdSaveBtn');
const sdDeleteBtn = document.getElementById('sdDeleteBtn');
const newEngineBtn = document.getElementById('newEngineBtn');

export const sdPowerBtn = document.getElementById('sdPowerBtn');
export const sdPowerLbl = document.getElementById('sdPowerLbl');
export const sdRevBtn = document.getElementById('sdRevBtn');
export const sdRevRpm = document.getElementById('sdRevRpm');

// On peut quitter l'atelier sans enregistrer : il faut donc pouvoir tout remettre comme
// avant. `workshopSnapshot` garde le brouillon tel qu'il était à l'ouverture et
// `workshopReturnKey` le moteur qu'on écoutait, puisque régler l'atelier bascule l'écoute
// sur le brouillon en direct.
export let workshopOpen = false;
let workshopDirty = false;
let workshopSnapshot = null;
let workshopReturnKey = 'mecanique';

export function openWorkshop(sourceKey, editKey){
  workshopSnapshot = JSON.parse(JSON.stringify(ENGINES.custom));
  workshopReturnKey = drive.currentEngineKey;
  userEngineState.editingEngineKey = editKey || null;
  // le nom d'abord : applySoundDesignBase le lit pour baptiser le brouillon
  sdName.value = userEngineState.editingEngineKey ? ENGINES[userEngineState.editingEngineKey].name : '';
  applySoundDesignBase(sourceKey);
  sdBaseSelect.value = sourceKey;
  sdSheetTitle.textContent = userEngineState.editingEngineKey ? 'Modifier le moteur' : 'Nouveau moteur';
  sdDeleteBtn.hidden = !userEngineState.editingEngineKey;
  sdExportOutput.value = '';
  sdExportHint.textContent = sdExportHintDefault;
  workshopDirty = false;
  workshopOpen = true;
  soundDesignSheet.classList.remove('hide');
  document.body.classList.add('sd-open');
  closeMenus();
}

export function hideWorkshop(){
  workshopOpen = false;
  workshopDirty = false;
  holdRev(false);
  soundDesignSheet.classList.add('hide');
  document.body.classList.remove('sd-open');
}

// sortie sans enregistrer : le brouillon et le moteur écouté reviennent à ce qu'ils étaient
function quitWorkshop(){
  if(workshopDirty && !window.confirm('Quitter sans enregistrer ? Les réglages de ce moteur seront perdus.')) return;
  if(workshopSnapshot) ENGINES.custom = workshopSnapshot;
  workshopSnapshot = null;
  selectEngine(ENGINES[workshopReturnKey] ? workshopReturnKey : 'mecanique');
  renderEngineList();
  syncSoundDesignControls();
  hideWorkshop();
}

// Branchements exécutés une fois tous les modules chargés (appelé par main.ts).
export function initWorkshop(){
  populateBaseSelect();

  HARMONIC_OPTIONS.forEach(h => {
    const lbl = document.createElement('label');
    lbl.className = 'sd-chip';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.dataset.h = h;
    cb.addEventListener('change', () => onSoundDesignChange(true));
    const cap = document.createElement('span');
    cap.className = 'cap';
    cap.textContent = h;
    lbl.appendChild(cb);   // la pastille s'allume via `input:checked + .cap` : l'ordre compte
    lbl.appendChild(cap);
    sdHarmonicsContainer.appendChild(lbl);
  });

  sdBaseSelect.addEventListener('change', () => applySoundDesignBase(sdBaseSelect.value));
  sdName.addEventListener('input', () => onSoundDesignChange(false));
  REBUILD_CONTROLS.forEach(key => sdControls[key].addEventListener('input', () => onSoundDesignChange(true)));
  Object.values(sdSteady).forEach(el => el.addEventListener('input', () => onSoundDesignChange(false)));
  Object.entries(sdControls).forEach(([key, el]) => {
    if(REBUILD_CONTROLS.includes(key)) return;
    el.addEventListener('input', () => onSoundDesignChange(false));
  });
  sdTurbo.addEventListener('change', () => onSoundDesignChange(false));
  sdFunky.addEventListener('change', () => onSoundDesignChange(false));
  sdGearCount.addEventListener('input', () => setGearCount(parseInt(sdGearCount.value, 10)));

  syncSoundDesignControls();

  sdExportBtn.addEventListener('click', () => {
    const p = ENGINES.custom;
    const name = (sdName.value.trim() || 'Mon Moteur');
    const diacritics = new RegExp('[' + String.fromCharCode(0x0300) + '-' + String.fromCharCode(0x036f) + ']', 'g');
    const slug = (name.toLowerCase().normalize('NFD').replace(diacritics, '').replace(/[^a-z0-9]+/g, '').slice(0, 20)) || 'custom1';
    const gearRatios = p.gearRatios || DEFAULT_GEAR_RATIOS;
    const extras = [];
    if(p.rumble != null) extras.push(`rumble:${p.rumble}`);
    if(p.pipeHz != null) extras.push(`pipeHz:${p.pipeHz}`);
    if(p.popLength != null && p.popLength !== 1) extras.push(`popLength:${p.popLength}`);
    if(p.limiterCutMs != null && p.limiterCutMs !== 40) extras.push(`limiterCutMs:${p.limiterCutMs}`);
    if(p.antilagWeight != null && p.antilagWeight !== 1.8) extras.push(`antilagWeight:${p.antilagWeight}`);
    if(p.growl) extras.push(`growl:${p.growl}`);
    if(p.mechanical) extras.push(`mechanical:${p.mechanical}`);
    if(p.funkyWah) extras.push('funkyWah:true');
    if((p.shiftUpFrac ?? SHIFT_UP_FRAC_DEFAULT) !== SHIFT_UP_FRAC_DEFAULT) extras.push(`shiftUpFrac:${p.shiftUpFrac}`);
    if((p.shiftDownCoastFrac ?? SHIFT_DOWN_COAST_DEFAULT) !== SHIFT_DOWN_COAST_DEFAULT) extras.push(`shiftDownCoastFrac:${p.shiftDownCoastFrac}`);
    if((p.shiftDownBrakeFrac ?? SHIFT_DOWN_BRAKE_DEFAULT) !== SHIFT_DOWN_BRAKE_DEFAULT) extras.push(`shiftDownBrakeFrac:${p.shiftDownBrakeFrac}`);
    const line = `    ${slug}: { name:'${name.replace(/'/g, "\\'")}', cylinders:${p.cylinders}, idleRPM:${p.idleRPM}, maxRPM:${p.maxRPM}, redline:${p.redline}, harmonics:[${p.harmonics.join(',')}], roughness:${p.roughness}, brightness:${p.brightness}, crackle:${p.crackle}, turbo:${p.turbo}, gearRatios:[${gearRatios.join(',')}]${extras.length ? ', ' + extras.join(', ') : ''} },`;
    sdExportOutput.value = line;
    sdExportOutput.select();
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(line)
        .then(() => { sdExportHint.textContent = 'Copié dans le presse-papiers ! Colle-le moi dans le chat.'; })
        .catch(() => { sdExportHint.textContent = 'Copie automatique impossible — le texte ci-dessus est sélectionné, copie-le (Ctrl+C).'; });
    } else {
      sdExportHint.textContent = 'Le texte ci-dessus est sélectionné, copie-le (Ctrl+C) et colle-le moi dans le chat.';
    }
  });

  newEngineBtn.addEventListener('click', e => {
    e.stopPropagation();
    openWorkshop(drive.currentEngineKey !== 'custom' ? drive.currentEngineKey : 'v8', null);
  });
  sdCloseBtn.addEventListener('click', quitWorkshop);
  soundDesignSheet.addEventListener('click', e => e.stopPropagation()); // ne referme pas les menus
  window.addEventListener('keydown', e => { if(e.key === 'Escape' && workshopOpen) quitWorkshop(); });

  // enregistrer, puis sortir : c'est la fin normale d'une séance d'atelier
  sdSaveBtn.addEventListener('click', () => {
    onSoundDesignChange(false); // dernier état des curseurs, y compris le nom saisi
    const name = sdName.value.trim() || 'Mon moteur';
    const key = userEngineState.editingEngineKey || userEngineKey(name);
    const profile = sanitizeEngine(Object.assign({}, ENGINES.custom, { name }));
    userEngines[key] = profile;
    ENGINES[key] = profile;
    persistUserEngines();
    userEngineState.editingEngineKey = key;
    // le brouillon reprend son nom générique : sans ça le moteur apparaîtrait deux fois dans
    // la liste, une fois enregistré et une fois en brouillon, sous le même nom
    ENGINES.custom.name = 'Atelier (réglable)';
    workshopSnapshot = null;
    selectEngine(key);
    renderEngineList();
    populateBaseSelect();
    hideWorkshop();
  });

  sdDeleteBtn.addEventListener('click', () => {
    if(userEngineState.editingEngineKey) deleteUserEngine(userEngineState.editingEngineKey);
  });

  // --- banc d'essai : l'écran est plein, les commandes du cockpit sont hors de portée ------
  // Le bouton de démarrage réutilise celui du cockpit (mêmes autorisations audio, même
  // gestion du GPS) ; le coup de gaz, lui, ne touche pas à la physique — il ne fait monter
  // que le régime entendu et affiché, pour ne pas fausser la vitesse réelle ni les rapports.
  sdPowerBtn.addEventListener('click', () => powerBtn.click());
}
