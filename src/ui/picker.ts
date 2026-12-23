// Sélecteur plein écran des moteurs et des paysages.
//
// Il recouvre la route le temps du choix : de grandes tuiles, dimensionnées pour que toute la
// liste tienne à l'écran sans défiler (picker-layout.ts), et un seul appui pour choisir et
// revenir à la route.
import type { EngineProfile } from '../engine/profiles';
import { byId } from './dom';
import { layoutTiles } from './picker-layout';

export type PickerKind = 'engine' | 'scene';

const screen = byId('pickScreen');
const views = {
  engine: { tab: byId('pickEngineTab'), grid: byId('engineDropdown'), opener: byId('engineBtn') },
  scene: { tab: byId('pickSceneTab'), grid: byId('sceneDropdown'), opener: byId('sceneBtn') },
};
let shown: PickerKind = 'engine';

function layout(): void {
  const { grid } = views[shown];
  const css = getComputedStyle(grid);
  const width = grid.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  const height = grid.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
  if (width <= 0 || height <= 0) return;
  const tiles = layoutTiles(grid.childElementCount, width, height, parseFloat(css.columnGap) || 0);
  const font = Math.max(17, Math.min(34, tiles.tileWidth * 0.112, tiles.tileHeight * 0.32));
  grid.style.setProperty('--cols', String(tiles.cols));
  grid.style.setProperty('--tile-h', `${tiles.tileHeight}px`);
  grid.style.setProperty('--tile-font', `${font.toFixed(1)}px`);
  grid.classList.toggle('compact', tiles.tileHeight < 84);     // le nom seul
  grid.classList.toggle('medium', tiles.tileHeight < 140);     // sans la ligne de caractéristiques
  grid.classList.toggle('scrolls', tiles.scrolls);
}

export function openPicker(kind: PickerKind): void {
  shown = kind;
  screen.hidden = false;
  for (const [key, view] of Object.entries(views)) {
    view.grid.hidden = key !== kind;
    view.tab.classList.toggle('on', key === kind);
    view.tab.setAttribute('aria-pressed', String(key === kind));
  }
  layout();
  const current = views[kind].grid.querySelector<HTMLElement>('.selected .pick-main');
  current?.focus({ preventScroll: true });
  current?.scrollIntoView({ block: 'nearest' });
}

export function closePicker(): void {
  if (screen.hidden) return;
  screen.hidden = true;
  views[shown].opener.focus({ preventScroll: true });
}

export function markSelected(kind: PickerKind, key: string): void {
  views[kind].grid.querySelectorAll<HTMLElement>('.pick-tile').forEach(tile => {
    const selected = tile.dataset.key === key;
    tile.classList.toggle('selected', selected);
    tile.querySelector('.pick-main')?.setAttribute('aria-pressed', String(selected));
  });
}

function makeTile(className: string, name: string, onPick: () => void): { tile: HTMLElement; main: HTMLButtonElement } {
  const tile = document.createElement('div');
  tile.className = `pick-tile ${className}`;
  const main = document.createElement('button');
  main.type = 'button';
  main.className = 'pick-main';
  const label = document.createElement('span');
  label.className = 'pick-name';
  label.textContent = name;
  main.append(label);
  main.addEventListener('click', onPick);
  tile.append(main);
  return { tile, main };
}

/** Tuile d'action, à la suite des choix (nouveau moteur, ambiance sonore). */
export function actionTile(name: string, onPick: () => void): { tile: HTMLElement; main: HTMLButtonElement } {
  return makeTile('action', name, onPick);
}

// Architecture des moteurs livrés qui ne sont pas en V.
const BANKS: Record<string, 'line' | 'flat' | 'v' | 'w'> = { mecanique: 'line', turbo4: 'line', porsche: 'flat', bugatti: 'w' };

/** Les pistons vus de dessus : la silhouette du moteur, lisible avant son nom. */
function pistons(key: string, cylinders: number): string {
  const banks = BANKS[key] ?? (cylinders === 2 || cylinders > 4 ? 'v' : 'line');
  const rows = banks === 'line' ? 1 : banks === 'w' ? 4 : 2;
  const perRow = Math.ceil(cylinders / rows);
  const shift = banks === 'v' || banks === 'w' ? 5 : 0;  // bancs décalés d'un demi-entraxe
  const pitch = banks === 'flat' ? 15 : 10.5;            // le vilebrequin passe entre les bancs à plat
  let shapes = '';
  for (let i = 0; i < cylinders; i++) {
    const row = i % rows;
    shapes += `<circle cx="${5 + Math.floor(i / rows) * 10 + (row % 2) * shift}" cy="${5 + row * pitch}" r="3.8"/>`;
  }
  const w = perRow * 10 + shift, h = 10 + (rows - 1) * pitch;
  if (banks === 'flat') shapes += `<path d="M1 ${h / 2}H${w - 1}"/>`;
  return `<svg class="pick-pistons" viewBox="0 0 ${w} ${h}" style="--ratio:${(w / h).toFixed(3)}" aria-hidden="true">${shapes}</svg>`;
}

export function engineTile(key: string, engine: EngineProfile, onPick: () => void, onEdit?: () => void): HTMLElement {
  const { tile, main } = makeTile('engine', engine.name, onPick);
  tile.dataset.key = key;
  main.insertAdjacentHTML('afterbegin', pistons(key, engine.cylinders));
  const spec = document.createElement('span');
  spec.className = 'pick-spec';
  spec.textContent = `${engine.cylinders} cyl. · ${engine.maxRPM.toLocaleString('fr-FR')} tr/min`;
  main.append(spec);
  if (onEdit) {
    tile.classList.add('editable');
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'pick-edit';
    edit.textContent = '✎';
    edit.setAttribute('aria-label', `Modifier ${engine.name}`);
    edit.addEventListener('click', onEdit);
    tile.append(edit);
  }
  return tile;
}

// Un aperçu par paysage, nommé d'après sa clé dans SCENES (tools/paysages/apercus.mjs).
const PREVIEWS = import.meta.glob<string>('../assets/apercus/*.webp', { eager: true, query: '?url', import: 'default' });

export function sceneTile(key: string, scene: { name: string; sky: string[]; ground: string | null; road: string[] }, onPick: () => void): HTMLElement {
  const { tile } = makeTile('scene', scene.name, onPick);
  tile.dataset.key = key;
  // sans aperçu, un dégradé aux couleurs de la scène tient lieu d'image
  const colors = `linear-gradient(180deg, ${scene.sky.join(', ')} 45%, ${scene.ground ?? scene.road[0]} 46%)`;
  const url = PREVIEWS[`../assets/apercus/${key}.webp`];
  tile.style.backgroundImage = url ? `url("${url}"), ${colors}` : colors;
  return tile;
}

// Branchements exécutés une fois tous les modules chargés (appelé par initMenus).
export function initPicker(): void {
  for (const kind of ['engine', 'scene'] as const) {
    views[kind].opener.addEventListener('click', () => openPicker(kind));
    views[kind].tab.addEventListener('click', () => openPicker(kind));
  }
  byId('pickClose').addEventListener('click', closePicker);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') closePicker(); });
  new ResizeObserver(layout).observe(screen);
}
