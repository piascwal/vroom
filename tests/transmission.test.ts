import { beforeEach, describe, expect, it } from 'vitest';
import { debugState, geoState } from '../src/cockpit/state';
import { drive } from '../src/cockpit/drive-state';
import { ENGINES } from '../src/engine/profiles';
import { physics, stepPhysics } from '../src/engine/transmission';
import { loadLegacy } from './legacy';

// Scénario de conduite rejoué dans les deux versions, image par image (60 i/s).
type Frame = { throttle: number; brake: number; gps?: number | null };
function scenario(): Frame[] {
  const f: Frame[] = [];
  for (let i = 0; i < 600; i++) f.push({ throttle: 1, brake: 0 });         // pleine charge 10 s
  for (let i = 0; i < 180; i++) f.push({ throttle: 0, brake: 0 });         // lever de pied
  for (let i = 0; i < 120; i++) f.push({ throttle: 0.4, brake: 0 });       // reprise douce
  for (let i = 0; i < 240; i++) f.push({ throttle: 0, brake: 1 });         // freinage
  return f;
}
function gpsScenario(): Frame[] {
  const f: Frame[] = [];
  for (let i = 0; i < 900; i++) f.push({ throttle: 0, brake: 0, gps: i % 60 === 0 ? Math.min(130, i / 6) : undefined });
  for (let i = 0; i < 300; i++) f.push({ throttle: 0, brake: 0, gps: i % 60 === 0 ? Math.max(0, 130 - i / 2) : undefined });
  return f;
}

const STATE = { debugMode: true, gpsSpeedKmh: null, smoothedGpsSpeed: 0, prevSpeedForAccel: 0, cruiseControlOn: false, cruiseTargetSpeed: 0, nitroState: 'ready' };

function runLegacy(profileKey: string, frames: Frame[], debug: boolean) {
  const L = loadLegacy(
    ['DEFAULT_GEAR_RATIOS', 'SHIFT_UP_FRAC_DEFAULT', 'SHIFT_DOWN_COAST_DEFAULT', 'SHIFT_DOWN_BRAKE_DEFAULT', 'FINAL_DRIVE', 'WHEEL_FACTOR', 'physics', 'engineRPMForSpeed', 'speedForEngineRPM', 'stepPhysics'],
    { ...STATE, debugMode: debug },
  );
  const p = L.get('physics');
  p.running = true;
  return frames.map((fr) => {
    p.throttle = fr.throttle; p.brake = fr.brake;
    if (fr.gps !== undefined) L.set('gpsSpeedKmh', fr.gps);
    L.get('stepPhysics')(1 / 60, ENGINES[profileKey]);
    return { ...p };
  });
}

function runModule(profileKey: string, frames: Frame[], debug: boolean) {
  Object.assign(physics, { speed: 0, gear: 1, rpm: 0, throttle: 0, brake: 0, running: true });
  debugState.debugMode = debug;
  Object.assign(geoState, { gpsSpeedKmh: null, smoothedGpsSpeed: 0, prevSpeedForAccel: 0 });
  Object.assign(drive, { cruiseControlOn: false, cruiseTargetSpeed: 0, nitroState: 'ready' });
  return frames.map((fr) => {
    physics.throttle = fr.throttle; physics.brake = fr.brake;
    if (fr.gps !== undefined) geoState.gpsSpeedKmh = fr.gps;
    stepPhysics(1 / 60, ENGINES[profileKey]);
    return { ...physics };
  });
}

describe('transmission : pas de physique', () => {
  beforeEach(() => { physics.running = false; });

  for (const key of ['mecanique', 'v8', 'v12', 'turbo4', 'harley', 'bugatti']) {
    it(`suit le mono-fichier en mode pédales (${key})`, () => {
      expect(runModule(key, scenario(), true)).toEqual(runLegacy(key, scenario(), true));
    });
  }

  it('suit le mono-fichier en vitesse GPS', () => {
    expect(runModule('v8', gpsScenario(), false)).toEqual(runLegacy('v8', gpsScenario(), false));
  });

  it('monte les rapports à pleine charge et reste sous le régime maxi', () => {
    const out = runModule('v8', scenario().slice(0, 600), true);
    const last = out[out.length - 1];
    expect(last.gear).toBeGreaterThan(3);
    expect(Math.max(...out.map((s) => s.rpm))).toBeLessThanOrEqual(ENGINES.v8.maxRPM);
  });
});
