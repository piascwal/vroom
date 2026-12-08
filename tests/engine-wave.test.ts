import { describe, expect, it } from 'vitest';
import { ENGINES } from '../src/engine/profiles';
import { engineWaveSpectrum, firingSchedule, seededRandom } from '../src/audio/engine-wave';
import { loadLegacy } from './legacy';

// La version d'origine appelle actx.createPeriodicWave : on la remplace par une capture des
// deux tableaux, qui sont exactement ce que l'oscillateur joue.
const legacy = loadLegacy(['seededRandom', 'firingSchedule', 'buildEngineWave'], {
  actx: { createPeriodicWave: (real: Float32Array, imag: Float32Array) => ({ real, imag }) },
});

describe('synthèse : table d\'onde du moteur', () => {
  it('suit la même suite pseudo-aléatoire', () => {
    const a = seededRandom(42), b = legacy.get('seededRandom')(42);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });

  it('produit le même calendrier d\'allumage pour chaque moteur', () => {
    for (const p of Object.values(ENGINES)) {
      expect(firingSchedule(p, 7)).toEqual(legacy.get('firingSchedule')(p, 7));
    }
  });

  it('produit le même spectre, à pleine charge et pied levé, pour chaque moteur', () => {
    for (const p of Object.values(ENGINES)) {
      for (const sharp of [true, false]) {
        for (const seed of [1, 911, 4242]) {
          const ours = engineWaveSpectrum(p, sharp, seed);
          const ref = legacy.get('buildEngineWave')(p, sharp, seed);
          expect(ours.real).toEqual(ref.real);
          expect(ours.imag).toEqual(ref.imag);
        }
      }
    }
  });

  it('a un spectre plus étendu à pleine charge qu\'au pied levé', () => {
    const energyAbove = (w: { real: Float32Array; imag: Float32Array }, k0: number) => {
      let e = 0;
      for (let k = k0; k < w.real.length; k++) e += w.real[k] ** 2 + w.imag[k] ** 2;
      return e;
    };
    const p = ENGINES.v8;
    expect(energyAbove(engineWaveSpectrum(p, true, 1), 40)).toBeGreaterThan(energyAbove(engineWaveSpectrum(p, false, 1), 40) * 4);
  });
});
