// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { spriteState } from '../cockpit/state';
import { seededRandom } from '../audio/engine-wave';
import { visctx } from './camera';

// Halos pré-calculés une fois dans une toile hors écran. Créer un dégradé radial par lampe
// et par image est de loin le poste le plus coûteux d'un canvas — un redimensionnement
// d'image, lui, est presque gratuit.
function makeRadialSprite(rgb, stops, size){
  const px = size || 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
  stops.forEach(([pos, a]) => grad.addColorStop(pos, `rgba(${rgb},${a})`));
  g.fillStyle = grad;
  g.fillRect(0, 0, px, px);
  return cv;
}
// halo de lampe : un cœur vif qui s'éteint vite
const makeGlowSprite = rgb => makeRadialSprite(rgb, [[0, 0.9], [0.3, 0.34], [1, 0]]);
// Nappe des phares : même principe que les halos ci-dessus. Un dégradé radial recréé à
// chaque image sur toute la largeur de l'écran coûtait à lui seul plusieurs images par
// seconde ; le sprite, lui, se redimensionne pour presque rien.
// La nappe des phares veut une décroissance bien plus douce qu'un halo de lampe : avec le
// profil d'un halo, elle se lit comme une flaque lumineuse posée sur la route au lieu d'un
// éclairement diffus.
export const BEAM_SPRITE = makeRadialSprite('255,236,205', [[0, 0.42], [0.25, 0.30], [0.5, 0.176], [0.78, 0.05], [1, 0]], 128);
// Vignettage : dépend uniquement des dimensions du canevas, donc rendu une fois puis
// conservé jusqu'au prochain redimensionnement.
let vignetteSprite = null, vignetteKey = '';
export function getVignette(w, h, vpY){
  const key = w + 'x' + h;
  if(vignetteKey === key && vignetteSprite) return vignetteSprite;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const cy = vpY + (h - vpY) * 0.45;
  const grad = g.createRadialGradient(w / 2, cy, Math.min(w, h) * 0.28, w / 2, cy, Math.max(w, h) * 0.78);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.42)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  vignetteSprite = cv; vignetteKey = key;
  return cv;
}

export const GLOW_WARM = makeGlowSprite('255,205,130');
export const GLOW_CYAN = makeGlowSprite('90,220,255');
export const GLOW_RED = makeGlowSprite('255,60,40');
export const GLOW_MIST = makeRadialSprite('200,208,220', [[0, 0.55], [0.5, 0.22], [1, 0]]);
export function drawGlow(sprite, x, y, r, alpha){
  // l'opacité en cours est conservée : le décor lointain est dessiné en fondu, et un halo
  // rendu à pleine opacité au milieu ferait ressortir la lampe devant son propre poteau
  const prev = visctx.globalAlpha;
  visctx.globalAlpha = prev * alpha;
  visctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
  visctx.globalAlpha = prev;
}

// Silhouettes d'horizon : calculées une seule fois par scène et par largeur d'écran, puis
// simplement décalées à l'écran (parallaxe) — recalculer un profil de montagne à chaque
// image le ferait grouiller.
spriteState.decorCache = { key: null, pts: null };
export function decorProfile(kind, W){
  const key = kind + ':' + W;
  if(spriteState.decorCache.key === key) return spriteState.decorCache.pts;
  const rnd = seededRandom(kind.length * 7919 + Math.round(W));
  const n = kind === 'peaks' ? 30 : 20;
  const span = W * 1.6;
  const pts = [];
  for(let i = 0; i <= n; i++){
    const x = -W * 0.3 + (i / n) * span;
    let h;
    if(kind === 'peaks'){
      // deux échelles superposées : des sommets nettement irréguliers, pas une scie régulière
      h = 0.32 + 0.68 * Math.pow(rnd(), 1.5);
      h *= 0.55 + 0.45 * Math.abs(Math.sin(i * 0.7 + 1.2));
    } else if(kind === 'skyline'){
      // gratte-ciel : des hauteurs très contrastées, c'est ce qui fait une ligne de ville
      h = 0.15 + Math.pow(rnd(), 2.2) * 0.95;
    } else if(kind === 'blocks'){
      // collines de blocs : hauteurs quantifiées, jamais de pente continue
      h = 0.22 + Math.round(rnd() * 4) * 0.17;
    } else if(kind === 'stands'){
      // gradins : des blocs francs et des paliers, pas un relief naturel
      h = 0.28 + Math.round(rnd() * 3) * 0.2;
    } else if(kind === 'dunes'){
      h = 0.32 + 0.26 * Math.sin(i * 0.55) + 0.16 * Math.sin(i * 1.9 + 0.6) + rnd() * 0.1;
    } else {
      h = 0.28 + 0.22 * Math.sin(i * 0.42 + 0.4) + 0.1 * Math.sin(i * 1.3) + rnd() * 0.07;
    }
    pts.push([x, Math.max(0.05, Math.min(1, h))]);
  }
  pts[pts.length - 1][1] = pts[0][1]; // profil refermé : il peut se répéter sans marche visible
  spriteState.decorCache = { key, pts };
  return pts;
}
