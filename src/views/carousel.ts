// Carrousel des vues : on fait défiler horizontalement (glisser du doigt, molette ou pavé
// horizontal, flèches ← →, ou les points en haut d'écran) entre « aucun compteur », les
// compteurs, les habitacles et les affichages tête haute. Le choix est mémorisé.
//
// La vue « Compteurs » est celle du HTML (les deux cadrans) ; toutes les autres se dessinent
// sur une toile transparente posée sur la route (#hudCanvas).
import type { CockpitView, ViewFrame } from './frame';
import { digitalView } from './digital';
import { raceHudView } from './race-hud';
import { f1CockpitView } from './f1-cockpit';
import { gtCockpitView } from './gt-cockpit';
import { byId } from '../ui/dom';
import { cameraState } from '../cockpit/state';
import { updateCamera } from '../render/camera';

const noneView: CockpitView = { key: 'aucun', label: 'Aucun compteur', draw() {} };
const gaugesView: CockpitView = { key: 'compteurs', label: 'Compteurs' };

/** De gauche à droite : tout à gauche, rien ; puis les compteurs, puis le reste. */
export const VIEWS: CockpitView[] = [noneView, gaugesView, f1CockpitView, gtCockpitView, digitalView, raceHudView];
const STORE = 'vroomView';

let index = 1;
let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;
let cssW = 0, cssH = 0;
let pager: HTMLElement;
let pagerTimer = 0;

// habitacles 3D : module chargé à la demande, toile WebGL à part
type Cockpit3D = typeof import('./cockpit3d');
let canvas3d: HTMLCanvasElement;
let c3d: Cockpit3D | null = null;
let c3dState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';

function load3d() {
  if (c3dState !== 'idle') return;
  c3dState = 'loading';
  import('./cockpit3d').then((mod) => {
    try { mod.init(canvas3d); c3d = mod; c3dState = 'ready'; }
    catch (e) { console.warn('Habitacle 3D indisponible, dessin 2D à la place :', e); c3dState = 'failed'; }
  }).catch((e) => { console.warn('Habitacle 3D non chargé :', e); c3dState = 'failed'; });
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cssW = window.innerWidth; cssH = window.innerHeight;
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function apply(showPager: boolean) {
  const v = VIEWS[index];
  document.body.dataset.view = v.key;
  pager.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === index));
  (pager.querySelector('.view-name') as HTMLElement).textContent = v.label;
  if (!v.draw) ctx.clearRect(0, 0, cssW, cssH);
  canvas3d.hidden = !v.scene3d;
  // la route se dessine depuis la hauteur d'œil de la vue (bas dans une monoplace)
  cameraState.eyeHeight = v.eyeHeight ?? 1.8;
  cameraState.cockpit = !!v.scene3d;
  updateCamera();
  if (v.scene3d) load3d();
  try { localStorage.setItem(STORE, v.key); } catch (e) {}
  if (showPager) {
    pager.classList.add('show');
    clearTimeout(pagerTimer);
    pagerTimer = window.setTimeout(() => pager.classList.remove('show'), 1800);
  }
}

export function goTo(i: number, showPager = true) {
  index = Math.max(0, Math.min(VIEWS.length - 1, i));
  apply(showPager);
}
const step = (d: number) => goTo(index + d);

/** Les gestes ne comptent que sur la route : jamais sur un bouton, un menu ou un panneau. */
function onRoad(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.closest) return true;
  return !el.closest('button, a, input, select, textarea, label, .menu-panel, .panel, .sd-screen, .disclaimer-overlay, .cgu-overlay, .pedal, .rev-pedal');
}

function bindGestures() {
  // glisser : un geste nettement horizontal d'au moins 60 px
  let x0 = 0, y0 = 0, active = false;
  window.addEventListener('pointerdown', (e) => {
    if (!onRoad(e.target)) return;
    active = true; x0 = e.clientX; y0 = e.clientY;
  }, { passive: true });
  window.addEventListener('pointerup', (e) => {
    if (!active) return;
    active = false;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  }, { passive: true });
  window.addEventListener('pointercancel', () => { active = false; });
  // molette ou pavé tactile horizontal : un cran par geste
  let acc = 0, lastWheel = 0;
  window.addEventListener('wheel', (e) => {
    if (!onRoad(e.target) || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    const now = performance.now();
    if (now - lastWheel > 400) acc = 0;
    lastWheel = now;
    acc += e.deltaX;
    if (Math.abs(acc) > 80) { step(acc > 0 ? 1 : -1); acc = 0; lastWheel = now + 400; }
  }, { passive: true });
  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
}

export function initViews() {
  canvas = byId<HTMLCanvasElement>('hudCanvas');
  ctx = canvas.getContext('2d')!;
  pager = byId('viewPager');
  canvas3d = document.createElement('canvas');
  canvas3d.id = 'cockpit3d';
  canvas3d.hidden = true;
  canvas.after(canvas3d);
  VIEWS.forEach((v, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = v.label;
    b.setAttribute('aria-label', v.label);
    b.addEventListener('click', () => goTo(i));
    pager.querySelector('.dots')!.appendChild(b);
  });
  resize();
  window.addEventListener('resize', resize);
  bindGestures();

  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORE);
    // ancien réglage « compteurs masqués » (bouton œil) : on le reprend comme « aucun »
    if (!saved && localStorage.getItem('vroomGaugesHidden') === '1') saved = 'aucun';
  } catch (e) {}
  const i = VIEWS.findIndex((v) => v.key === saved);
  goTo(i >= 0 ? i : 1, false);
}

/** Dessin de la vue courante, appelé par la boucle principale à chaque image. */
export function drawView(f: ViewFrame) {
  const v = VIEWS[index];
  if (!v.draw || !ctx) return;
  ctx.clearRect(0, 0, cssW, cssH);
  if (v.scene3d && c3d && c3dState === 'ready') {
    try { c3d.render(v.scene3d, f, cssW, cssH); return; }
    catch (e) { console.warn('Habitacle 3D en échec, dessin 2D à la place :', e); c3dState = 'failed'; canvas3d.hidden = true; }
  }
  v.draw(ctx, cssW, cssH, f);
}
