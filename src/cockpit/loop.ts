// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { debugState, headingState, sceneState, synthState } from './state';
import { ENGINES } from '../engine/profiles';
import { DEFAULT_GEAR_RATIOS } from '../engine/gearbox';
import { physics, stepPhysics } from '../engine/transmission';
import { updateAmbience, updateAudio } from '../audio/synth';
import { spawnLimiterCut, spawnPop, spawnWhoosh } from '../audio/fx';
import { drawGauge, rpmGauge, spdGauge } from '../render/gauges';
import { SCENES } from '../render/scenes';
import { CURVE_FULL_RATE } from '../gps/heading';
import { updateScenery } from '../render/scenery';
import { updateTraffic } from '../render/traffic';
import { drawVision } from '../render/vision';
import { capReadout, capVal, fillBrake, fillGas, gearVal, nitroBtn, rpmStat, spdStat } from '../ui/menus';
import { DECEL_FADE_FLOOR, DECEL_FADE_SPAN, DEFAULT_CRACKLE, DOWNSHIFT_BLIP_FRAC, DOWNSHIFT_BLIP_S, DOWNSHIFT_S, LIMITER_RECOVERY_TIME, NITRO_COOLDOWN, NITRO_KICK_DURATION, SHIFT_PUNCH_S, STEADY_RATE_KMH_S, UPSHIFT_S, drive } from './drive-state';
import { sdPowerBtn, sdPowerLbl, sdRevRpm, workshopOpen } from '../ui/workshop';
import { revPedalBtn } from '../ui/controls';

