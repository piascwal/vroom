import { describe, expect, it } from 'vitest';
import { ENGINES, bodyResonances } from '../src/engine/profiles';
import { loadLegacy } from './legacy';

const legacy = loadLegacy(
  ['ENGINES', 'RUMBLE_OVERRIDES', 'FIRING_OVERRIDES', 'BODY_OVERRIDES', 'bodyResonances'],
  {},
  ['Object.entries(ENGINES).forEach'],
);

describe('profils moteur', () => {
  // Tondeuse à Gazon et Funk Machine ont été retirées volontairement (décembre 2026).
  const REMOVED = ['tondeuse', 'funky'];

  it('reprennent exactement les réglages du mono-fichier, moteurs retirés à part', () => {
    const ref = { ...legacy.get('ENGINES') };
    for (const k of REMOVED) delete ref[k];
    // l'effet « wah funky » a disparu avec la Funk Machine
    // `voicing` règle la synthèse par combustion, que le mono-fichier ne connaissait pas
    const sansVoix = Object.fromEntries(Object.entries(ENGINES).map(([k, { voicing, ...p }]) => [k, p]));
    expect(sansVoix).toEqual(ref);
    expect(Object.keys(ENGINES)).not.toContain('tondeuse');
    expect(Object.keys(ENGINES)).not.toContain('funky');
  });

  it('donnent les mêmes résonances de caisse, préréglées ou déduites', () => {
    for (const [key, p] of Object.entries(ENGINES)) {
      expect(bodyResonances(key, p)).toEqual(legacy.get('bodyResonances')(key, p));
    }
    const atelier = { ...ENGINES.custom, cylinders: 3, brightness: 1.4, roughness: 0.9 };
    expect(bodyResonances('user:x', atelier)).toEqual(legacy.get('bodyResonances')('user:x', atelier));
  });
});
