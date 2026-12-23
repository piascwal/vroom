// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { fxState, sceneState, synthState } from '../cockpit/state';
import { ENGINES, bodyResonances } from '../engine/profiles';
import { JITTER_HOLD, buildBrownBuffer, buildCabinImpulse, buildJitterBuffer, buildNoiseBuffer, buildPopBank, makePan } from './fx';
import { buildEngineWave } from './engine-wave';
import engineProcessorUrl from './engine-processor.ts?worker&url';
import { SCENES } from '../render/scenes';

// ---------------------------------------------------------------------
// 3. SYNTHESE AUDIO — Web Audio API
// ---------------------------------------------------------------------
export let actx = null;
let master = null;
export let noiseNode = null;
let noiseFilter = null;
let noiseGain = null;
let oscBank = []; // {osc, gain}
let lowpass = null;
export let currentProfileKey = 'mecanique';
export let fxGain = null;        // canal dédié pétarade/whoosh, non écrasé par le volume moteur
let engineTilt = null;           // pente de l'aigu du canal moteur
let growlLFO = null, growlDepth = null; // "grogne" : modulation grave irrégulière au ralenti
let pulseLFO = null, pulseDepth = null; // "mécanique" : cliquetis de distribution, une bouffée de bruit par combustion
let engineSum = null;
export let engineBodyGain = null; // bus interne moteur, avant les résonances de caisse
let engineHP = null, bodyLow = null, bodyMid = null, bodyHigh = null; // résonances de caisse/échappement
let bodyLowBase = 6;      // gain de la résonance grave du moteur courant, avant rehausse à allure constante
let outBus = null;        // limiteur de sortie : empêche la saturation quand tout joue en même temps
export let exhaustBus = null;
let pipeA = null;
let pipeB = null;
let pipeC = null;
let pipeLP = null; // tube d'échappement des détonations
let combGainIn = null, combDelay = null, combFeedback = null, combLowpass = null; // échappement : bruit filtré en peigne, calé sur la fréquence d'allumage réelle
export let preBus = null;        // tout ce qui s'entend passe ici : sortie directe + réverbération d'habitacle
export let firePulse = null;     // train de pointes, une par combustion : rythme le jet de la nitro
let fireOsc = null, noiseGate = null, tickGain = null; // souffle et cliquetis rythmés par les combustions
let jitterSrc = null, jitterAmp = null, jitterPitch = null, engineJitter = null; // dispersion cycle à cycle
let roadFilter = null, roadGain = null, windFilters = [], windGain = null;       // roulement et vent
let rainGain = null;                            // pluie de la scène d'orage
let turboOsc = null, turboGain = null, turboHissFilter = null, turboHissGain = null; // sifflement du turbo
let turboBoost = 0;             // pression de suralimentation 0..1, avec son temps de réponse
// Moteur synthétisé combustion par combustion (./engine-dsp.ts), dans un AudioWorklet. Tant
// qu'il n'est pas chargé (ou si le navigateur ne connaît pas les AudioWorklets), les tables
// d'onde de l'ancienne synthèse jouent seules ; ensuite elles se taisent : une forme d'onde
// strictement périodique, même en appoint, redonne au son son côté électronique.
let engineNode = null, engineCoreGain = null;
const CORE_TILT_DB = 0;        // pente de l'aigu quand il joue
const CORE_LEVEL = 0.82;      // niveau du moteur synthétisé
let windGust = 0, windGustTarget = 0, windGustTimer = 0;
try{ synthState.ambienceOn = localStorage.getItem('vroomAmbience') !== '0'; }catch(e){}


