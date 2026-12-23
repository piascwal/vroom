// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { sceneState } from '../cockpit/state';
import { visualMps } from './camera';
import { SCENES } from './scenes';

// --- TRAFIC ----------------------------------------------------------------------------
// Des véhicules plus lents apparaissent devant, se rapprochent à la différence de vitesse
// réelle et finissent par sortir de l'écran quand on les double.
const TRAFFIC_MAX = 5;
const TRAFFIC_COLORS = ['#8f2f28', '#2f4d8f', '#7d7f84', '#8a6a2c', '#2f6b4a', '#5a3a6e'];
export const traffic = [];
let trafficTimer = 2;

const RACE_COLORS = ['#d8342f', '#1f4fb4', '#f0a020', '#14805a', '#e8e2d2', '#1c1e24', '#2fb5c8'];
const RACE_ACCENTS = ['#f2f2f2', '#f2c230', '#1c1e24', '#d8342f', '#2fb5c8'];
const SHIP_COLORS = ['#c9d0da', '#8d96a3', '#d9d2c3', '#4a5260', '#b8c2cf'];
const SHIP_ACCENTS = ['#e8622c', '#2fb5c8', '#f2c230', '#d8342f', '#7a5ac9'];
function spawnTraffic(ourKmh){
  // sur un circuit, ce qu'on double est une monoplace : basse, large et vive
  const racing = (SCENES[sceneState.currentSceneKey] || {}).racing === true;
  const truck = !racing && Math.random() < 0.22;
  // dans l'espace, ce qu'on double est un vaisseau en vol stationnaire au-dessus de la piste
  if((SCENES[sceneState.currentSceneKey] || {}).ships){
    traffic.push({
      dist: 120 + Math.random() * 120,
      lane: (Math.random() < 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.3),
      speed: Math.max(8, Math.min(ourKmh - 15, ourKmh - (18 + Math.random() * 50))),
      width: 3.4, height: 1.8, truck: false, ship: true,
      model: Math.floor(Math.random() * 3), phase: Math.random() * Math.PI * 2,
      color: SHIP_COLORS[Math.floor(Math.random() * SHIP_COLORS.length)],
      accent: SHIP_ACCENTS[Math.floor(Math.random() * SHIP_ACCENTS.length)],
      flame: Math.random() < 0.7 ? 'cyan' : 'warm',
    });
    return;
  }
  if(racing){
    traffic.push({
      dist: 110 + Math.random() * 110,
      lane: (Math.random() < 0.5 ? 1 : -1) * (0.30 + Math.random() * 0.28),
      speed: Math.max(8, Math.min(ourKmh - 15, ourKmh - (18 + Math.random() * 45))),
      width: 2.0, height: 1.0, truck: false, racing: true,
      color: RACE_COLORS[Math.floor(Math.random() * RACE_COLORS.length)],
      accent: RACE_ACCENTS[Math.floor(Math.random() * RACE_ACCENTS.length)],
      compound: ['#e8392f', '#f2c230', '#f2f2f2'][Math.floor(Math.random() * 3)],   // tendre, médium, dur
    });
    return;
  }
  if((SCENES[sceneState.currentSceneKey] || {}).rovers){
    // sur la Lune, une jeep lunaire, plus lente encore que le trafic ordinaire
    traffic.push({
      dist: 110 + Math.random() * 110, lane: (Math.random() < 0.7 ? 1 : -1) * (0.46 + Math.random() * 0.08),
      speed: Math.max(8, Math.min(ourKmh - 15, ourKmh - (22 + Math.random() * 45))),
      width: 2.1, height: 1.9, truck: false, rover: true, crew: Math.random() < 0.6 ? 2 : 1,
      color: ['#d9b04a', '#c9ccd2', '#d8793a'][Math.floor(Math.random() * 3)],
    });
    return;
  }
  const bright = (SCENES[sceneState.currentSceneKey] || {}).carColors, colors = bright || TRAFFIC_COLORS;
  traffic.push({
    dist: 110 + Math.random() * 110,                          // mètres devant nous
    lane: (Math.random() < 0.7 ? 1 : -1) * (0.40 + Math.random() * 0.24), // fraction de demi-route
    // toujours plus lents que nous d'au moins ~15 km/h, sinon on ne les rattraperait jamais
    speed: Math.max(8, Math.min(ourKmh - 15, ourKmh - (18 + Math.random() * 45))),
    width: truck ? 2.5 : 1.85,
    height: truck ? 3.1 : 1.42,
    truck,
    color: truck && !bright ? '#4a5058' : colors[Math.floor(Math.random() * colors.length)],
  });
}

export function updateTraffic(dt, ourKmh, running){
  if(!running){ traffic.length = 0; trafficTimer = 2; return; }
  if(ourKmh > 8){
    trafficTimer -= dt;
    if(trafficTimer <= 0){
      if(traffic.length < TRAFFIC_MAX) spawnTraffic(ourKmh);
      trafficTimer = 1.8 + Math.random() * 4.5;
    }
  }
  // le trafic se rapproche à la même échelle visuelle que le décor, sans quoi on doublerait
  // les autres voitures au ralenti pendant que les arbres filent
  const ourMps = visualMps(ourKmh);
  for(let i = traffic.length - 1; i >= 0; i--){
    const v = traffic[i];
    v.dist -= (ourMps - visualMps(v.speed)) * dt;
    // sorti par le bas (doublé) ou repris de la distance jusqu'à disparaître
    if(v.dist < -12 || v.dist > 430) traffic.splice(i, 1);
  }
}
