import { describe, expect, it } from 'vitest';
import { ENGINES } from '../src/engine/profiles';
import { MIN_TILE_HEIGHT, MIN_TILE_WIDTH, layoutTiles } from '../src/ui/picker-layout';

const GAP = 8;
// place laissée à la grille, une fois la barre du haut et les marges retirées
const SCREENS: [string, number, number][] = [
  ['téléphone, barres du navigateur visibles', 370, 580],
  ['téléphone à l\'horizontale', 820, 300],
  ['écran Tesla', 1150, 760],
];
// les moteurs livrés (sans le brouillon) et neuf paysages (puis onze), plus une tuile d'action chacun
const ENGINE_TILES = Object.keys(ENGINES).length;
const SCENE_TILES = 9 + 1;

describe('sélecteur plein écran', () => {
  it.each(SCREENS)('tout tient sans défiler : %s', (_, w, h) => {
    for (const count of [ENGINE_TILES, SCENE_TILES, SCENE_TILES + 2]) {
      const t = layoutTiles(count, w, h, GAP);
      const rows = Math.ceil(count / t.cols);
      expect(t.scrolls).toBe(false);
      expect(t.tileHeight).toBeGreaterThanOrEqual(MIN_TILE_HEIGHT);
      expect(t.tileWidth).toBeGreaterThanOrEqual(MIN_TILE_WIDTH);
      expect(rows * t.tileHeight + (rows - 1) * GAP).toBeLessThanOrEqual(h);
      expect(t.cols * t.tileWidth + (t.cols - 1) * GAP).toBeLessThanOrEqual(w);
    }
  });

  it('défile plutôt que de rapetisser les tuiles quand la liste est trop longue', () => {
    const t = layoutTiles(40, 370, 580, GAP);
    expect(t).toMatchObject({ cols: 2, tileHeight: MIN_TILE_HEIGHT, scrolls: true });
  });
});
