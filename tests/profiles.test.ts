import { describe, expect, it } from 'vitest';
import { ENGINES, bodyResonances } from '../src/engine/profiles';
import { loadLegacy } from './legacy';

const legacy = loadLegacy(
  ['ENGINES', 'RUMBLE_OVERRIDES', 'FIRING_OVERRIDES', 'BODY_OVERRIDES', 'bodyResonances'],
  {},
  ['Object.entries(ENGINES).forEach'],
);

describe('profils moteur', () => {
  it('reprennent exactement les réglages du mono-fichier', () => {
    expect(ENGINES).toEqual(legacy.get('ENGINES'));
  });

  it('donnent les mêmes résonances de caisse, préréglées ou déduites', () => {
    for (const [key, p] of Object.entries(ENGINES)) {
      expect(bodyResonances(key, p)).toEqual(legacy.get('bodyResonances')(key, p));
    }
    const atelier = { ...ENGINES.custom, cylinders: 3, brightness: 1.4, roughness: 0.9 };
    expect(bodyResonances('user:x', atelier)).toEqual(legacy.get('bodyResonances')('user:x', atelier));
  });
});