export function initAudio(){
  if(actx) return;
  actx = new (window.AudioContext || window.webkitAudioContext)();

  // limiteur de sortie commun : le train d'impulsions moteur est très crêté, et les
  // pétarades viennent s'ajouter par-dessus — sans ça on sature en numérique sur les pics
  outBus = actx.createDynamicsCompressor();
  outBus.threshold.value = -3;
  outBus.knee.value = 6;
  outBus.ratio.value = 12;
  outBus.attack.value = 0.005;
  outBus.release.value = 0.25;
  outBus.connect(actx.destination);

  // Équilibre tonal de tout ce qui sort, moteur, pétarades et ambiance compris. Mesuré à pleine
  // charge, le spectre culminait entre 250 et 500 Hz avec un grave 15 à 20 dB plus bas : sans
  // fondation, le haut-médium dominait, surtout sur un petit haut-parleur. Un habitacle fait
  // l'inverse — il gonfle le grave et étouffe l'aigu (vitrages, garnitures, isolant). D'où :
  // grave rehaussé, haut-médium adouci, extrême aigu coupé.
  const toneLow = actx.createBiquadFilter();
  toneLow.type = 'lowshelf'; toneLow.frequency.value = 160; toneLow.gain.value = 6;
  const toneHigh = actx.createBiquadFilter();
  toneHigh.type = 'highshelf'; toneHigh.frequency.value = 2200; toneHigh.gain.value = -5;
  const tonePresence = actx.createBiquadFilter();
  tonePresence.type = 'peaking'; tonePresence.frequency.value = 3200; tonePresence.Q.value = 0.9; tonePresence.gain.value = -3;
  const toneTop = actx.createBiquadFilter();
  toneTop.type = 'lowpass'; toneTop.frequency.value = 9000; toneTop.Q.value = 0.5;
  const toneIn = actx.createGain();
  toneIn.gain.value = 0.82;            // le grave rehaussé ajoute de l'énergie : on garde la marge du limiteur
  toneIn.connect(toneLow); toneLow.connect(toneHigh); toneHigh.connect(tonePresence); tonePresence.connect(toneTop); toneTop.connect(outBus);

  // Habitacle : le son direct, plus une part réverbérée. Sans elle le moteur sonne « dans
  // le casque », collé à l'oreille ; avec, il est quelque part dans une voiture.
  preBus = actx.createGain();
  preBus.connect(toneIn);
  try{
    const cabin = actx.createConvolver();
    cabin.buffer = buildCabinImpulse(actx);
    const wet = actx.createGain();
    wet.gain.value = 0.5;
    preBus.connect(cabin); cabin.connect(wet); wet.connect(toneIn);
  }catch(e){}

  master = actx.createGain();
  master.gain.value = 0;
  master.connect(preBus);

  lowpass = actx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 800;
  lowpass.Q.value = 0.7;
  // Pente de l'aigu : mesuré à pleine charge, le spectre restait presque plat de 250 Hz à
  // 4 kHz — la signature d'un buzzer. Un vrai moteur perd régulièrement de l'énergie
  // au-dessus de 1 à 2 kHz ; ce plateau incliné suffit à l'en rapprocher sans l'étouffer.
  const tilt = actx.createBiquadFilter();
  tilt.type = 'highshelf'; tilt.frequency.value = 2000; tilt.gain.value = -6;
  engineTilt = tilt;
  lowpass.connect(tilt);
  tilt.connect(master);

  fxGain = actx.createGain();
  fxGain.gain.value = 0.9;
  fxGain.connect(preBus);

  // Ligne d'échappement des détonations. Une pétarade n'a pas lieu dans le vide : elle a
  // lieu DANS le tube, dont les résonances lui donnent sa hauteur, son corps et sa longueur.
  // C'est ce tube qui manquait — sans lui, un bruit percussif ne peut sonner que comme une
  // caisse claire, quel que soit le soin mis à le sculpter. Trois pointes étroites sur les
  // modes d'un tube semi-ouvert (f, 3f, 5f), accordées sur la cylindrée dans setEngineProfile.
  exhaustBus = actx.createGain();
  exhaustBus.gain.value = 0.42;   // les résonances en aval rajoutent beaucoup de niveau

  pipeA = actx.createBiquadFilter();
  pipeA.type = 'peaking'; pipeA.frequency.value = 106; pipeA.Q.value = 5; pipeA.gain.value = 10;
  pipeB = actx.createBiquadFilter();
  pipeB.type = 'peaking'; pipeB.frequency.value = 318; pipeB.Q.value = 6; pipeB.gain.value = 7;
  pipeC = actx.createBiquadFilter();
  pipeC.type = 'peaking'; pipeC.frequency.value = 530; pipeC.Q.value = 5; pipeC.gain.value = 4;
  pipeLP = actx.createBiquadFilter();
  pipeLP.type = 'lowpass'; pipeLP.frequency.value = 2600; pipeLP.Q.value = 0.7;

  exhaustBus.connect(pipeA);
  pipeA.connect(pipeB);
  pipeB.connect(pipeC);
  pipeC.connect(pipeLP);
  pipeLP.connect(preBus);

  // LFO de "grogne" : irrégularité grave du ralenti, module le volume moteur
  growlLFO = actx.createOscillator();
  growlLFO.type = 'sine';
  growlLFO.frequency.value = 6.5;
  growlDepth = actx.createGain();
  growlDepth.gain.value = 0;
  growlLFO.connect(growlDepth);
  growlDepth.connect(master.gain);
  growlLFO.start();

  // bus interne moteur : tout le moteur passe par ici avant le filtre principal.
  // Entre les deux, un jeu de résonances fixes (en Hz absolus, pas en multiples du régime)
  // qui joue le rôle du bloc, de la caisse et de la ligne d'échappement : ce sont elles qui
  // donnent un corps au son quand le régime monte, au lieu d'un simple glissando.
  engineSum = actx.createGain();
  engineSum.gain.value = 1;

  engineHP = actx.createBiquadFilter();
  engineHP.type = 'highpass';
  engineHP.frequency.value = 35;
  engineHP.Q.value = 0.7;

  bodyLow = actx.createBiquadFilter();   // le grondement qu'on sent dans la poitrine
  bodyLow.type = 'peaking';
  bodyLow.frequency.value = 92;
  bodyLow.Q.value = 1.1;
  bodyLow.gain.value = 6;

  bodyMid = actx.createBiquadFilter();   // corps du bloc
  bodyMid.type = 'peaking';
  bodyMid.frequency.value = 255;
  bodyMid.Q.value = 1.6;
  bodyMid.gain.value = 4;

  bodyHigh = actx.createBiquadFilter();  // résonance de la ligne d'échappement
  bodyHigh.type = 'peaking';
  bodyHigh.frequency.value = 700;
  bodyHigh.Q.value = 1.2;
  bodyHigh.gain.value = 3.5;

  engineBodyGain = actx.createGain();
  engineBodyGain.gain.value = 1;

  // dispersion cycle à cycle : le niveau de chaque combustion varie autour de 1
  engineJitter = actx.createGain();
  engineJitter.gain.value = 1;
  engineSum.connect(engineJitter);
  engineJitter.connect(engineHP);
  engineHP.connect(bodyLow);
  bodyLow.connect(bodyMid);
  bodyMid.connect(bodyHigh);
  bodyHigh.connect(engineBodyGain);
  engineBodyGain.connect(lowpass);

  // couche bruit (air / echappement)
  noiseNode = actx.createBufferSource();
  noiseNode.buffer = buildNoiseBuffer(actx);
  noiseNode.loop = true;
  noiseFilter = actx.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.frequency.value = 400;
  noiseFilter.Q.value = 0.8;
  noiseGain = actx.createGain();
  noiseGain.gain.value = 0;
  // Le souffle ne coule pas en continu : il sort par bouffées, une par combustion. Un
  // oscillateur joue le même train d'impulsions que le moteur (posé dans setEngineProfile),
  // redressé pour ne garder que les pointes, et ouvre le passage du bruit à chaque allumage.
  // Un bruit constant posé sur une note se lit comme un sifflement de bande ; le même bruit
  // haché au rythme des cylindres se lit comme de l'échappement.
  noiseGate = actx.createGain();
  noiseGate.gain.value = 0.22;
  fireOsc = actx.createOscillator();
  fireOsc.frequency.value = 10;
  const rect = actx.createWaveShaper();
  const rc = new Float32Array(257);
  for(let i=0;i<257;i++){ const x = i / 128 - 1; rc[i] = x > 0 ? x : 0; }
  rect.curve = rc;
  firePulse = rect;
  const gateDepth = actx.createGain();
  gateDepth.gain.value = 1.8;
  fireOsc.connect(rect); rect.connect(gateDepth); gateDepth.connect(noiseGate.gain);
  fireOsc.start();
  // cliquetis mécanique (distribution, injecteurs) : aigu, sec, lui aussi une pointe par
  // combustion. Il contourne le filtre principal, fermé au ralenti — c'est justement au
  // ralenti qu'on l'entend, et c'est lui qui survit sur un petit haut-parleur.
  const tickFilter = actx.createBiquadFilter();
  tickFilter.type = 'bandpass'; tickFilter.frequency.value = 2700; tickFilter.Q.value = 0.8;
  const tickGate = actx.createGain(); tickGate.gain.value = 0;
  const tickDepth = actx.createGain(); tickDepth.gain.value = 1.6;
  rect.connect(tickDepth); tickDepth.connect(tickGate.gain);
  tickGain = actx.createGain(); tickGain.gain.value = 0;
  noiseNode.connect(tickFilter); tickFilter.connect(tickGate); tickGate.connect(tickGain); tickGain.connect(master);
  buildPopBank(actx);
  noiseNode.connect(noiseFilter);
  noiseFilter.connect(noiseGate);
  noiseGate.connect(noiseGain);
  noiseGain.connect(lowpass);
  noiseNode.start();

  // tirages bloqués, un par combustion : niveau (engineJitter) et instant (désaccord des
  // oscillateurs, branché dans setEngineProfile)
  jitterSrc = actx.createBufferSource();
  jitterSrc.buffer = buildJitterBuffer(actx);
  jitterSrc.loop = true;
  jitterAmp = actx.createGain();   jitterAmp.gain.value = 0;
  jitterPitch = actx.createGain(); jitterPitch.gain.value = 0;
  jitterSrc.connect(jitterAmp);   jitterAmp.connect(engineJitter.gain);
  jitterSrc.connect(jitterPitch);
  jitterSrc.start();

  // --- roulement, vent, pluie : ce qui prend le relais quand le moteur s'efface -----------
  fxState.brownBuffer = buildBrownBuffer(actx);
  const road = actx.createBufferSource();
  road.buffer = fxState.brownBuffer; road.loop = true;
  roadFilter = actx.createBiquadFilter();
  roadFilter.type = 'lowpass'; roadFilter.frequency.value = 200; roadFilter.Q.value = 0.8;
  roadGain = actx.createGain(); roadGain.gain.value = 0;
  road.connect(roadFilter); roadFilter.connect(roadGain); roadGain.connect(preBus);
  road.start();

  // vent : deux lectures décalées du même bruit, une par oreille, donc décorrélées
  windGain = actx.createGain(); windGain.gain.value = 0;
  windGain.connect(preBus);
  rainGain = actx.createGain(); rainGain.gain.value = 0;
  rainGain.connect(preBus);
  [-0.8, 0.8].forEach((side, i) => {
    const src = actx.createBufferSource();
    src.buffer = noiseNode.buffer; src.loop = true;
    const bp = actx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.55;
    const pan = makePan(side);
    src.connect(bp); bp.connect(pan); pan.connect(windGain);
    // la pluie part des mêmes lectures : aiguë et large, le crépitement sur le pare-brise
    const rf = actx.createBiquadFilter();
    rf.type = 'highpass'; rf.frequency.value = 2600; rf.Q.value = 0.5;
    const rpan = makePan(side * 0.9);
    src.connect(rf); rf.connect(rpan); rpan.connect(rainGain);
    src.start(0, 0.37 + i * 0.83);
    windFilters.push(bp);
  });

  // Turbo : un sifflement qui monte avec la pression, pas seulement la décharge au lever de
  // pied. Une note pure très aiguë et un filet de bruit étroit autour d'elle.
  turboOsc = actx.createOscillator();
  turboOsc.type = 'sine'; turboOsc.frequency.value = 2000;
  turboGain = actx.createGain(); turboGain.gain.value = 0;
  turboHissFilter = actx.createBiquadFilter();
  turboHissFilter.type = 'bandpass'; turboHissFilter.frequency.value = 2000; turboHissFilter.Q.value = 9;
  turboHissGain = actx.createGain(); turboHissGain.gain.value = 0;
  const turboPan = makePan(0.25);
  turboOsc.connect(turboGain); turboGain.connect(turboPan);
  noiseNode.connect(turboHissFilter); turboHissFilter.connect(turboHissGain); turboHissGain.connect(turboPan);
  turboPan.connect(preBus);
  turboOsc.start();

  // échappement en bruit filtré en peigne : un délai rebouclé sur lui-même, calé sur la
  // période d'allumage réelle (1/firingFreq), transforme le bruit blanc en une série
  // d'harmoniques qui suit le régime — plus organique que des oscillateurs purs, sans
  // ajouter le moindre fichier audio.
  combGainIn = actx.createGain();
  combGainIn.gain.value = 0;
  combDelay = actx.createDelay(0.06); // marge au-dessus de 1/18s, le plancher de firingFreq
  combDelay.delayTime.value = 0.02;
  combLowpass = actx.createBiquadFilter();
  combLowpass.type = 'lowpass';
  combLowpass.frequency.value = 2200;
  combFeedback = actx.createGain();
  // < 1 : boucle stable. Un retour fort creuse des pics très étroits qui glissent avec le
  // régime — l'effet « flanger » d'une accélération de synthé. Modéré, il ne reste qu'un grain.
  combFeedback.gain.value = 0.38;
  noiseNode.connect(combGainIn);
  combGainIn.connect(combDelay);
  combDelay.connect(combLowpass);
  combLowpass.connect(combFeedback);
  combFeedback.connect(combDelay);
  combDelay.connect(engineSum);

  // ?son=ancien dans l'adresse : l'ancienne synthèse seule, pour comparer
  const legacySound = new URLSearchParams(location.search).get('son') === 'ancien';
  if(!legacySound && actx.audioWorklet && typeof AudioWorkletNode !== 'undefined'){
    actx.audioWorklet.addModule(engineProcessorUrl).then(() => {
      engineNode = new AudioWorkletNode(actx, 'vroom-engine', { numberOfInputs: 0, outputChannelCount: [2] });
      engineCoreGain = actx.createGain();
      engineCoreGain.gain.value = 0;
      engineNode.connect(engineCoreGain);
      engineCoreGain.connect(engineSum);
      engineNode.port.postMessage({ profile: ENGINES[currentProfileKey] });
      // le nouveau moteur a déjà sa propre pente : ses fronts ne doivent pas être étouffés
      engineTilt.gain.value = CORE_TILT_DB;
    }).catch(e => console.warn('moteur synthétisé indisponible, tables d\'onde seules', e));
  }

  // LFO "mécanique" : cliquetis de distribution, une bouffée de bruit par combustion.
  // Il ne module plus le corps du moteur : depuis que celui-ci est un vrai train
  // d'impulsions, la pulsation est déjà dans la forme d'onde, la doubler ici la brouillait.
  pulseLFO = actx.createOscillator();
  pulseLFO.type = 'sawtooth';
  pulseLFO.frequency.value = 40;
  pulseDepth = actx.createGain();
  pulseDepth.gain.value = 0;
  pulseLFO.connect(pulseDepth);
  pulseDepth.connect(noiseGain.gain);
  pulseLFO.start();

  setEngineProfile(currentProfileKey);
}

