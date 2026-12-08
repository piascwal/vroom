import { describe, expect, it } from 'vitest';
import { DEFAULT_GEAR_RATIOS, engineRPMForSpeed, speedForEngineRPM } from '../src/engine/gearbox';
import { loadLegacy } from './legacy';

const legacy = loadLegacy(['DEFAULT_GEAR_RATIOS', 'FINAL_DRIVE', 'WHEEL_FACTOR', 'engineRPMForSpeed', 'speedForEngineRPM']);

describe('boîte de vitesses', () => {
  it('donne le même régime que le mono-fichier sur tous les rapports', () => {
    for (let gear = 1; gear <= DEFAULT_GEAR_RATIOS.length; gear++) {
      for (let kmh = 0; kmh <= 250; kmh += 7.5) {
        expect(engineRPMForSpeed(kmh, gear, DEFAULT_GEAR_RATIOS)).toBe(legacy.get('engineRPMForSpeed')(kmh, gear, DEFAULT_GEAR_RATIOS));
        expect(speedForEngineRPM(kmh * 40, gear, DEFAULT_GEAR_RATIOS)).toBe(legacy.get('speedForEngineRPM')(kmh * 40, gear, DEFAULT_GEAR_RATIOS));
      }
    }
  });

  it('va et revient entre vitesse et régime', () => {
    const rpm = engineRPMForSpeed(90, 4, DEFAULT_GEAR_RATIOS);
    expect(speedForEngineRPM(rpm, 4, DEFAULT_GEAR_RATIOS)).toBeCloseTo(90, 9);
  });

  it('tient 130 km/h sous la zone rouge en dernier rapport', () => {
    expect(engineRPMForSpeed(130, DEFAULT_GEAR_RATIOS.length, DEFAULT_GEAR_RATIOS)).toBeLessThan(5000);
  });
});
