// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { debugState, geoState } from '../cockpit/state';
import { physics } from '../engine/transmission';
import { startGeoWatch, stopGeoWatch } from '../gps/geo';
import { actx, initAudio } from '../audio/synth';
import { STARTER_S, spawnNitro, spawnStarter, stopNitro } from '../audio/fx';
import { startCompass } from '../gps/heading';
import { antilagBtn, nitroBtn, pedalBrake, pedalGas, powerBtn, rupteurBtn } from './menus';
import { NITRO_DURATION, NITRO_KICK_DURATION, drive } from '../cockpit/drive-state';
import { sdRevBtn } from './workshop';

// Deux commandes pour un même coup de gaz : la pédale du cockpit et le bouton du banc
// d'essai, jamais visibles en même temps. Les deux se relâchent aussi quand le doigt ou la
// souris quitte la commande, sinon un glissement laisserait le moteur bloqué en montée.
export const revPedalBtn = document.getElementById('revPedalBtn');
export function holdRev(on){
  drive.revPedalHeld = on;
  sdRevBtn.classList.toggle('held', on);
  revPedalBtn.classList.toggle('held', on);
}
function bindRevControl(el){
  el.addEventListener('mousedown', e => { e.preventDefault(); holdRev(true); });
  el.addEventListener('touchstart', e => { e.preventDefault(); holdRev(true); }, {passive:false});
  ['mouseup','mouseleave','touchend','touchcancel'].forEach(ev =>
    el.addEventListener(ev, e => { e.preventDefault(); holdRev(false); }));
}

function setPedal(kind, active){
  if(!debugState.debugMode) return; // en mode réel, throttle/brake sont déduits de la vitesse GPS
  if(kind==='gas'){ physics.throttle = active ? 1 : 0; }
  if(kind==='brake'){ physics.brake = active ? 1 : 0; }
}
function bindPedal(el, kind){
  const press = e => { e.preventDefault(); setPedal(kind, true); };
  const release = e => { e.preventDefault(); setPedal(kind, false); };
  el.addEventListener('mousedown', press);
  el.addEventListener('touchstart', press, {passive:false});
  ['mouseup','mouseleave','touchend','touchcancel'].forEach(ev => el.addEventListener(ev, release));
}

// Branchements exécutés une fois tous les modules chargés (appelé par main.ts).
export function initControls(){
  bindRevControl(sdRevBtn);
  bindRevControl(revPedalBtn);

  rupteurBtn.classList.toggle('on', drive.rupteurOn);
  rupteurBtn.addEventListener('click', () => {
    drive.rupteurOn = !drive.rupteurOn;
    rupteurBtn.classList.toggle('on', drive.rupteurOn);
  });

  antilagBtn.classList.toggle('on', drive.antilagOn);
  antilagBtn.addEventListener('click', () => {
    drive.antilagOn = !drive.antilagOn;
    antilagBtn.classList.toggle('on', drive.antilagOn);
  });


  nitroBtn.addEventListener('click', () => {
    initAudio();
    if(actx.state === 'suspended') actx.resume();
    if(drive.nitroState === 'ready' && physics.running){
      drive.nitroState = 'active';
      drive.nitroTimer = NITRO_DURATION;
      physics.speed = Math.min(235, physics.speed + 22); // coup de fouet instantané, sensation de shove immédiat
      spawnNitro(NITRO_DURATION);
      drive.nitroKickTimer = NITRO_KICK_DURATION; // pic de régime affiché + route qui défile à l'envers, en plus du vrai boost
      nitroBtn.classList.remove('ready');
      nitroBtn.classList.add('active');
    }
  });
  bindPedal(pedalGas, 'gas');
  bindPedal(pedalBrake, 'brake');

  window.addEventListener('keydown', e => {
    if(e.key === 'ArrowUp') setPedal('gas', true);
    if(e.key === 'ArrowDown') setPedal('brake', true);
  });
  window.addEventListener('keyup', e => {
    if(e.key === 'ArrowUp') setPedal('gas', false);
    if(e.key === 'ArrowDown') setPedal('brake', false);
  });

  powerBtn.addEventListener('click', () => {
    initAudio();
    if(actx.state === 'suspended') actx.resume();
    physics.running = !physics.running;
    powerBtn.classList.toggle('on', physics.running);
    if(physics.running){
      drive.starterTimer = STARTER_S;
      spawnStarter();
      if(!debugState.debugMode){
        geoState.smoothedGpsSpeed = physics.speed;
        geoState.prevSpeedForAccel = physics.speed;
        startGeoWatch();
        startCompass(); // le clic sert de geste utilisateur pour l'autorisation boussole iOS
      }
    } else {
      physics.throttle = 0; physics.brake = 0;
      stopNitro();
      drive.nitroState = 'ready'; drive.nitroTimer = 0;
      nitroBtn.classList.remove('active', 'cooldown');
      nitroBtn.classList.add('ready');
      stopGeoWatch();
    }
  });
}
