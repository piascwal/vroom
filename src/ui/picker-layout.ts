// Disposition des tuiles du sélecteur plein écran (calcul pur, testé).

export interface TileLayout {
  cols: number;
  tileWidth: number;
  tileHeight: number;
  /** la liste ne tient pas à l'écran, même aux dimensions minimales : elle défile */
  scrolls: boolean;
}

/** En dessous, une tuile ne se touche plus sans viser (px CSS). */
export const MIN_TILE_WIDTH = 145;
export const MIN_TILE_HEIGHT = 62;
const IDEAL_RATIO = 1.6;
const TALLEST = 0.9;                   // hauteur maximale, en part de la largeur

/** Le nombre de colonnes qui donne les plus grandes tuiles sans rien laisser hors de l'écran. */
export function layoutTiles(count: number, width: number, height: number, gap: number): TileLayout {
  const maxCols = Math.max(1, Math.min(count, Math.floor((width + gap) / (MIN_TILE_WIDTH + gap))));
  let best: TileLayout | null = null, bestScore = 0;
  for (let cols = 1; cols <= maxCols; cols++) {
    const rows = Math.ceil(count / cols);
    const tileWidth = Math.floor((width - gap * (cols - 1)) / cols);
    const tileHeight = Math.floor(Math.min((height - gap * (rows - 1)) / rows, tileWidth * TALLEST));
    if (tileHeight < MIN_TILE_HEIGHT) continue;
    const score = Math.min(tileWidth / IDEAL_RATIO, tileHeight);
    if (score > bestScore) { best = { cols, tileWidth, tileHeight, scrolls: false }; bestScore = score; }
  }
  if (best) return best;
  const tileWidth = Math.floor((width - gap * (maxCols - 1)) / maxCols);
  return { cols: maxCols, tileWidth, tileHeight: MIN_TILE_HEIGHT, scrolls: true };
}
