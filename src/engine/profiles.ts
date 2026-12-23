// ---------------------------------------------------------------------
// 1. PROFILS MOTEUR
// ---------------------------------------------------------------------

/** Réglages d'un moteur : tout ce que la synthèse, la boîte et l'atelier lisent. */
export interface EngineProfile {
  name: string;
  cylinders: number;
  idleRPM: number;
  maxRPM: number;
  redline: number;
  /** ordres accentués, en multiples de la fréquence d'allumage (0.5 = demi-ordre) */
  harmonics: number[];
  /** 0..1 : dispersion cycle à cycle et grain du timbre */
  roughness: number;
  /** 0..~1.3 : étendue du spectre à pleine charge */
  brightness: number;
  /** 0..1 : propension aux pétarades au lever de pied */
  crackle: number;
  turbo: boolean;
  /** 0..1 : cliquetis de distribution, une bouffée de bruit par combustion */
  mechanical?: number;
  /** 0..1 : modulation grave irrégulière au ralenti */
  growl?: number;
  /** 0..1 : irrégularité du calendrier d'allumage entre les bancs (demi-ordres) */
  rumble?: number;
  /** positions d'allumage 0..1 sur un cycle de 720°, une par cylindre */
  firingPattern?: number[];
  /** fréquence du tube d'échappement des détonations, en Hz */
  pipeHz?: number;
  popLength?: number;
  /** réglages de la synthèse par combustion propres à ce moteur (voir engineVoicing) */
  voicing?: Partial<EngineVoicing>;
  limiterCutMs?: number;
  antilagWeight?: number;
  gearRatios?: number[];
  shiftUpFrac?: number;
  shiftDownCoastFrac?: number;
  shiftDownBrakeFrac?: number;
}

/** Une résonance fixe : [fréquence Hz, gain dB, Q]. */
export type Resonance = [number, number, number];
export interface BodyResonances { low: Resonance; mid: Resonance; high: Resonance; }

export const ENGINES: Record<string, EngineProfile> = {
  mecanique: { name:'Moteur Brut', cylinders:6, idleRPM:700, maxRPM:5500, redline:5300, harmonics:[0.5,1,2,3], roughness:0.6, brightness:0.5, crackle:0.6, turbo:false, mechanical:0.85 },
  v6:  { name:'V6',  cylinders:6,  idleRPM:800, maxRPM:7000, redline:6800, harmonics:[1,2,3,4],       roughness:0.22, brightness:0.85, crackle:0,    turbo:false },
  v8:  { name:'V8',  cylinders:8,  idleRPM:700, maxRPM:6500, redline:6300, harmonics:[1,2,3,4,5],     roughness:0.30, brightness:0.70, crackle:0,    turbo:false },
  v12: { name:'V12', cylinders:12, idleRPM:900, maxRPM:9000, redline:8800, harmonics:[1,2,3,4,5,6,7], roughness:0.08, brightness:1.15, crackle:0,    turbo:false },
  v8crackle: { name:'V8 Compétition', cylinders:8,  idleRPM:900,  maxRPM:7200, redline:7000, harmonics:[1,2,3,4,5],   roughness:0.40, brightness:0.95, crackle:0.55, turbo:false },
  turbo4:    { name:'4L Turbo', cylinders:4, idleRPM:850, maxRPM:7500, redline:7200, harmonics:[1,2,3],      roughness:0.35, brightness:1.00, crackle:0.35, turbo:true },
  v10rally:  { name:'V10 Rallye', cylinders:10, idleRPM:1000, maxRPM:8500, redline:8200, harmonics:[1,2,3,4,5,6],    roughness:0.45, brightness:1.05, crackle:0.9,  turbo:false },
  grogne:    { name:'V8 Big Block', cylinders:8, idleRPM:650, maxRPM:6000, redline:5800, harmonics:[0.5,1,1.5,2,3], roughness:0.55, brightness:0.32, crackle:0.8, turbo:false, growl:0.9 },

  // --- véhicules iconiques : mêmes paramètres de synthèse, réglés pour évoquer leur timbre propre ---
  ferrari: { name:'Ferrari F40', cylinders:8, idleRPM:900, maxRPM:7750, redline:7500, harmonics:[1,2,3,4,5], roughness:0.18, brightness:1.1,  crackle:0.5,  turbo:true },
  porsche: { name:'Porsche 911', cylinders:6, idleRPM:850, maxRPM:7500, redline:7200, harmonics:[1,2,2.5,3,4], roughness:0.35, brightness:0.9, crackle:0.15, turbo:false },
  harley:  { name:'Harley-Davidson', cylinders:2, idleRPM:650, maxRPM:5500, redline:5300, harmonics:[0.5,1,1.5], roughness:0.7, brightness:0.4, crackle:0.6, turbo:false, growl:0.7, mechanical:0.6 },
  bugatti: { name:'Bugatti Veyron', cylinders:16, idleRPM:900, maxRPM:6600, redline:6400, harmonics:[1,2,3,4,5,6,7,8], roughness:0.05, brightness:1.2, crackle:0.2, turbo:true },
  lambo:   { name:'Lamborghini Countach', cylinders:12, idleRPM:1000, maxRPM:8000, redline:7800, harmonics:[1,2,3,4,5,6], roughness:0.06, brightness:1.25, crackle:0, turbo:false },
  amg:     { name:'Mercedes-AMG V8', cylinders:8, idleRPM:750, maxRPM:7200, redline:7000, harmonics:[1,2,3,4], roughness:0.25, brightness:0.8, crackle:0.75, turbo:true },

  // slot de travail de l'atelier : ses valeurs sont réécrites en direct par
  // les curseurs, ne pas s'y fier comme préréglage fixe
  custom: { name:'Atelier (réglable)', cylinders:6, idleRPM:800, maxRPM:7000, redline:6800, harmonics:[1,2,3], roughness:0.3, brightness:0.9, crackle:0, turbo:false },
};

