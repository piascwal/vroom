// État mutable partagé entre modules.
//
// Une variable écrite par un autre module que celui qui la déclare ne peut pas être un import
// ES (les liaisons importées sont en lecture seule) : elle devient une propriété d'un des objets
// ci-dessous, regroupés par domaine. Ce fichier n'importe rien : il est toujours évalué en
// premier, quel que soit l'ordre des modules, et chaque valeur existe dès le chargement.
// L'état de conduite (régime affiché, nitro, atténuations…) vit dans ./drive-state.ts.

/** Mode pédales (débug) ou vitesse réelle du GPS — src/ui/debug.ts */
export const debugState = {
  debugMode: false,
};

/** Vitesse réelle — src/gps/geo.ts */
export const geoState = {
  gpsSpeedKmh: null as number | null, // dernière vitesse GPS connue (km/h), null si indisponible
  smoothedGpsSpeed: 0,                // vitesse lissée injectée dans physics.speed
  prevSpeedForAccel: 0,               // pour déduire une accélération/freinage "virtuels" du delta de vitesse réelle
};

/** Cap, courbure de la route dessinée et soleil — src/gps/heading.ts */
export const headingState = {
  headingRate: 0,                     // vitesse de rotation du cap, déduite chaque image du suivi lissé
  lastHeadingDeg: null as number | null,
  lastHeadingSample: 0,               // pour l'affichage brut (0..360°)
  headingTargetDeg: null as number | null,
  headingFollowed: null as number | null,
  headingSource: null as 'gps' | 'trajet' | 'boussole' | null, // d'où vient le cap, affiché en mode réel
  lastFixLat: null as number | null,
  lastFixLon: null as number | null,
  roadCurve: 0,                       // -1..1 lissé : ce qui est réellement dessiné
  simCurve: 0,
  simCurveTarget: 0,
  simCurveTimer: 0,
  worldHeading: 0,                    // cap cumulé, en degrés
  sunBearing: null as number | null,  // azimut du soleil, fixé une fois pour toutes à la scène
};

/** Événements sonores (pétarades, rapports) et ambiance — src/audio/synth.ts */
export const synthState = {
  popCooldown: 0,      // secondes avant le prochain "pop" possible
  overrunTime: 0,      // secondes écoulées depuis le lever de pied (pétarades plus vives au début)
  popBurst: 0,         // coups restant dans la salve en cours
  popFlash: 0,         // 0..1, flash visuel du compteur RPM synchronisé sur la pétarade, décroît avec le temps
  prevThrottleVal: 0,  // pour détecter un lâcher brusque d'accélérateur (turbo)
  prevGear: 1,         // pour détecter un changement de rapport
  ambienceOn: true,    // roulement, vent, pluie et tonnerre : débrayables depuis le menu Paysage
};

/** Tampons audio partagés — src/audio/fx.ts */
export const fxState = {
  brownBuffer: null as AudioBuffer | null,
};

/** Paysage courant et orage — src/render/scenes.ts */
export const sceneState = {
  currentSceneKey: 'nuit',
  lightningBolt: null as { x: number; paths: number[][][]; life: number } | null, // tracé de l'éclair en cours
  lightningFlash: 0,
  lightningTimer: 6,
};

/** Hauteur d'horizon — src/render/camera.ts (une scène peut la descendre) */
export const cameraState = {
  horizonFrac: 0.28, // = HORIZON, posé à nouveau par selectScene
  /** hauteur de l'œil au-dessus de la route, en mètres : 1,8 par défaut, plus bas dans les
   *  habitacles (une monoplace a l'œil à 70 cm du sol) */
  eyeHeight: 1.8,
  /** vue d'habitacle : champ plus large, comme une caméra embarquée */
  cockpit: false,
};

/** Caches de rendu, invalidés au changement de scène */
export const spriteState = {
  decorCache: { key: null as string | null, pts: null as unknown },
};
export const panoState = {
  panoCache: { key: null as string | null, cv: null as HTMLCanvasElement | null, span: 0 },
};
export const paintState = {
  pixelBuf: null as HTMLCanvasElement | null,
};

/** Moteur enregistré en cours de modification dans l'atelier — src/engine/user-engines.ts */
export const userEngineState = {
  editingEngineKey: null as string | null,
};
