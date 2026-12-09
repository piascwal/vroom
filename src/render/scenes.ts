// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { sceneState } from '../cockpit/state';
import { panoClouds, panoLights, panoMesa, panoNight, panoRainShafts, panoRidge, panoSkyline, panoStands } from './landscapes';
import { panoSpace } from './space';

// ---------------------------------------------------------------------
// 4d. SCÈNES — même route, décors et météo différents
// ---------------------------------------------------------------------
// Chaque scène ne décrit que ce qui change : les couleurs du ciel, du sol et de la route,
// le type de particules (traînées de vitesse, flocons, pluie, poussière), une silhouette
// d'horizon et une brume. La géométrie de la route, elle, est commune.
export const SCENES = {
  nuit: {
    name: 'Nuit', horizon: 0.38,
    sky: ['#03050b', '#081020', '#142038', '#24324e'], ground: '#0a0d0c',
    road: ['#1b1e23', '#0c0e11'], edge: 'rgba(222,226,232,0.78)', dash: 'rgba(228,230,236,0.78)',
    glow: '255,220,180', glowStrength: 0, particle: 'streak', particleRGB: [190, 200, 220],
    haze: null, decor: null, sun: null, carLight: 1,
    props: ['fir', 'fir', 'oak', 'oak', 'shrub', 'shrub', 'shrub'], nearSparse: 0.6,
    // bois, prés clôturés, hameau aux fenêtres allumées
    zoneLen: 520,
    zones: [
      { name: 'bois', props: ['fir', 'fir', 'fir', 'oak', 'shrub'], sparse: 0.85 },
      { name: 'prés', props: ['shrub', 'oak', 'haybale', 'shrub', 'barn', 'haybale', 'oak'], sparse: 0.35,
        rows: [{ kind: 'fence', every: 3.1, lat: 6.2, from: 40, to: 60, segment: 45, keep: 0.4 }] },
      { name: 'hameau', props: ['house', 'oak', 'shrub', 'mailbox', 'fir', 'house', 'shrub', 'barn', 'haybale', 'oak'], sparse: 0.42,
        signs: [{ kind: 'townsign', at: 20 }, { kind: 'speedsign', at: 45, variant: 0 }, { kind: 'speedsign', at: 500, variant: 1, side: -1 }] },
      { name: 'lisière', props: ['oak', 'oak', 'fir', 'shrub', 'shrub', 'shrub'], sparse: 0.6 },
    ],
    propsFar: ['fir', 'fir', 'oak', 'fir', 'oak'], farSparse: 0.9,
    foliage: ['#141d16', '#0f1712'], propDark: '#2a2f36', propStone: '#3a3f46', trunk: '#241a12',
    // --- rendu détaillé ---
    // La « brume » est ici l'obscurité : ce que les phares n'atteignent pas retombe dans le
    // noir, d'autant plus vite que l'objet est loin du bord de la route.
    fog: { color: '#05070c', start: 4, end: 95, max: 0.93, lateral: 2.3 },
    lines: true, dark: { reach: 55, a: 0.88 },
    studs: { every: 12, phase: 6, range: 210, lats: [[0, '255,236,190']] },
    rows: [{ kind: 'delineator', every: 50, lat: 5.0 }],
    verge: { w: 1.0, color: '#121612' },
    groundTex: { cell: 8, rows: 18, cols: 8, light: '70,80,60', dark: '0,0,0', contrast: 0.22,
      speck: { n: 2, colors: ['#232a1e', '#2c3324', '#1a2016'], tuft: 0.55 } },
    art: { leaf: '#1d3224', leafLit: '#41633f', trunk: '#3a2d22', shadow: '0,0,0', post: '#d6d8dc',
      wall: '#3a3d42', roof: '#22201f', hay: '#4a4130', hayDark: '#2a241a', rim: '#5a5038', barn: '#3a2420', barnRoof: '#25272b', fenceWood: '#3a3028', lit: true, door: '#22180f', shutters: '#2c3430' },
    pano(g, span, h){
      panoNight(g, span, h, { seed: 5, starDensity: 900, moon: { u: 0.30, v: 0.20, r: 0.04 } });
      panoClouds(g, span, h, { seed: 29, count: 5, y0: 0.28, y1: 0.62, w0: 1.4, w1: 2.8, thick: 0.045, light: '110,126,156', dark: '20,26,40', alpha: 0.20 });
      panoRidge(g, span, h, { seed: 12, cells: 5, oct: 4, base: 0.05, amp: 0.20, light: 1, relief: 0.35,
        lit: '#1c2536', shadow: '#0f1520', foot: '#0c1018', haze: 0.4 });
      panoLights(g, span, h, { seed: 8, clusters: 14, per: 6, y0: 0.88, y1: 0.97, spread: 0.08, rgb: '255,196,120' });
      panoRidge(g, span, h, { seed: 3, cells: 9, oct: 4, base: 0.02, amp: 0.06, trees: 0.07, light: 1, relief: 0.4, grainAmt: 0.3,
        lit: '#0d130f', shadow: '#070a09', foot: '#070908', haze: 0.2 });
    },
  },
  montagne: {
    name: 'Montagne', horizon: 0.40,
    sky: ['#4f76a4', '#8fb0cf', '#d9e6ef'], ground: '#e4ebf2',
    road: ['#565c64', '#33383f'], edge: 'rgba(238,242,248,0.86)', dash: 'rgba(244,246,250,0.9)',
    glow: '255,255,255', glowStrength: 0, particle: 'snow', particleRGB: [255, 255, 255],
    haze: 'rgba(207,221,232,0.9)', decor: 'peaks', sun: null, carLight: 0.5,
    props: ['snowfir', 'snowfir', 'snowfir', 'snowfir', 'baretree', 'rock', 'snowpole'],
    zoneLen: 600,
    zones: [
      { name: 'forêt', props: ['snowfir', 'snowfir', 'snowfir', 'snowfir', 'rock', 'snowpole'], sparse: 0.9 },
      { name: 'alpage', props: ['rock', 'baretree', 'snowpole', 'snowfir', 'rock', 'chalet', 'snowfir'], sparse: 0.35,
        rows: [{ kind: 'fence', every: 3.1, lat: 6.5, from: 60, to: 80, segment: 50, keep: 0.5 }] },
      { name: 'station', props: ['chalet', 'snowfir', 'snowfir', 'snowpole', 'rock', 'chalet', 'snowfir', 'baretree'], sparse: 0.5,
        signs: [{ kind: 'townsign', at: 20 }, { kind: 'speedsign', at: 45, variant: 0 }] },
    ],
    propsFar: ['snowfir', 'snowfir', 'snowfir', 'snowfir', 'baretree', 'rock'],
    foliage: ['#24382b', '#1b2c21'], propDark: '#4c5560', propStone: '#8d97a3', snowy: true, trunk: '#2e2419',
    // --- rendu détaillé ---
    fog: { color: '#cfdde9', start: 25, end: 520, max: 0.86 },
    lines: true,
    verge: { w: 1.3, color: '#f1f5f9' },
    groundTex: { cell: 11, rows: 22, cols: 8, light: '255,255,255', dark: '104,134,172', contrast: 0.20,
      speck: { n: 2, colors: ['#c3cfdc', '#aebccb', '#9aa9ba', '#7d8068'], tuft: 0.22 } },
    art: { leaf: '#182c25', leafLit: '#33523f', snow: '#f5f8fc', snowShade: '#b3c5db', trunk: '#3b2d23',
      bark: '#4a4038', barkLit: '#8d8378', rock: '#5e6771', rockLit: '#a2abb5', shadow: '52,78,118',
      fenceWood: '#5a4634', chaletWood: '#7a5236', chaletStone: '#8d8f92' },
    // trois plans de relief, du plus lointain (pâle, presque de la couleur du ciel) au plus
    // proche (sombre, boisé) : c'est leur étagement qui donne la distance
    pano(g, span, h){
      panoClouds(g, span, h, { seed: 41, count: 11, y0: 0.08, y1: 0.40, w0: 0.7, w1: 1.9, thick: 0.16, light: '255,255,255', dark: '176,194,214', alpha: 0.5 });
      panoRidge(g, span, h, { seed: 7, cells: 5, oct: 5, ridged: true, sharp: 1.3, base: 0.20, amp: 0.62, light: 1, relief: 0.5,
        lit: '#a9bccf', shadow: '#8097b1', foot: '#cfdde9', haze: 0.85, snow: { line: 0.36, vary: 0.10, lit: '#f6f9fc', shadow: '#b4c7dc' } });
      panoClouds(g, span, h, { seed: 97, count: 5, y0: 0.50, y1: 0.66, w0: 1.2, w1: 2.4, thick: 0.07, light: '244,248,252', dark: '200,214,228', alpha: 0.38 });
      panoRidge(g, span, h, { seed: 23, cells: 7, oct: 5, ridged: true, sharp: 1.15, base: 0.10, amp: 0.50, light: 1, relief: 0.75,
        lit: '#8496a8', shadow: '#4f6278', foot: '#b9cadb', haze: 0.7, snow: { line: 0.27, vary: 0.11, lit: '#eef3f8', shadow: '#9db2ca' } });
      panoRidge(g, span, h, { seed: 51, cells: 9, oct: 4, base: 0.035, amp: 0.15, trees: 0.022, light: 1, relief: 0.5, grainAmt: 0.7,
        lit: '#5b7480', shadow: '#2c4350', foot: '#a4b9cb', haze: 0.55 });
    },
  },
  sunset: {
    name: 'Coucher de soleil', horizon: 0.40,
    sky: ['#171230', '#352049', '#7c3656', '#cb5b48', '#f2914a', '#ffcf7f'], ground: '#5a3a24',
    road: ['#5a443c', '#1e1614'], edge: 'rgba(255,214,170,0.75)', dash: 'rgba(255,236,210,0.8)',
    glow: '255,175,85', glowStrength: 0, particle: 'streak', particleRGB: [255, 190, 120],
    haze: null, decor: null, sun: { y: -0.004, r: 0.058, color: '#fff2cc', halo: '255,168,92', follow: 0.25 },
    carLight: 0.8,
    props: ['stonepine', 'tcypress', 'tcypress', 'haybale', 'haybale', 'shrub'], nearSparse: 0.55,
    zoneLen: 560,
    zones: [
      { name: 'allée de cyprès', props: ['tcypress', 'tcypress', 'tcypress', 'shrub'], sparse: 0.9 },
      { name: 'moissons', props: ['haybale', 'haybale', 'haybale', 'stonepine', 'shrub'], sparse: 0.45 },
      { name: 'mas', props: ['farmhouse', 'tcypress', 'tcypress', 'stonepine', 'haybale', 'shrub', 'tcypress'], sparse: 0.45,
        rows: [{ kind: 'fence', every: 3.1, lat: 6.0, from: 120, to: 300, segment: 40, keep: 0.5 }] },
      { name: 'pins parasols', props: ['stonepine', 'stonepine', 'tcypress', 'shrub'], sparse: 0.6 },
    ],
    propsFar: ['stonepine', 'tcypress', 'tcypress', 'stonepine', 'haybale'], farSparse: 0.85,
    foliage: ['#241726', '#180f1b'], propDark: '#1a1220', propStone: '#2a1e28', trunk: '#150d18',
    // --- rendu détaillé ---
    fog: { color: '#d07a4c', start: 30, end: 620, max: 0.72 },
    lines: true,
    mirage: { color: '#ffc27e', depth: 0.16, a: 0.55 },   // le soleil se reflète sur le bitume
    longShadows: { k: 3.4, a: 0.34, rgb: '40,18,24' },
    verge: { w: 1.0, color: '#6a4628' },
    groundTex: { cell: 10, rows: 20, cols: 8, light: '255,184,104', dark: '40,18,10', contrast: 0.16,
      speck: { n: 3, colors: ['#8a5e30', '#a3743c', '#6b4424'], tuft: 0.6 } },
    art: { leaf: '#2a1d1c', rim: '#c9824a', trunk: '#24160f', shadow: '30,12,16', leafLit: '#5a3a26',
      hay: '#c58a3e', hayDark: '#7a4f24', wall: '#b9744a', roof: '#7e3424', fenceWood: '#4a2e20' },
    pano(g, span, h){
      panoClouds(g, span, h, { seed: 44, count: 6, y0: 0.18, y1: 0.62, w0: 1.6, w1: 3.2, thick: 0.045, light: '255,168,118', dark: '94,46,86', alpha: 0.5 });
      panoRidge(g, span, h, { seed: 21, cells: 4, oct: 4, base: 0.05, amp: 0.20, light: 1, relief: 0.2,
        lit: '#9a4f5c', shadow: '#8a4658', foot: '#e08c5a', haze: 0.7 });
      panoRidge(g, span, h, { seed: 64, cells: 7, oct: 4, base: 0.03, amp: 0.10, light: 1, relief: 0.2,
        lit: '#5c2c46', shadow: '#4e2440', foot: '#b6644c', haze: 0.5 });
      panoRidge(g, span, h, { seed: 17, cells: 11, oct: 3, base: 0.015, amp: 0.035, trees: 0.06, light: 1, relief: 0.2, grainAmt: 0.2,
        lit: '#2c1626', shadow: '#26121f', foot: '#5a2c2c', haze: 0.25 });
    },
  },
  desert: {
    name: 'Désert', horizon: 0.40,
    sky: ['#2659a6', '#5f9bd2', '#b9d3e4', '#efe4cc'], ground: '#d3aa70',
    road: ['#6a645b', '#3b3731'], edge: 'rgba(246,244,236,0.9)', dash: 'rgba(238,190,64,0.92)',
    glow: '255,240,200', glowStrength: 0, particle: 'dust', particleRGB: [220, 194, 146],
    haze: 'rgba(240,220,170,0.8)', sun: null, carLight: 0.45,
    props: ['saguaro', 'saguaro', 'scrub', 'scrub', 'scrub', 'redrock', 'pricklypear'], nearSparse: 0.55,
    zoneLen: 650,
    zones: [
      { name: 'cactus', props: ['saguaro', 'saguaro', 'scrub', 'pricklypear', 'scrub'], sparse: 0.6 },
      { name: 'rochers', props: ['redrock', 'redrock', 'scrub', 'redrock', 'scrub'], sparse: 0.5 },
      { name: 'désolation', props: ['scrub', 'scrub', 'shack', 'billboard', 'redrock'], sparse: 0.25,
        signs: [{ kind: 'speedsign', at: 30, variant: 1 }] },
    ],
    propsFar: ['saguaro', 'scrub', 'redrock', 'saguaro', 'scrub', 'redrock'], farSparse: 0.8,
    foliage: ['#4d6b40', '#3e5836'], propDark: '#7a6440', propStone: '#a08050', trunk: '#4a3a22',
    // --- rendu détaillé ---
    fog: { color: '#ebdfc8', start: 40, end: 800, max: 0.62 },
    lines: true, mirage: '#cfe0ea',
    poles: { lat: 10.5, every: 48, sag: 0.9 },
    verge: { w: 0.9, color: '#b99b6e' },
    roadDust: { w: 0.35, color: 'rgba(214,178,124,0.55)' },
    groundTex: { cell: 9, rows: 22, cols: 9, light: '252,230,186', dark: '150,98,52', contrast: 0.15,
      speck: { n: 3, colors: ['#9a7a52', '#b39468', '#7d6a45', '#707848'], tuft: 0.35 } },
    art: { cactus: '#5a8a4c', cactusLit: '#93ba76', cactusDark: '#2c4a2b', scrubDark: '#4a5232', scrubLit: '#a8ac72',
      rock: '#a5583a', rockLit: '#dc9562', rockDark: '#6a3322', wood: '#5f4632', woodLit: '#9c7c5c',
      pearLit: '#a3c67c', shadow: '112,72,36' },
    pano(g, span, h){
      panoClouds(g, span, h, { seed: 61, count: 4, y0: 0.18, y1: 0.42, w0: 1.6, w1: 3.0, thick: 0.035, light: '255,255,255', dark: '220,230,238', alpha: 0.22 });
      panoMesa(g, span, h, { seed: 19, cells: 6, thr: 0.44, soft: 0.05, base: 0.04, talus: 0.12, top: 0.32, rough: 0.03,
        lit: '#cdb0a2', shadow: '#a8909a', foot: '#e8dac5', band: '120,80,80' });
      panoMesa(g, span, h, { seed: 33, cells: 9, thr: 0.50, soft: 0.035, base: 0.02, talus: 0.07, top: 0.22, rough: 0.04,
        lit: '#dc8d58', shadow: '#954b33', foot: '#e3c79d', band: '90,40,25' });
      panoRidge(g, span, h, { seed: 71, cells: 12, oct: 3, base: 0.02, amp: 0.05, trees: 0.012, light: 1, relief: 1.2, grainAmt: 0.2,
        lit: '#edca96', shadow: '#bb905f', foot: '#e3cba0', haze: 0.3 });
    },
  },
  circuit: {
    name: 'Circuit F1', horizon: 0.37,
    sky: ['#2b68b2', '#78aedb', '#d3e5f2'], ground: '#4a8a3c',
    road: ['#4a4e55', '#26282d'], edge: 'rgba(255,255,255,0.92)', dash: null,
    glow: '255,250,235', glowStrength: 0, particle: 'streak', particleRGB: [235, 240, 248],
    haze: 'rgba(195,218,238,0.7)', sun: null,   // soleil de midi, au-dessus du cadre
    carLight: 0.35, kerb: true, racing: true,
    props: ['tyrestack', 'tyrestack', 'marshal'], nearSparse: 0.3,
    propsFar: ['poplar', 'poplar', 'poplar', 'roundtree', 'roundtree', 'lighttower'], farSparse: 0.75,
    foliage: ['#e8ecf0', '#d8dee6'], propDark: '#9aa3ad', propStone: '#c8ced6',
    // --- rendu détaillé ---
    fog: { color: '#cfe0ee', start: 80, end: 900, max: 0.55 },
    lines: true, crispEdge: true, boards: true,
    rubber: { lat: -0.4, w: 1.1 },
    verge: { w: 1.4, color: '#3e9c4f' },                 // gazon synthétique au-delà du vibreur
    mow: { len: 9, rgb: '235,255,200', a: 0.085 },
    groundTex: { cell: 13, rows: 18, cols: 7, light: '200,235,150', dark: '20,60,25', contrast: 0.09,
      speck: { n: 1, colors: ['#3b7a30', '#5f9c46', '#2f6428'], tuft: 0.6 } },
    wall: { lat: 9.6, h: 1.0, fence: 3.4, panel: 12, color: '#c6cad0', cap: '#eceef0',
      mesh: 'rgba(58,66,76,0.22)', post: '#68707a',
      ads: ['#d8342f', '#1f5fb4', '#f2c230', '#1d1e22', '#e9eaec', '#14905a'],
      ink: ['#ffffff', '#f2c230', '#1d1e22', '#f2c230', '#d8342f', '#ffffff'] },
    art: { leaf: '#2c5530', leafLit: '#76a656', trunk: '#4a3a2c', shadow: '24,56,24',
      steel: '#9aa3ad', steelDark: '#4f575f' },
    pano(g, span, h){
      panoClouds(g, span, h, { seed: 13, count: 12, y0: 0.10, y1: 0.58, w0: 0.45, w1: 1.3, thick: 0.24, light: '255,255,255', dark: '186,204,224', alpha: 0.78 });
      panoRidge(g, span, h, { seed: 77, cells: 4, oct: 4, base: 0.05, amp: 0.17, light: 1, relief: 0.4,
        lit: '#94adbf', shadow: '#7896ab', foot: '#c7dae8', haze: 0.8 });
      panoRidge(g, span, h, { seed: 5, cells: 8, oct: 4, base: 0.03, amp: 0.05, trees: 0.07, light: 1, relief: 0.6, grainAmt: 0.5,
        lit: '#5a8a58', shadow: '#2e5434', foot: '#9fbcab', haze: 0.45 });
      panoStands(g, span, h, { seed: 3, count: 5, fog: '#cfe0ee', haze: 0.18,
        frame: '#d4d8de', seat: '#2f5ea8', seat2: '#3a6bb6', wall: '#8e959e', post: '#5e666f', roof: '#e7eaee',
        crowd: ['#d8342f', '#f2c230', '#1f6fc4', '#eeeeee', '#2a2a30', '#e86a2a', '#16935a', '#c9a27a', '#b03a8a'] });
    },
  },
  ville: {
    name: 'Ville de nuit', horizon: 0.36,
    sky: ['#04050b', '#0c0b1a', '#22172f', '#4a2539', '#7a3b3a'], ground: '#0b0c11',
    road: ['#25282e', '#101216'], edge: 'rgba(236,236,240,0.72)', dash: 'rgba(240,226,176,0.78)',
    glow: '255,205,150', glowStrength: 0, particle: 'streak', particleRGB: [255, 210, 160],
    haze: null, decor: null, sun: null, carLight: 1,
    props: [], nearSparse: 0,
    propsFar: ['cityblock', 'cityblock', 'cityblock'], farSparse: 0.5,
    foliage: ['#141a20', '#0f141a'], propDark: '#3a4048', propStone: '#171b24',
    // --- rendu détaillé ---
    fog: { color: '#160f20', start: 30, end: 520, max: 0.7 },
    lines: true,
    wall: { lat: 5.3, h: 0.95, fence: 0, color: '#4c5058', cap: '#6c717a', joints: 'rgba(0,0,0,0.35)' },
    rows: [{ kind: 'citylamp', every: 36, lat: 5.3, stagger: 18, pool: { len: 11, wide: 4.2, reach: 2.0, a: 0.32 } }],
    gantry: { every: 520, lat: 6.3, h: 7.6, steel: '#5a606a', steelDark: '#3a3f47', panel: '#1d6a3d' },
    groundTex: { cell: 14, rows: 14, cols: 6, light: '60,60,80', dark: '0,0,0', contrast: 0.2 },
    art: { steel: '#4a4f58', steelLit: '#7a808a', facade: '#191b24', facadeSide: '#101118', shadow: '0,0,0' },
    pano(g, span, h){
      panoNight(g, span, h, { seed: 31, starDensity: 6000 });
      panoSkyline(g, span, h, { seed: 2, w0: 18, w1: 60, h0: 0.10, h1: 0.42, gap: 6, cell: 3, lit: 0.18, bright: 0.55,
        body: '#2a2238', fog: '#4a2f45' });
      panoSkyline(g, span, h, { seed: 7, w0: 24, w1: 80, h0: 0.12, h1: 0.62, gap: 30, cell: 4, lit: 0.28, bright: 0.85,
        body: '#14131e', fog: '#2a2034' });
      panoSkyline(g, span, h, { seed: 13, w0: 40, w1: 110, h0: 0.06, h1: 0.30, gap: 60, cell: 5, lit: 0.34, bright: 1,
        body: '#0b0b12', fog: '#16121e' });
    },
  },
  espace: {
    name: 'Espace', sky: ['#010208', '#03050f', '#070a1a'], ground: null,
    road: ['rgba(30,46,72,0.86)', 'rgba(12,18,32,0.94)'], edge: 'rgba(110,215,255,0.95)',
    dash: 'rgba(140,235,255,0.55)',
    glow: '120,220,255', glowStrength: 0, particle: 'streak', particleRGB: [200, 225, 255],
    haze: null, decor: null, sun: null, carLight: 0.9,
    space: true, grid: true, deepSpace: true, ships: true,
    props: ['lightpost'], nearSparse: 0.5,            // balises au ras de la piste, rien d'autre
    propsFar: [], farSparse: 0, racing: true,
    foliage: ['#1a3550', '#12283c'], propDark: '#3fd0ff', propStone: '#25415c',
    pano(g, span, h){ panoSpace(g, span, h, { seed: 9 }); },
  },
  // Seule scène qui ne cherche pas le réalisme : tout y est cubique, aux couleurs franches,
  // et l'image entière est ramenée à une grille de gros pixels avant d'être affichée. Les
  // éléments sont volontairement génériques (arbre cubique, cactus, torche, barrière de
  // bois, rocher) : c'est le vocabulaire du jeu de blocs, pas les personnages d'un jeu en
  // particulier.
  pixel: {
    name: 'Pixel World', sky: ['#4d9bec', '#a9d6fb'], ground: '#5aa54a',
    road: ['#9a9a9a', '#6f6f6f'], edge: 'rgba(196,196,196,0.9)', dash: 'rgba(232,232,232,0.95)',
    // pas de traînées de vitesse : des traits d'un pixel, une fois pixellisés, ne font que
    // scintiller d'un bloc à l'autre
    glow: '255,255,255', glowStrength: 0.25, particle: 'none', particleRGB: [255, 255, 255],
    haze: null, decor: 'blocks', sun: { y: -0.17, r: 0.038, color: '#fff6bd' }, sunSquare: true,
    carLight: 0.3, pixelate: 4, posterize: 16, blockClouds: true,
    props: ['blocktree', 'blocktree', 'blocktree', 'cow', 'pig', 'villager', 'torch', 'woodfence', 'cobble'],
    propsFar: ['blocktree', 'blockhill', 'blocktree'],
    foliage: ['#57a83c', '#489231'], propDark: '#6b4a28', propStone: '#8f8f8f', trunk: '#6b4a28',
  },
  orage: {
    name: 'Orage', horizon: 0.38,
    sky: ['#14171d', '#232830', '#353c46', '#4f5862', '#6a737c'], ground: '#1f2823',
    road: ['#3a4048', '#15181c'], edge: 'rgba(214,220,228,0.72)', dash: 'rgba(222,228,236,0.75)',
    glow: '200,215,235', glowStrength: 0, particle: 'rain', particleRGB: [190, 210, 235],
    haze: null, decor: null, sun: null, carLight: 1, lightning: true,
    props: ['oak', 'oak', 'poplar', 'fir', 'shrub', 'shrub'], nearSparse: 0.6,
    zoneLen: 560,
    zones: [
      { name: 'bocage', props: ['oak', 'oak', 'poplar', 'shrub', 'shrub'], sparse: 0.6 },
      { name: 'champs', props: ['poplar', 'shrub', 'barn', 'haybale', 'shrub'], sparse: 0.32,
        rows: [{ kind: 'fence', every: 3.1, lat: 6.4, from: 30, to: 50, segment: 45, keep: 0.4 }] },
      { name: 'village', props: ['house', 'oak', 'poplar', 'mailbox', 'shrub', 'house', 'shrub', 'barn', 'oak'], sparse: 0.42,
        signs: [{ kind: 'townsign', at: 20 }, { kind: 'speedsign', at: 45, variant: 0 }] },
      { name: 'peupleraie', props: ['poplar', 'poplar', 'poplar', 'shrub'], sparse: 0.8 },
    ],
    propsFar: ['oak', 'poplar', 'fir', 'oak'], farSparse: 0.85,
    foliage: ['#1b2620', '#141c18'], propDark: '#252b32', propStone: '#333940', trunk: '#1e1811',
    // --- rendu détaillé ---
    fog: { color: '#454e58', start: 8, end: 320, max: 0.86 },
    lines: true, wet: true, heavyRain: '196,208,226',
    mirage: { color: '#8e9aa6', depth: 0.22, a: 0.5 },    // le ciel clair à l'horizon se reflète sur la route mouillée
    dark: { reach: 110, a: 0.35 },
    rows: [{ kind: 'delineator', every: 50, lat: 5.0 }],
    verge: { w: 1.0, color: '#2a332d' },
    groundTex: { cell: 9, rows: 20, cols: 8, light: '110,130,110', dark: '0,0,0', contrast: 0.2,
      speck: { n: 2, colors: ['#2e3a30', '#38463a', '#23302a'], tuft: 0.6 } },
    art: { leaf: '#1d2b23', leafLit: '#3e5446', trunk: '#2a231e', shadow: '0,0,0', post: '#c8ccd2',
      wall: '#5a5d60', roof: '#2e2b2a', barn: '#4a2e26', barnRoof: '#34373b', fenceWood: '#3e342b', lit: true, hay: '#7a6a44', hayDark: '#4a3f28', rim: '#8a7a54' },
    pano(g, span, h){
      panoClouds(g, span, h, { seed: 91, count: 26, y0: -0.06, y1: 0.34, w0: 1.4, w1: 3.0, thick: 0.34, light: '84,92,104', dark: '22,26,32', alpha: 0.92 });
      panoClouds(g, span, h, { seed: 57, count: 12, y0: 0.25, y1: 0.55, w0: 0.9, w1: 2.0, thick: 0.18, light: '112,120,132', dark: '38,44,52', alpha: 0.75 });
      panoRainShafts(g, span, h, { seed: 4, count: 7, top: 0.45, rgb: '70,80,94', a: 0.42 });
      panoRidge(g, span, h, { seed: 26, cells: 5, oct: 4, base: 0.04, amp: 0.15, light: 1, relief: 0.25,
        lit: '#3d4848', shadow: '#2e3838', foot: '#58626b', haze: 0.6 });
      panoRidge(g, span, h, { seed: 48, cells: 10, oct: 4, base: 0.02, amp: 0.05, trees: 0.07, light: 1, relief: 0.3, grainAmt: 0.3,
        lit: '#1f2a25', shadow: '#18211d', foot: '#3a444a', haze: 0.35 });
    },
  },
};
// pluie battante : des traits obliques indépendants des particules, bien plus nombreux
export const RAIN_DROPS = Array.from({ length: 240 }, () => ({ x: Math.random(), y: Math.random(), s: 0.8 + Math.random() * 0.6, l: 0.025 + Math.random() * 0.05 }));

// Champ d'étoiles de la scène spatiale : positions tirées une fois, puis simplement
// décalées avec le cap — elles appartiennent au fond du ciel, pas à la route.
export const STARS = Array.from({ length: 130 }, () => ({
  a: Math.random(),            // position angulaire, 0..1 du tour d'horizon
  v: Math.random(),            // hauteur relative dans le ciel
  r: 0.4 + Math.random() * 1.3,
  b: 0.35 + Math.random() * 0.65,
}));