// « rumble » = irrégularité du calendrier d'allumage entre les deux bancs de cylindres.
// C'est de là que vient le rombissement d'un V8 : les cylindres ne s'allument pas à
// intervalles parfaitement égaux, ce qui ajoute des demi-ordres (des composantes à la moitié
// de la fréquence d'allumage) au spectre. Un V12 ou un W16, quasi parfaitement équilibrés,
// n'en ont presque pas — ils sifflent au lieu de gronder.
const RUMBLE_OVERRIDES: Record<string, number> = {
  harley: 1, grogne: 0.95, mecanique: 0.7, amg: 0.62, v8: 0.55, v8crackle: 0.5,
  porsche: 0.35, turbo4: 0.32, v10rally: 0.26, v6: 0.25,
  ferrari: 0.16, v12: 0.06, lambo: 0.05, bugatti: 0.04,
};
// calendriers d'allumage réels, quand la signature du moteur en dépend directement
// (V-twin Harley à 45° : deuxième cylindre à 405° sur 720, d'où le « potato-potato »)
const FIRING_OVERRIDES: Record<string, number[]> = { harley: [0, 0.5625] };

// Résonances de caisse et d'échappement propres à chaque moteur : trois bosses fixes [Hz,
// gain dB, Q] (grave, bloc, ligne). Ce sont elles, bien plus que les harmoniques, qui font
// qu'on reconnaît un moteur les yeux fermés — elles ne bougent pas avec le régime, ce sont
// les harmoniques qui les traversent. Avant, tous les moteurs partageaient la même caisse.
// Les moteurs sans entrée ici (dont ceux de l'atelier) reçoivent des valeurs déduites de
// leur nombre de cylindres et de leur brillance.
const BODY_OVERRIDES: Record<string, BodyResonances> = {
  // gros V8 culbutés : grave appuyé, bloc sourd, ligne courte et basse
  grogne:    { low: [72, 9, 1.0],  mid: [210, 5, 1.3],  high: [520, 3, 1.1] },
  v8:        { low: [85, 7, 1.1],  mid: [240, 4, 1.4],  high: [640, 3.5, 1.2] },
  amg:       { low: [80, 8.5, 1.0], mid: [230, 4.5, 1.3], high: [600, 4, 1.1] },
  v8crackle: { low: [90, 7, 1.1],  mid: [270, 5, 1.5],  high: [820, 4.5, 1.3] },
  // V8 à vilebrequin plat suralimenté : peu de grave, médium dur et rauque
  ferrari:   { low: [100, 4, 1.2], mid: [330, 6, 1.6],  high: [1050, 5, 1.3] },
  // flat-6 : le grain métallique du boxer, une bosse marquée vers 1,2 kHz
  porsche:   { low: [95, 5, 1.2],  mid: [300, 4, 1.5],  high: [1250, 6.5, 1.8] },
  // V12 : presque pas de grave, tout dans le haut-médium — ça chante au lieu de gronder
  v12:       { low: [110, 2.5, 1.2], mid: [420, 4, 1.5], high: [1400, 6, 1.4] },
  lambo:     { low: [105, 3, 1.2], mid: [400, 4.5, 1.5], high: [1500, 7, 1.5] },
  // W16 quadri-turbo : un souffle large et grave, aucun pic marqué
  bugatti:   { low: [78, 6, 0.8],  mid: [260, 3, 0.9],  high: [900, 3, 0.9] },
  v10rally:  { low: [95, 4, 1.2],  mid: [360, 5, 1.6],  high: [1150, 6, 1.4] },
  v6:        { low: [95, 5, 1.2],  mid: [280, 4, 1.4],  high: [900, 4, 1.3] },
  turbo4:    { low: [105, 4, 1.2], mid: [320, 4.5, 1.5], high: [1000, 5, 1.4] },
  // bicylindre en V : un gros pot, une résonance grave très marquée et un bloc qui claque
  harley:    { low: [62, 10, 1.3], mid: [180, 6, 1.6],  high: [480, 3, 1.2] },
  mecanique: { low: [80, 7, 1.1],  mid: [220, 5, 1.4],  high: [560, 3, 1.2] },
};
export function bodyResonances(key: string, profile: EngineProfile): BodyResonances {
  if(BODY_OVERRIDES[key]) return BODY_OVERRIDES[key];
  const cyl = Math.max(1, Math.round(profile.cylinders || 6));
  const b = profile.brightness != null ? profile.brightness : 0.8;
  const r = profile.roughness || 0;
  return {
    low:  [Math.max(55, 112 - cyl * 2.4), 4 + r * 6 - b * 1.5, 1.1],
    mid:  [200 + b * 160, 3.5 + r * 2, 1.4],
    high: [Math.max(380, Math.min(1600, 620 * b + 220)), 3 + b * 2.5, 1.3],
  };
}
Object.entries(ENGINES).forEach(([key, p]) => {
  if(p.rumble == null){
    p.rumble = RUMBLE_OVERRIDES[key] != null ? RUMBLE_OVERRIDES[key] : Math.min(1, (p.roughness || 0) * 1.1);
  }
  if(FIRING_OVERRIDES[key]) p.firingPattern = FIRING_OVERRIDES[key];
});