// Rupteur et nitro agissent dans le moteur lui-même, pas par-dessus. Renvoient false tant que
// le moteur synthétisé n'est pas là : à l'appelant de se débrouiller avec le volume.
export function cutIgnition(t, hole, withBang){
  if(!engineNode) return false;
  const p = engineNode.parameters.get('cut');
  p.cancelScheduledValues(t);
  p.setValueAtTime(withBang ? 2 : 1, t);
  p.setValueAtTime(0, t + hole);
  return true;
}
export function boostEngine(t, duration){
  if(!engineNode) return false;
  const p = engineNode.parameters.get('boost');
  p.cancelScheduledValues(t);
  if(duration <= 0){ p.setValueAtTime(0, t); return true; }
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(1, t + 0.09);
  p.setValueAtTime(1, t + duration);
  p.linearRampToValueAtTime(0, t + duration + 0.12);
  return true;
}

function clearOscBank(){
  oscBank.forEach(o => {
    try{ o.osc.stop(); }catch(e){}
    try{ o.osc.disconnect(); o.gain.disconnect(); if(o.pan) o.pan.disconnect(); }catch(e){}
    try{ if(jitterPitch) jitterPitch.disconnect(o.osc.detune); }catch(e){}
  });
  oscBank = [];
}

export function setEngineProfile(key){
  currentProfileKey = key;
  if(!actx) return;
  clearOscBank();
  const profile = ENGINES[key];
  if(engineNode) engineNode.port.postMessage({ profile });

  // le tube d'échappement est accordé sur la cylindrée : plus le moteur est gros, plus la
  // ligne est longue et grave. C'est ce qui fait qu'une pétarade de V8 et une pétarade de
  // 4-cylindres ne claquent pas à la même hauteur.
  if(bodyLow){
    const br = bodyResonances(key, profile);
    [[bodyLow, br.low], [bodyMid, br.mid], [bodyHigh, br.high]].forEach(([f, v]) => {
      f.frequency.value = v[0]; f.gain.value = v[1]; f.Q.value = v[2];
    });
    bodyLowBase = br.low[1];
  }
  if(pipeA){
    const pipeF = profile.pipeHz != null
      ? profile.pipeHz
      : Math.max(70, Math.min(135, 132 - Math.round(profile.cylinders) * 3));
    pipeA.frequency.value = pipeF;
    pipeB.frequency.value = pipeF * 3;
    pipeC.frequency.value = pipeF * 5;
    pipeLP.frequency.value = 1500 + (profile.brightness || 0.8) * 1600;
  }
  // deux exemplaires par timbre (charge / pied levé), avec des calendriers d'allumage
  // légèrement différents et un désaccord de quelques centièmes : les deux trains
  // d'impulsions dérivent lentement l'un par rapport à l'autre, ce qui évite le bourdon figé
  // d'un synthétiseur quand le régime ne bouge plus.
  const seedBase = (Math.round(profile.cylinders) * 7307 + Math.round((profile.roughness || 0) * 1000) * 17 + Math.round(profile.idleRPM)) >>> 0;
  [[true, 0], [true, 1], [false, 2], [false, 3]].forEach(pair => {
    const sharp = pair[0], n = pair[1];
    const osc = actx.createOscillator();
    osc.setPeriodicWave(buildEngineWave(actx, profile, sharp, seedBase + n * 911));
    osc.frequency.value = 10;
    osc.detune.value = (n % 2 ? 1 : -1) * (4 + (profile.roughness || 0) * 10);
    if(jitterPitch) jitterPitch.connect(osc.detune);
    const gain = actx.createGain();
    gain.gain.value = 0;
    // les deux exemplaires de chaque timbre partent un peu à gauche et un peu à droite :
    // leur lente dérive devient un mouvement dans l'espace au lieu d'un battement
    const pan = makePan((n % 2 ? 1 : -1) * 0.3);
    osc.connect(gain);
    gain.connect(pan);
    pan.connect(engineSum);
    osc.start();
    oscBank.push({ osc, gain, sharp, pan });
  });
  // le souffle suit le calendrier d'allumage de CE moteur, irrégularités comprises
  if(fireOsc) fireOsc.setPeriodicWave(buildEngineWave(actx, profile, true, seedBase));
}

