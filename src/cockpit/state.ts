// État mutable partagé entre modules.
//
// Une variable écrite par un autre module que celui qui la déclare ne peut pas être un import
// ES (les liaisons importées sont en lecture seule) : elle devient une propriété d'un des objets
// ci-dessous, un par module propriétaire. Le module propriétaire en pose la valeur initiale.
// Ce fichier n'importe rien : il est toujours évalué en premier, quel que soit l'ordre des modules.

/** Propriétaire : src/gps/geo.ts — gpsSpeedKmh, smoothedGpsSpeed, prevSpeedForAccel */
export const geoState: Record<string, any> = {};

/** Propriétaire : src/audio/synth.ts — popCooldown, overrunTime, popBurst, popFlash, prevThrottleVal, prevGear, ambienceOn */
export const synthState: Record<string, any> = {};

/** Propriétaire : src/audio/fx.ts — brownBuffer */
export const fxState: Record<string, any> = {};

/** Propriétaire : src/render/camera.ts — horizonFrac */
export const cameraState: Record<string, any> = {};

/** Propriétaire : src/render/scenes.ts — currentSceneKey, lightningBolt, lightningFlash, lightningTimer */
export const sceneState: Record<string, any> = {};

/** Propriétaire : src/render/sprites.ts — decorCache */
export const spriteState: Record<string, any> = {};

/** Propriétaire : src/gps/heading.ts — headingRate, lastHeadingDeg, lastHeadingSample, headingTargetDeg, headingFollowed, headingSource, lastFixLat, lastFixLon, roadCurve, simCurve, simCurveTarget, simCurveTimer, worldHeading, sunBearing */
export const headingState: Record<string, any> = {};

/** Propriétaire : src/render/landscapes.ts — panoCache */
export const panoState: Record<string, any> = {};

/** Propriétaire : src/render/paint.ts — pixelBuf */
export const paintState: Record<string, any> = {};

/** Propriétaire : src/cockpit/drive-state.ts — currentEngineKey, rupteurOn, antilagOn, nitroKickTimer, nitroState, nitroTimer, limiterCooldown, STEADY_BAND_KMH, STEADY_HOLD_S, STEADY_LEVEL, steadyRefSpeed, steadyTimer, steadySpeedRate, prevSteadySpeed, prevThrottleCruise, prevGearCruise, cruiseFade, lowSpeedFade, decelRefSpeed, prevGearEvent, shiftPunchTimer, downshiftBlipTimer, revPedalHeld, revPedal, rpmWander, rpmWanderTarget, rpmWanderTimer, rpmShown, shiftSlewTimer, shiftSlewRate, shiftCut, starterTimer, startFlare, limiterDipAmount, limiterRecoveryRate */
export const drive: Record<string, any> = {};

/** Propriétaire : src/engine/user-engines.ts — editingEngineKey */
export const userEngineState: Record<string, any> = {};

/** Propriétaire : src/ui/debug.ts — debugMode */
export const debugState: Record<string, any> = {};