/** Ce qui distingue un moteur d'un autre dans la synthèse par combustion (engine-dsp.ts). */
export interface EngineVoicing {
  /** longueur des tubes de collecteur, en mètres */
  runner: number;
  /** écart relatif de longueur d'un tube à l'autre : 0 = collecteur 4-en-1 accordé */
  runnerSpread: number;
  /** 0..1 : gêne entre deux bouffées qui se suivent de près dans le même banc */
  collide: number;
  /** 0..1 : raidissement des fronts en charge, le grain rauque */
  rasp: number;
  /** niveau de l'admission, et fréquence propre de la boîte à air (Hz) */
  intake: number;
  intakeHz: number;
  /** part de grave direct */
  body: number;
  /** égalisation de volume entre moteurs, en dB */
  gainDb: number;
}

const VOICING_OVERRIDES: Record<string, Partial<EngineVoicing>> = {
  // V8 à vilebrequin croisé : collecteurs en fonte aux tubes inégaux, bancs qui se gênent
  grogne:    { runner: 0.80, runnerSpread: 0.35, collide: 0.70, rasp: 0.35, body: 1.4, intake: 0.45, intakeHz: 210, gainDb: 5 },
  v8:        { runner: 0.75, runnerSpread: 0.30, collide: 0.60, rasp: 0.40, body: 1.2, intake: 0.45, intakeHz: 240, gainDb: 4.5 },
  amg:       { runner: 0.40, runnerSpread: 0.30, collide: 0.60, rasp: 0.45, body: 1.3, intake: 0.15, intakeHz: 260, gainDb: 3.5 },
  v8crackle: { runner: 0.65, runnerSpread: 0.12, collide: 0.50, rasp: 0.75, body: 1.1, intake: 0.50, intakeHz: 300, gainDb: 2 },
  // vilebrequin plat, collecteurs soudés à tubes égaux : net et rageur
  ferrari:   { runner: 0.60, runnerSpread: 0.05, collide: 0.10, rasp: 0.80, body: 0.8, intake: 0.25, intakeHz: 360, gainDb: 3.5 },
  // flat-6 : l'admission passe devant, juste derrière la tête du conducteur
  porsche:   { runner: 0.55, runnerSpread: 0.10, collide: 0.20, rasp: 0.60, body: 0.9, intake: 0.90, intakeHz: 330, gainDb: 0.5 },
  // V12 et V10 : tout est égal, la voix vient des fronts et des trompettes d'admission
  v12:       { runner: 0.60, runnerSpread: 0.04, collide: 0.05, rasp: 0.60, body: 0.8, intake: 0.70, intakeHz: 420, gainDb: 0 },
  lambo:     { runner: 0.60, runnerSpread: 0.06, collide: 0.05, rasp: 0.85, body: 0.8, intake: 1.00, intakeHz: 460, gainDb: -1.5 },
  v10rally:  { runner: 0.60, runnerSpread: 0.08, collide: 0.15, rasp: 0.90, body: 0.9, intake: 0.80, intakeHz: 400, gainDb: 0 },
  // W16 quadri-turbo : tubes très courts, tout est feutré par les turbines
  bugatti:   { runner: 0.35, runnerSpread: 0.08, collide: 0.10, rasp: 0.25, body: 2.2, intake: 0.15, intakeHz: 240, gainDb: 0.3 },
  turbo4:    { runner: 0.40, runnerSpread: 0.10, collide: 0.10, rasp: 0.55, body: 1.0, intake: 0.20, intakeHz: 320, gainDb: 4 },
  v6:        { gainDb: 4.5 },
  mecanique: { gainDb: 5.5 },
  harley:    { runner: 0.75, runnerSpread: 0.02, collide: 0.50, rasp: 0.50, body: 1.6, intake: 0.50, intakeHz: 190, gainDb: 2 },
};

Object.entries(VOICING_OVERRIDES).forEach(([key, v]) => { ENGINES[key].voicing = v; });

/** Réglages de voix d'un moteur ; ceux de l'atelier sont déduits de ses curseurs. */
export function engineVoicing(p: EngineProfile): EngineVoicing {
  const N = Math.max(1, Math.round(p.cylinders));
  const rumble = Math.max(0, Math.min(1, p.rumble ?? (p.roughness || 0) * 1.1));
  const bright = p.brightness ?? 0.8;
  return {
    runner: 0.45 + Math.min(0.45, N * 0.035),
    runnerSpread: 0.03 + rumble * 0.45,
    collide: Math.min(0.75, rumble * 1.1),
    rasp: Math.min(1, 0.25 + bright * 0.5),
    intake: p.turbo ? 0.2 : 0.5,
    intakeHz: 260 + bright * 200,
    body: 1,
    gainDb: 0,
    ...p.voicing,
  };
}