// cruiseFade : 1 = phase qui compte (accélération, freinage, changement de rapport),
// ~0.25 = allure constante. Il ne se contente pas de baisser le volume, il assombrit aussi
// le son : le haut du spectre s'efface pendant que la résonance grave est rehaussée, de
// sorte qu'il reste un rombissement sourd sous le plancher au lieu d'un moteur coupé.
export function updateAudio(rpm, throttle, running, profile, cruiseFade){
  if(!actx) return;
  const now = actx.currentTime;
  const cylinders = Math.max(1, Math.round(profile.cylinders));
  // fréquence du cycle complet (deux tours) : c'est la période de la table d'onde, qui
  // contient déjà l'allumage de tous les cylindres
  const cycleFreq = Math.max(3, rpm / 120);
  const firingFreq = Math.max(18, cycleFreq * cylinders);
  const rpmRatio = Math.min(1, rpm / profile.maxRPM);
  const fade = Math.max(0, Math.min(1, cruiseFade));

  // charge moteur : à pied levé l'impulsion est molle et sourde, à pleine charge elle claque.
  // À allure constante on tire volontairement vers le timbre « pied levé », plus discret.
  const load = Math.min(1, throttle * 1.2 + rpmRatio * 0.15) * (0.35 + 0.65 * fade);
  if(fireOsc) fireOsc.frequency.setTargetAtTime(cycleFreq, now, 0.035);
  if(jitterSrc){
    // une valeur par combustion ; marquée au ralenti et pied levé (là où un vrai moteur est
    // le plus irrégulier), presque effacée à haut régime en charge
    jitterSrc.playbackRate.setTargetAtTime(Math.min(4, firingFreq * JITTER_HOLD / actx.sampleRate), now, 0.05);
    const rough = profile.roughness || 0;
    const unsteady = (1 - rpmRatio * 0.75) * (1 - throttle * 0.45);
    // le moteur synthétisé tire déjà ses propres écarts, combustion par combustion
    const jit = engineNode ? 0 : 1;
    jitterAmp.gain.setTargetAtTime(running ? (0.07 + rough * 0.30) * unsteady * jit : 0, now, 0.08);
    jitterPitch.gain.setTargetAtTime(running ? (5 + rough * 22) * unsteady : 0, now, 0.08);   // en cents
  }
  const blend = engineNode ? 0 : 1;
  if(engineNode){
    engineNode.parameters.get('rpm').setTargetAtTime(running ? rpm : 0, now, 0.02);
    engineNode.parameters.get('load').setTargetAtTime(load, now, 0.04);
    engineCoreGain.gain.setTargetAtTime(running ? CORE_LEVEL : 0, now, 0.05);
  }
  oscBank.forEach(o => {
    o.osc.frequency.setTargetAtTime(cycleFreq, now, 0.035);
    const amp = (o.sharp ? load : 1 - load * 0.8) * 0.5 * blend;
    o.gain.gain.setTargetAtTime(running ? amp : 0, now, 0.05);
  });

  // résonances de caisse : fixes en fréquence (elles ne suivent pas le régime), sauf la
  // grave qu'on rehausse à allure constante pour garder le rombissement audible
  if(bodyLow){
    // fréquences posées une fois par moteur (setEngineProfile) ; seule la grave est
    // rehaussée à allure constante, pour garder le rombissement sous le plancher
    bodyLow.gain.setTargetAtTime(bodyLowBase + (1 - fade) * 5, now, 0.15);
  }

  // Filtre principal quasi fixe. Il suivait le régime de 450 à plus de 6 000 Hz : tout le
  // spectre s'ouvrait en même temps que les harmoniques montaient, et l'accélération se
  // lisait comme un balayage de synthétiseur. Dans un vrai moteur, ce sont les harmoniques
  // qui traversent des résonances fixes (bloc, ligne d'échappement) ; seule la charge
  // éclaircit vraiment le timbre. Le régime ne garde qu'une influence modeste.
  const bright = profile.brightness != null ? profile.brightness : 0.8;
  const cutoff = engineNode
    ? (2600 + 2400 * bright) * (0.75 + 0.25 * Math.min(1, throttle))
    : (900 + 2000 * bright) * (0.55 + 0.45 * Math.min(1, throttle)) * (0.82 + 0.30 * rpmRatio);
  lowpass.frequency.setTargetAtTime(cutoff * (0.30 + 0.70 * fade), now, 0.12);

  noiseFilter.frequency.setTargetAtTime(350 + rpmRatio * 2300, now, 0.05);
  // souffle d'admission et cliquetis : ce sont eux qui « claquent » à l'oreille, donc ils
  // s'effacent bien plus vite que le grave quand on tient une allure constante
  const targetNoise = running ? (0.02 + throttle * 0.10 + rpmRatio * 0.05) * fade * fade : 0;
  // cliquetis : surtout au ralenti, où rien d'autre ne le couvre
  if(tickGain){
    const tick = (0.05 + (profile.mechanical || 0) * 0.08) * (1 - Math.min(0.75, rpmRatio * 1.1)) * (0.5 + 0.5 * fade);
    tickGain.gain.setTargetAtTime(running && !engineNode ? tick : 0, now, 0.08);
  }
  noiseGain.gain.setTargetAtTime(engineNode ? 0 : targetNoise, now, 0.08);

  // échappement en peigne : le délai suit la fréquence d'allumage réelle, l'intensité varie
  // selon la rugosité du profil moteur (plus texturé/buzzy pour les mécaniques rugueuses)
  combDelay.delayTime.setTargetAtTime(1 / firingFreq, now, 0.02);
  const combAmt = running ? (0.05 + profile.roughness * 0.22) * (0.3 + throttle * 0.4 + rpmRatio * 0.3) * fade * fade : 0;
  combGainIn.gain.setTargetAtTime(combAmt * (engineNode ? 0 : 1), now, 0.06);

  const targetMaster = running ? (0.26 + rpmRatio * 0.34) * fade : 0;
  master.gain.setTargetAtTime(targetMaster, now, 0.06);


  if(growlDepth){
    // grondement naturel du moteur : fort au ralenti, s'efface avec le régime
    const growlAmt = (profile.growl || 0) * (1 - Math.min(1, rpmRatio * 1.3)) * targetMaster;
    growlDepth.gain.setTargetAtTime(running && !engineNode ? growlAmt * 0.35 : 0, now, 0.05);
  }
  if(pulseLFO && pulseDepth){
    pulseLFO.frequency.setTargetAtTime(firingFreq, now, 0.02);
    const mech = profile.mechanical || 0;
    pulseDepth.gain.setTargetAtTime(running && !engineNode ? mech * 0.18 * fade : 0, now, 0.05);
  }
}