// ---------------------------------------------------------------------
// 6. BOUCLE PRINCIPALE
// ---------------------------------------------------------------------
let lastT = performance.now();
function loop(t){
  const dt = Math.min(0.05, (t - lastT) / 1000);
  lastT = t;

  const profile = ENGINES[drive.currentEngineKey];
  stepPhysics(dt, profile);

  // changement de rapport : coup de projecteur sonore, et coup de gaz de rattrapage quand on
  // rétrograde — c'est ce petit décrochage de régime, entendu à plein volume, qui fait qu'une
  // rétrogradation s'entend comme telle au lieu de passer inaperçue
  if(physics.running && physics.gear !== drive.prevGearEvent){
    drive.shiftPunchTimer = SHIFT_PUNCH_S;
    if(physics.gear < drive.prevGearEvent) drive.downshiftBlipTimer = DOWNSHIFT_BLIP_S;
    if(physics.speed > 0.5){
      const up = physics.gear > drive.prevGearEvent;
      drive.shiftSlewTimer = up ? UPSHIFT_S : DOWNSHIFT_S;
      drive.shiftSlewRate = Math.abs(physics.rpm - drive.rpmShown) / drive.shiftSlewTimer;
      drive.shiftCut = up ? 1 : 0;
    }
  }
  drive.prevGearEvent = physics.gear;
  if(!physics.running){ drive.shiftPunchTimer = 0; drive.downshiftBlipTimer = 0; }
  drive.shiftPunchTimer = Math.max(0, drive.shiftPunchTimer - dt);
  drive.downshiftBlipTimer = Math.max(0, drive.downshiftBlipTimer - dt);
  const shiftPunch = drive.shiftPunchTimer / SHIFT_PUNCH_S;
  const shiftBlip = drive.downshiftBlipTimer / DOWNSHIFT_BLIP_S;

  // gestion d'état du nitro : actif -> refroidissement -> prêt
  if(drive.nitroState === 'active'){
    drive.nitroTimer -= dt;
    if(drive.nitroTimer <= 0){
      drive.nitroState = 'cooldown';
      drive.nitroTimer = NITRO_COOLDOWN;
      nitroBtn.classList.remove('active');
      nitroBtn.classList.add('cooldown');
    }
  } else if(drive.nitroState === 'cooldown'){
    drive.nitroTimer -= dt;
    if(drive.nitroTimer <= 0){
      drive.nitroState = 'ready';
      nitroBtn.classList.remove('cooldown');
      nitroBtn.classList.add('ready');
    }
  }

  // rebond au rupteur : en dernier rapport, plein gaz contre le plafond de régime,
  // le limiteur coupe réellement les tours par à-coups nets (pas seulement le bruit)
  const topGear = (profile.gearRatios || DEFAULT_GEAR_RATIOS).length;
  // deux façons d'y taper : à fond en dernier rapport, ou coup de gaz maintenu au plancher
  const flatOut = physics.gear === topGear && physics.throttle > 0.5 && physics.rpm >= profile.redline - 30;
  const revvedOut = drive.revPedalHeld && drive.revPedal > 0.96;
  const atLimiter = physics.running && drive.rupteurOn && (flatOut || revvedOut);
  if(atLimiter){
    drive.limiterCooldown -= dt;
    if(drive.limiterCooldown <= 0){
      const hole = spawnLimiterCut(profile.crackle > 0 ? profile.crackle : DEFAULT_CRACKLE, Math.random() < 0.35) || 0.04;
      // petite chute de régime (≈ 5 % de la plage), vite reprise
      const dipMag = (profile.redline - profile.idleRPM) * 0.05;
      // privé d'allumage le régime retombe le temps de la coupure, puis remonte
      drive.limiterFallTimer = hole;
      drive.limiterFallRate = dipMag / hole;
      drive.limiterRecoveryRate = dipMag / LIMITER_RECOVERY_TIME;
      // la coupure suivante attend que l'allumage soit revenu : ≈ 10 à 12 par seconde
      drive.limiterCooldown = hole + 0.045 + Math.random() * 0.02;
    }
  } else {
    drive.limiterCooldown = 0; // prêt à repartir dès le prochain contact du limiteur
  }
  if(drive.limiterFallTimer > 0){
    drive.limiterDipAmount += drive.limiterFallRate * Math.min(dt, drive.limiterFallTimer);
    drive.limiterFallTimer = Math.max(0, drive.limiterFallTimer - dt);
  } else if(drive.limiterDipAmount > 0){
    drive.limiterDipAmount = Math.max(0, drive.limiterDipAmount - drive.limiterRecoveryRate * dt);
  }

  // détection d'allure constante : seules les phases d'accélération et de décélération
  // méritent d'être entendues. Tant que la vitesse reste dans une fenêtre de quelques km/h
  // autour d'une référence, et assez longtemps, on efface le moteur ; dès qu'elle en sort,
  // ou que ça monte/descend franchement, la référence se recale et le son revient aussitôt.
  const rawRate = (physics.speed - drive.prevSteadySpeed) / Math.max(dt, 0.001); // km/h par seconde
  drive.steadySpeedRate += (rawRate - drive.steadySpeedRate) * Math.min(1, dt * 4);
  drive.prevSteadySpeed = physics.speed;

  const leftBand = Math.abs(physics.speed - drive.steadyRefSpeed) > drive.STEADY_BAND_KMH;
  const movingFast = Math.abs(drive.steadySpeedRate) > STEADY_RATE_KMH_S;
  const braking = physics.brake > 0.05;
  const shifted = physics.gear !== drive.prevGearCruise;
  const blip = Math.abs(physics.throttle - drive.prevThrottleCruise) > 0.12; // coup de gaz : audible tout de suite
  if(!physics.running || leftBand || movingFast || braking || shifted || blip){
    drive.steadyRefSpeed = physics.speed;
    drive.steadyTimer = 0;
  } else {
    drive.steadyTimer += dt;
  }
  drive.prevThrottleCruise = physics.throttle;
  drive.prevGearCruise = physics.gear;

  const steady = physics.running && drive.steadyTimer > drive.STEADY_HOLD_S;
  const targetCruiseFade = steady ? drive.STEADY_LEVEL : 1;
  // on s'efface lentement (~1,5 s, ça doit passer inaperçu) mais on revient quasi
  // instantanément dès qu'il se passe quelque chose
  const fadeRate = targetCruiseFade < drive.cruiseFade ? 1.1 : 7;
  drive.cruiseFade += (targetCruiseFade - drive.cruiseFade) * Math.min(1, dt * fadeRate);

  // roulage au pas : purement fonction de la vitesse courante, donc toujours à jour dès
  // qu'on réaccélère — contrairement à l'allure constante, qui a besoin de quelques
  // secondes pour juger qu'on est stabilisé
  if(!physics.running){
    drive.decelRefSpeed = 0;
  } else if(physics.throttle > 0.04){
    drive.decelRefSpeed = physics.speed;                          // on réaccélère : la perte repart de zéro
  } else {
    drive.decelRefSpeed = Math.max(drive.decelRefSpeed, physics.speed);  // pied levé ou frein : on garde le dernier pic
  }
  const decelDrop = Math.max(0, drive.decelRefSpeed - physics.speed);
  const lowSpeedTarget = physics.running
    ? 1 - (1 - DECEL_FADE_FLOOR) * Math.min(1, decelDrop / DECEL_FADE_SPAN)
    : 1;
  drive.lowSpeedFade += (lowSpeedTarget - drive.lowSpeedFade) * Math.min(1, dt * 3);

  // coup de gaz à l'activation du Nitro : un régime affiché/entendu plus haut en plus du
  // vrai boost de vitesse, sans influencer les rapports de boîte — retombe tout seul.
  if(drive.nitroKickTimer > 0) drive.nitroKickTimer = Math.max(0, drive.nitroKickTimer - dt);
  const nitroKickIntensity = physics.running ? drive.nitroKickTimer / NITRO_KICK_DURATION : 0;
  const blipRpm = shiftBlip * (profile.redline - profile.idleRPM) * DOWNSHIFT_BLIP_FRAC;
  // montée et retombée progressives : un coup de gaz instantané sonnerait comme un saut de
  // fréquence, pas comme un moteur qui prend ses tours. La montée est plus vive que la
  // retombée (un moteur libre prend ses tours plus vite qu'il ne les redescend), mais reste
  // assez rapide pour que le son réponde au doigt et pas une seconde plus tard.
  const revTarget = drive.revPedalHeld && physics.running ? 1 : 0;
  drive.revPedal += (revTarget - drive.revPedal) * Math.min(1, dt * (revTarget > drive.revPedal ? 5.5 : 3.5));
  // Pédale au plancher = aiguille à l'entrée de la zone rouge, exactement. On vise l'écart
  // qui reste jusqu'à la zone rouge plutôt qu'une fraction fixe de la plage : le compte est
  // juste à l'arrêt comme en roulant, quel que soit le régime déjà atteint, alors qu'une
  // fraction fixe s'arrêtait avant la zone rouge (4600 sur 5300 avec le moteur par défaut).
  const revRpm = drive.revPedal * Math.max(0, profile.redline - physics.rpm);
  // régime de la boîte rejoint à vitesse bornée pendant un passage, suivi tel quel sinon
  if(drive.shiftSlewTimer > 0 && physics.running){
    drive.shiftSlewTimer = Math.max(0, drive.shiftSlewTimer - dt);
    const gap = physics.rpm - drive.rpmShown, step = drive.shiftSlewRate * dt;
    drive.rpmShown += Math.max(-step, Math.min(step, gap));
    // couple coupé sur les deux premiers tiers d'une montée de rapport, puis remis
    if(drive.shiftCut > 0 && drive.shiftSlewTimer < UPSHIFT_S * 0.35) drive.shiftCut = Math.max(0, drive.shiftCut - dt * 14);
  } else {
    drive.rpmShown = physics.rpm;
    drive.shiftCut = 0;
  }
  // démarrage : silence moteur tant que le lanceur tourne, puis envolée qui retombe
  if(!physics.running){ drive.starterTimer = 0; drive.startFlare = 0; }
  const cranking = drive.starterTimer > 0;
  if(cranking){
    drive.starterTimer -= dt;
    if(drive.starterTimer <= 0) drive.startFlare = 1;
  } else if(drive.startFlare > 0){
    drive.startFlare = Math.max(0, drive.startFlare - dt * 1.5);
  }
  const flareRpm = drive.startFlare * drive.startFlare * profile.idleRPM * 0.9;
  // prise de tours à l'ouverture de la nitro : vive, mais progressive — un saut instantané
  // s'entend comme une note qu'on change, pas comme un moteur qui s'emballe
  const kickT = 1 - nitroKickIntensity;
  const nitroRpm = nitroKickIntensity > 0 ? Math.min(1, kickT / 0.3) * Math.min(1, nitroKickIntensity / 0.7) * (profile.redline - profile.idleRPM) * 0.18 : 0;
  const displayRpm = cranking
    ? 220 + Math.sin(t / 42) * 40
    : Math.min(profile.maxRPM, drive.rpmShown + nitroRpm + blipRpm + revRpm + flareRpm) - drive.limiterDipAmount;

  // micro-variations de régime : un moteur réel ne tient jamais un régime parfaitement fixe,
  // et c'est justement cette instabilité qui distingue un rombissement d'un bourdon de
  // synthétiseur. Elle ne touche que le son, pas les compteurs ni la boîte.
  drive.rpmWanderTimer -= dt;
  if(drive.rpmWanderTimer <= 0){
    drive.rpmWanderTarget = Math.random() * 2 - 1;
    drive.rpmWanderTimer = 0.18 + Math.random() * 0.35;
  }
  drive.rpmWander += (drive.rpmWanderTarget - drive.rpmWander) * Math.min(1, dt * 3.5);
  const wanderDepth = physics.throttle > 0.05 ? 0.004 : 0.009; // plus flottant au ralenti / pied levé
  const audioRpm = Math.max(profile.idleRPM * 0.5, displayRpm * (1 + drive.rpmWander * wanderDepth));

  // virages : cap réel (GPS/boussole) en mode réel, route générée en mode débug.
  let targetCurve;
  if(debugState.debugMode){
    if(physics.speed > 5){
      headingState.simCurveTimer -= dt;
      if(headingState.simCurveTimer <= 0){
        headingState.simCurveTarget = (Math.random() * 2 - 1) * 0.75;
        headingState.simCurveTimer = 4 + Math.random() * 6;
      }
    } else {
      headingState.simCurveTarget = 0;
    }
    headingState.simCurve += (headingState.simCurveTarget - headingState.simCurve) * Math.min(1, dt * 0.35);
    targetCurve = headingState.simCurve;
  } else if(headingState.headingTargetDeg != null){
    // rattrapage borné : la caméra suit le cap réel sans jamais dépasser une vitesse de
    // rotation plausible, ce qui lisse un relevé GPS pauvre en fréquence au lieu de le
    // subir tel quel — et ce rattrapage tourne à chaque image, pas seulement à l'arrivée
    // d'un nouveau relevé
    const MAX_TURN_RATE = 45; // deg/s
    const diff = headingState.headingTargetDeg - headingState.headingFollowed;
    const step = Math.max(-MAX_TURN_RATE * dt, Math.min(MAX_TURN_RATE * dt, diff));
    headingState.headingFollowed += step;
    headingState.headingRate = dt > 0 ? step / dt : 0;
    targetCurve = Math.max(-1, Math.min(1, headingState.headingRate / CURVE_FULL_RATE));
  } else {
    headingState.headingRate = 0;
    targetCurve = 0;
  }
  headingState.roadCurve += (targetCurve - headingState.roadCurve) * Math.min(1, dt * 1.6);
  // cap cumulé : en réel il suit la rotation mesurée, en débug la courbure simulée. C'est
  // lui qui tient le paysage en place pendant que la voiture tourne.
  headingState.worldHeading += (debugState.debugMode ? headingState.simCurve * CURVE_FULL_RATE : headingState.headingRate) * dt;

  updateScenery(dt, physics.speed);
  updateTraffic(dt, physics.speed, physics.running);

  // pendant le coup de gaz, l'impulsion doit aussi claquer (charge moteur), pas seulement monter
  // nitro : le moteur passe en pleine charge, timbre dur et plein volume, quoi que fasse la pédale
  const nitroOn = physics.running && drive.nitroState === 'active' ? 1 : 0;
  const audioThrottle = Math.max(physics.throttle * (1 - drive.shiftCut), shiftBlip * 0.85, drive.revPedal, drive.startFlare * 0.6, nitroOn);
  // le coup de gaz est une demande explicite de l'utilisateur : il passe devant l'atténuation
  // d'allure constante comme devant celle de décélération, sinon donner un coup de gaz à
  // l'arrêt (le cas même où ces deux atténuations sont au plus bas) ne s'entendrait presque pas
  updateAudio(audioRpm, audioThrottle, physics.running && !cranking, profile, Math.max(drive.cruiseFade * drive.lowSpeedFade, shiftPunch, drive.revPedal, drive.startFlare, nitroOn));
  updateAmbience(dt, physics.speed, audioThrottle, Math.min(1, audioRpm / profile.maxRPM), physics.running && !cranking, profile);

  // pétarade / rupteur : un seul comportement, identique pour tous les moteurs, piloté uniquement par le bouton dédié
  const effectiveCrackle = drive.rupteurOn ? (profile.crackle > 0 ? profile.crackle : DEFAULT_CRACKLE) : 0;
  if(physics.running && effectiveCrackle > 0){
    const overrun = physics.throttle < 0.2 && physics.rpm > profile.idleRPM + (profile.redline - profile.idleRPM) * 0.22;
    // Des salves, pas un métronome : quelques coups rapprochés, puis un silence de longueur
    // variable. Juste après le lever de pied les gaz imbrûlés abondent, les salves sont
    // nourries et serrées ; elles s'espacent et s'affaiblissent à mesure que le régime retombe.
    synthState.popCooldown -= dt;
    if(overrun){
      synthState.overrunTime += dt;
      if(synthState.popCooldown <= 0){
        const fresh = Math.max(0, 1 - synthState.overrunTime / 2.5);
        const rpmFrac = (physics.rpm - profile.idleRPM) / Math.max(1, profile.redline - profile.idleRPM);
        spawnPop(effectiveCrackle * (0.55 + 0.45 * fresh), { level: 0.75 + 0.35 * Math.min(1, rpmFrac) });
        if(synthState.popBurst > 0){
          synthState.popBurst--;
          synthState.popCooldown = 0.04 + Math.random() * 0.10;
        } else {
          synthState.popBurst = Math.floor(Math.random() * (1 + effectiveCrackle * 4 * (0.35 + fresh)));
          synthState.popCooldown = (0.18 + Math.random() * 0.75) * (1.35 - effectiveCrackle * 0.6) * (1 + synthState.overrunTime * 0.25);
        }
      }
    } else {
      synthState.overrunTime = 0;
      synthState.popBurst = 1;                       // la première salve après le lever de pied est double
      synthState.popCooldown = Math.min(synthState.popCooldown, 0.05 + Math.random() * 0.12);
    }
  }
  // anti-lag : pétarade au changement de rapport, activable sur tous les moteurs
  if(physics.running && drive.antilagOn && physics.gear !== synthState.prevGear){
    const baseCrackle = profile.crackle > 0 ? profile.crackle : DEFAULT_CRACKLE;
    // décharge anti-lag : plus longue, plus grave et plus fournie qu'un crépitement de lever de pied
    spawnPop(baseCrackle, { weight: profile.antilagWeight != null ? profile.antilagWeight : 1.8, level: 1.15 });
  }
  synthState.prevGear = physics.gear;
  // anti-lag turbo : souffle de décharge au lâcher brusque de l'accélérateur
  if(physics.running && profile.turbo && synthState.prevThrottleVal > 0.55 && physics.throttle < 0.2){
    spawnWhoosh();
  }
  synthState.prevThrottleVal = physics.throttle;

  synthState.popFlash = Math.max(0, synthState.popFlash - dt * 3.2); // décroissance du flash visuel de pétarade

  const gaugeCommon = { running: physics.running, sweep: physics.speed < 1, dt, scene: SCENES[sceneState.currentSceneKey] };
  drawGauge(rpmGauge, { ...gaugeCommon, value: displayRpm, max: Math.ceil(profile.maxRPM/1000)*1000, redlineStart: profile.redline, majorStep: 1000, isSpeed:false, flash: synthState.popFlash });
  drawGauge(spdGauge, { ...gaugeCommon, value: physics.speed, max: 240, redlineStart: null, majorStep: 20, isSpeed:true });
  drawVision(physics.speed, physics.throttle, physics.running, dt, nitroKickIntensity, headingState.roadCurve);

  // témoin de cap : en conduite réelle, il dit tout de suite si les virages ont une source
  // (et laquelle), au lieu de laisser deviner pourquoi la route reste droite
  capReadout.hidden = debugState.debugMode;
  if(!debugState.debugMode){
    capVal.textContent = headingState.lastHeadingDeg == null
      ? 'aucun'
      : Math.round(headingState.lastHeadingDeg) + '° ' + (headingState.headingSource === 'gps' ? 'GPS' : headingState.headingSource === 'trajet' ? 'trajet' : 'boussole');
  }

  // moteur coupé : la pédale ne peut rien faire, elle s'efface pour le dire
  revPedalBtn.classList.toggle('idle-off', !physics.running);

  // banc d'essai de l'atelier : état du démarreur et régime, tant que l'écran est ouvert
  if(workshopOpen){
    sdPowerBtn.classList.toggle('on', physics.running);
    sdPowerLbl.textContent = physics.running ? 'Couper' : 'Démarrer';
    sdRevRpm.textContent = Math.round(displayRpm);
  }

  gearVal.textContent = physics.speed < 0.5 && !physics.running ? '-' : (physics.speed < 0.5 ? 'N' : physics.gear);
  spdStat.textContent = Math.round(physics.speed) + ' km/h';
  rpmStat.textContent = Math.round(displayRpm) + ' tr/min';
  fillGas.style.height = (physics.throttle*100) + '%';
  fillBrake.style.height = (physics.brake*100) + '%';

  requestAnimationFrame(loop);
}

// Branchements exécutés une fois tous les modules chargés (appelé par main.ts).
export function startLoop(){
  requestAnimationFrame(loop);
}
