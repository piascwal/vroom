// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { paintState } from '../cockpit/state';

// --- véhicules vus de l'arrière ---------------------------------------------------------
// Une caisse rectangulaire ne ressemble à rien : ce qui fait lire « voiture » de dos, c'est
// la superposition de trois volumes de largeurs différentes (roues, caisse, habitacle), le
// creux sombre sous le pare-chocs, et deux feux à hauteur d'épaule. Tout est proportionnel à
// la largeur projetée, donc juste à toutes les distances.
// mélange de deux couleurs hex : sert à faire fondre le sol et le décor dans le ciel de la
// scène, ce qui est toute la différence entre un aplat et une perspective aérienne
export function mix(a, b, t){
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const f = sh => Math.round((((pa >> sh) & 255) * (1 - t)) + (((pb >> sh) & 255) * t));
  return `rgb(${f(16)},${f(8)},${f(0)})`;
}
// Rampe adoucie. Une rampe linéaire qui s'arrête net laisse une arête bien visible : l'œil
// ne lit pas la valeur mais la cassure de pente (bandes de Mach). On échelonne donc le
// mélange sur une courbe qui s'aplatit longtemps avant de toucher zéro, ce qui supprime la
// cassure — le fondu du sol court ainsi jusqu'au bas de l'écran sans limite visible.
// Dégradés verticaux mis en cache. Remplir toute la hauteur du sol avec un dégradé à chaque
// image coûte cher. Un dégradé vertical n'ayant aucune variation horizontale, on le rend une
// fois dans une bande d'un pixel de large qu'on étire ensuite : un redimensionnement d'image
// est presque gratuit, et le résultat est identique au pixel près.
// Tampon de pixellisation : la scène est rendue normalement, puis réduite au plus proche
// voisin et réagrandie. Un seul aller-retour suffit à ramener toute l'image — décor, route,
// véhicules, halos — sur une grille de gros pixels, sans avoir à pixelliser chaque élément.
paintState.pixelBuf = null;

const stripCache = new Map();
export function verticalStrip(key, h, paint){
  const px = Math.max(1, Math.round(h));
  const hit = stripCache.get(key);
  if(hit && hit.h === px) return hit.cv;
  const cv = document.createElement('canvas');
  cv.width = 1; cv.height = px;
  paint(cv.getContext('2d'), px);
  stripCache.set(key, { h: px, cv });
  return cv;
}

export function easedStops(grad, colorAt, steps, power){
  for(let i = 0; i <= steps; i++){
    const t = i / steps;
    grad.addColorStop(t, colorAt(Math.pow(1 - t, power)));
  }
}
export function rgba(hex, a){
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function shade(hex, amt){
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
// coins arrondis : une caisse à angles vifs trahit le rectangle dont elle est faite
export function boxPath(ctx, x, y, w, h, r){
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr); ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr); ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