// Tout ce qui n'est pas le moteur : roulement des pneus, vent, pluie, sifflement du turbo.
// Ces couches ne passent PAS par l'atténuation d'allure constante — c'est précisément leur
// rôle de rester quand le moteur s'efface, comme dans une vraie voiture à vitesse stabilisée.
export function updateAmbience(dt, speedKmh, throttle, rpmRatio, running, profile){
  if(!actx || !roadGain) return;
  const now = actx.currentTime;
  const sc = SCENES[sceneState.currentSceneKey] || SCENES.nuit;
  const on = running && synthState.ambienceOn;
  const v = Math.min(1.6, Math.max(0, speedKmh) / 130);

  // roulement : grave, il s'éclaircit et monte à peu près comme la vitesse. Dans l'espace,
  // ni pneus ni air.
  const tyre = sc.space ? 0 : Math.pow(v, 1.1) * 0.42 * (sc.particle === 'rain' ? 1.25 : 1);
  roadFilter.frequency.setTargetAtTime(140 + v * 420, now, 0.2);
  roadGain.gain.setTargetAtTime(on ? tyre : 0, now, 0.25);

  // vent : croît comme le carré de la vitesse, avec des rafales lentes. En montagne et sous
  // l'orage il souffle déjà à l'arrêt.
  windGustTimer -= dt;
  if(windGustTimer <= 0){ windGustTarget = Math.random() * 2 - 1; windGustTimer = 0.6 + Math.random() * 1.8; }
  windGust += (windGustTarget - windGust) * Math.min(1, dt * 1.2);
  const still = sc.particle === 'snow' ? 0.035 : sc.particle === 'rain' ? 0.03 : 0;
  const wind = sc.space || sc.airless ? 0 : (v * v * 0.075 + still) * (1 + windGust * 0.22);
  windFilters.forEach((f, i) => f.frequency.setTargetAtTime((380 + v * 650) * (1 + windGust * (i ? 0.10 : -0.10)), now, 0.3));
  windGain.gain.setTargetAtTime(on ? wind : 0, now, 0.25);

  // pluie : régulière à l'arrêt, plus dense sur le pare-brise quand on roule
  rainGain.gain.setTargetAtTime(on && sc.particle === 'rain' ? 0.045 + v * 0.05 : 0, now, 0.4);

  // turbo : la pression suit la charge avec retard (le temps que la turbine se lance), et
  // retombe d'un coup au lever de pied
  const boostTarget = (running && profile.turbo) ? Math.max(0, throttle - 0.15) * Math.min(1, rpmRatio * 2.2) : 0;
  turboBoost += (boostTarget - turboBoost) * Math.min(1, dt * (boostTarget > turboBoost ? 2.2 : 6));
  const tf = 1500 + turboBoost * 3800 + rpmRatio * 700;
  turboOsc.frequency.setTargetAtTime(tf, now, 0.05);
  turboHissFilter.frequency.setTargetAtTime(tf, now, 0.05);
  turboGain.gain.setTargetAtTime(turboBoost * turboBoost * 0.014, now, 0.05);
  turboHissGain.gain.setTargetAtTime(turboBoost * 0.11, now, 0.05);
}
