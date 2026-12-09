// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { visualMps } from './camera';

// --- DÉCOR DE BORD DE ROUTE ------------------------------------------------------------
// C'est lui qui porte la sensation de vitesse, bien plus que les traînées : un objet proche
// balaie l'écran en une fraction de seconde, un objet lointain bouge à peine. Le même
// défilement, à la même vitesse réelle, mais rendu lisible par le contraste des deux.
// Densité et distance d'approche décident à elles seules de la sensation de vitesse : un
// élément n'est spectaculaire que dans ses derniers mètres, quand il balaie l'écran d'un
// bord à l'autre. On le suit donc jusqu'à ce qu'il sorte du cadre de lui-même, et on en met
// assez pour qu'il s'en présente plusieurs par seconde.
//
// Depuis que la caméra est descendue à hauteur d'homme, une bonne part du travail est faite
// par le sol lui-même — tirets, vibreurs et traces de roue balaient le cadre bien plus vite
// qu'à quatre mètres. Le décor peut donc s'alléger d'un tiers sans rien perdre, et ce qui est
// économisé finance des volumes autrement plus coûteux à dessiner qu'une silhouette plate.
export const PROP_SPAN = 260;        // mètres de décor entretenus devant la voiture
export const roadProps = Array.from({ length: 34 }, (_, i) => ({
  dist: 5 + (i / 34) * PROP_SPAN,
  side: Math.random() < 0.5 ? -1 : 1,
  offset: 4.8 + Math.random() * 11,  // mètres depuis l'axe de la route
  scale: 0.75 + Math.random() * 0.6,
  seed: Math.random(),
  yaw: 0,                            // orientation, donnée en même temps que le type
  kind: null,                        // choisi dans la palette de la scène au premier rendu
}));
function respawnProp(pr){
  pr.dist += PROP_SPAN;
  pr.zone = undefined;
  pr.side = Math.random() < 0.5 ? -1 : 1;
  pr.offset = 4.8 + Math.random() * 11;
  pr.scale = 0.75 + Math.random() * 0.6;
  pr.seed = Math.random();
  pr.kind = null;
}

// Un rail longe la piste, un panneau se tourne vers elle, une pile de pneus est posée de
// travers : l'orientation fait autant que la forme pour qu'un décor ne paraisse pas aligné
// au cordeau.
// rails, panneaux, grillages et lampadaires sont du mobilier de série : ils ont tous
// exactement la même taille, et c'est ce qui les rend crédibles
export function propScale(kind){
  if(kind === 'barrier' || kind === 'panel' || kind === 'fence' || kind === 'streetlight') return 1;
  if(kind === 'torch' || kind === 'woodfence') return 1;
  if(kind === 'tyrestack' || kind === 'marshal' || kind === 'distboard') return 1;
  if(kind === 'house' || kind === 'barn' || kind === 'chalet' || kind === 'farmhouse' || kind === 'shack' || kind === 'billboard' || kind === 'mailbox') return 0.9 + Math.random() * 0.25;
  // une vache est une vache : pas de mise à l'échelle aléatoire sur du vivant
  if(kind === 'cow' || kind === 'pig' || kind === 'villager') return 1;
  return 0.75 + Math.random() * 0.6;
}

export function propYaw(kind, side){
  if(kind === 'barrier' || kind === 'fence' || kind === 'woodfence' || kind === 'torch') return 0;
  if(kind === 'cow' || kind === 'pig' || kind === 'villager') return 0;
  if(kind === 'panel') return side * (0.18 + Math.random() * 0.14);
  if(kind === 'building' || kind === 'tower' || kind === 'streetlight') return (Math.random() - 0.5) * 0.5;
  return Math.random() * Math.PI * 2;
}

// taches d'usure de la chaussée : rustines, reprises d'enrobé, traces d'huile
export const roadPatches = Array.from({ length: 14 }, (_, i) => ({
  dist: 4 + (i / 14) * PROP_SPAN * 0.6,
  lat: (Math.random() * 2 - 1) * 3.2,
  len: 0.8 + Math.random() * 2.2,   // demi-longueur, en mètres
  wid: 0.25 + Math.random() * 0.75, // demi-largeur, en mètres
  dark: Math.random() < 0.65,
}));
function respawnPatch(pt){
  pt.dist += PROP_SPAN * 0.6;
  pt.lat = (Math.random() * 2 - 1) * 3.2;
  pt.len = 0.8 + Math.random() * 2.2;
  pt.wid = 0.25 + Math.random() * 0.75;
  pt.dark = Math.random() < 0.65;
}

// Seconde couche, bien plus loin de la route : c'est le contraste entre ce qui file au ras
// du bitume et ce qui glisse lentement à l'arrière-plan qui donne la profondeur. Sans elle,
// tout le décor était collé au bord et la scène paraissait plate.
export const FAR_SPAN = 640;
// 20 éléments pour les scènes dessinées à la volée, 28 de plus en réserve pour celles dont
// le décor est pré-rendu : une copie d'image ne coûte presque rien, on peut boiser pour de bon
export const farProps = Array.from({ length: 48 }, (_, i) => ({
  i,
  dist: i < 20 ? 40 + (i / 20) * FAR_SPAN : 30 + ((i - 20) / 28) * FAR_SPAN,
  side: Math.random() < 0.5 ? -1 : 1,
  offset: 24 + Math.random() * 72,   // mètres depuis l'axe
  scale: 0.9 + Math.random() * 0.9,
  seed: Math.random(),
  lift: 0.35 + Math.random() * 1.1,   // ce qui flotte ne flotte pas tout à la même hauteur
  yaw: 0,
  kind: null,
}));
function respawnFarProp(pr){
  pr.dist += FAR_SPAN;
  pr.side = Math.random() < 0.5 ? -1 : 1;
  pr.offset = 24 + Math.random() * 72;
  pr.scale = 0.9 + Math.random() * 0.9;
  pr.seed = Math.random();
  pr.lift = 0.35 + Math.random() * 1.1;
  pr.kind = null;
}
// ce qui flotte au lieu de reposer au sol, en mètres au-dessus de l'horizon local
export function propLift(kind){
  if(kind === 'planet') return 55 + 0;
  if(kind === 'moon') return 40;
  return 0;
}

export let travelled = 0;   // mètres parcourus, sert d'ancre à tout ce qui défile avec la route

// Éléments placés à des distances fixes et non tirés au hasard : sur un circuit, les panneaux
// de freinage annoncent un virage par 300, 200 puis 100 mètres, toujours dans cet ordre.
const BRAKE_EVERY = 640;
// --- ZONES -------------------------------------------------------------------------------
// Une route de campagne ne longe pas la même forêt sur cent kilomètres : elle traverse un
// bois, puis des prés clôturés, un hameau, de nouveau des champs. Chaque scène qui le veut
// décrit ses zones (`sc.zones`) ; la route est découpée en tronçons de `sc.zoneLen` mètres et
// chaque tronçon tire sa zone d'un hachage de son numéro, jamais deux fois la même de suite.
// Tout est calculé à partir de la position au sol : en revenant au même endroit, on retrouve
// le même paysage.
const zhash = n => { const x = Math.sin(n * 91.345 + 7.13) * 43758.5453; return x - Math.floor(x); };
export function zoneIndexAt(sc, pos){
  const n = Math.floor(pos / (sc.zoneLen || 600));
  const pick = k => Math.floor(zhash(k) * sc.zones.length);
  let z = pick(n);
  if(z === pick(n - 1)) z = (z + 1) % sc.zones.length;
  return { n, z };
}
export function zoneAt(sc, pos){
  return sc.zones ? sc.zones[zoneIndexAt(sc, pos).z] : null;
}

export function sceneExtras(sc){
  const out = [];
  // éléments réguliers propres à une zone : clôtures des prés, panneau d'entrée de hameau…
  if(sc.zones){
    const ZL = sc.zoneLen || 600;
    const n0 = Math.floor(travelled / ZL), n1 = Math.floor((travelled + PROP_SPAN) / ZL);
    for(let n = n0; n <= n1; n++){
      const zone = sc.zones[zoneIndexAt(sc, n * ZL + 1).z];
      const start = n * ZL;
      (zone.rows || []).forEach((rw, ri) => {
        const a = Math.max(start + (rw.from || 0), travelled + 1.5), b = Math.min(start + ZL - (rw.to || 0), travelled + PROP_SPAN);
        for(let pos = Math.ceil(a / rw.every) * rw.every; pos < b; pos += rw.every){
          // `segment` : la rangée n'existe que par tronçons (une clôture s'arrête à un
          // chemin, reprend plus loin), un tronçon sur `keep` en moyenne, d'un côté à la fois
          (rw.sides || [-1, 1]).forEach(side => {
            if(rw.segment){
              const sn = Math.floor(pos / rw.segment);
              if(zhash(sn * 2 + (side > 0 ? 1 : 0) + ri * 17) > rw.keep) return;
            }
            out.push({ dist: pos - travelled, side, offset: rw.lat, kind: rw.kind, seed: 0,
            variant: (Math.round(pos / rw.every) + ri) % 2, scale: 1, yaw: 0, fixed: true });
          });
        }
      });
      // panneaux à l'entrée de la zone, côté droit
      (zone.signs || []).forEach(sg => {
        const d = start + sg.at - travelled;
        if(d > 1.5 && d < PROP_SPAN) out.push({ dist: d, side: sg.side || 1, offset: sg.lat || 5.2, kind: sg.kind, seed: 0, variant: sg.variant || 0, scale: 1, yaw: 0, fixed: true });
      });
    }
  }
  if(sc.poles){
    // une ligne de poteaux régulière : c'est l'écart constant qui la fait lire comme une ligne
    const E = sc.poles.every, n0 = Math.floor(travelled / E);
    for(let n = n0; n <= n0 + Math.ceil(PROP_SPAN / E) + 1; n++){
      const dist = n * E - travelled;
      if(dist > 1.5 && dist < PROP_SPAN){
        out.push({ dist, side: 1, offset: sc.poles.lat, kind: 'telpole', seed: 0, variant: n % 2, scale: 1, yaw: 0, fixed: true });
      }
    }
  }
  // rangées régulières d'un même élément des deux côtés (balises, réverbères…)
  (sc.rows || []).forEach(rw => {
    const E = rw.every, n0 = Math.floor(travelled / E);
    for(let n = n0; n <= n0 + Math.ceil(PROP_SPAN / E) + 1; n++){
      const dist = n * E - travelled + (rw.phase || 0);
      if(dist <= 1.5 || dist >= PROP_SPAN) continue;
      (rw.sides || [-1, 1]).forEach(side => {
        out.push({ dist: dist + (side < 0 ? (rw.stagger || 0) : 0), side, offset: rw.lat, kind: rw.kind, seed: 0,
          variant: side > 0 ? 0 : 1, scale: 1, yaw: 0, fixed: true });
      });
    }
  });
  if(sc.gantry){
    const E = sc.gantry.every, n0 = Math.floor(travelled / E);
    for(let n = n0; n <= n0 + 1; n++){
      const dist = n * E + 180 - travelled;
      if(dist > 1.5 && dist < PROP_SPAN) out.push({ dist, side: 1, offset: 0, kind: 'gantry', seed: 0, scale: 1, yaw: 0, fixed: true });
    }
  }
  if(!sc.boards) return out;
  const n0 = Math.floor(travelled / BRAKE_EVERY);
  for(let n = n0; n <= n0 + 1; n++){
    const corner = n * BRAKE_EVERY + 520;
    [[300, 2], [200, 1], [100, 0]].forEach(([m, v]) => {
      const dist = corner - m - travelled;
      if(dist > 1.5 && dist < PROP_SPAN){
        out.push({ dist, side: 1, offset: 5.9, kind: 'distboard', seed: 0, variant: v, scale: 1, yaw: 0, fixed: true });
      }
    });
  }
  return out;
}

// bruit lisse déterministe : les irrégularités de bord de chaussée doivent défiler avec la
// route et non scintiller d'une image à l'autre, donc elles s'indexent sur la distance réelle
export function roadNoise(u){
  const i = Math.floor(u), f = u - i;
  const h = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const a = h(i), b = h(i + 1);
  return a + (b - a) * (f * f * (3 - 2 * f)) - 0.5;   // -0.5 .. 0.5
}

// Un rail de sécurité longe la piste au plus près, un grillage se tient en retrait, un arbre
// pousse où il veut : la distance au bord fait partie de l'identité de l'élément.
export function propOffset(kind){
  if(kind === 'tyrestack') return 8.5 + Math.random() * 0.4;   // contre le mur du circuit
  if(kind === 'marshal')   return 7.6 + Math.random() * 0.6;
  if(kind === 'barrier') return 5.2 + Math.random() * 0.5;
  if(kind === 'tyres')   return 5.6 + Math.random() * 1.2;
  if(kind === 'panel')   return 7.0 + Math.random() * 2.5;
  if(kind === 'fence')   return 8.5 + Math.random() * 1.5;
  // les bêtes paissent dans le pré, pas sur l'accotement ; le personnage se tient plus près
  if(kind === 'cow' || kind === 'pig') return 7.5 + Math.random() * 7;
  if(kind === 'villager') return 6.2 + Math.random() * 3;
  if(kind === 'torch') return 4.7 + Math.random() * 0.5;
  if(kind === 'woodfence') return 5.8 + Math.random() * 0.6;
  if(kind === 'marker' || kind === 'snowpole') return 4.8 + Math.random() * 0.8;
  if(kind === 'lightpost') return 4.5;
  // les maisons se tiennent en retrait de la route, derrière leur jardin
  if(kind === 'house' || kind === 'farmhouse' || kind === 'chalet') return 11 + Math.random() * 9;
  if(kind === 'barn') return 14 + Math.random() * 10;
  if(kind === 'shack') return 10 + Math.random() * 8;
  if(kind === 'billboard') return 9 + Math.random() * 4;
  if(kind === 'mailbox') return 5.0 + Math.random() * 0.4;
  return 5.5 + Math.random() * 10;
}

export function updateScenery(dt, speedKmh){
  const mps = visualMps(speedKmh);
  travelled += mps * dt;
  roadProps.forEach(pr => { pr.dist -= mps * dt; if(pr.dist < 1.5) respawnProp(pr); });
  farProps.forEach(pr => { pr.dist -= mps * dt; if(pr.dist < 12) respawnFarProp(pr); });
  roadPatches.forEach(pt => { pt.dist -= mps * dt; if(pt.dist < 3) respawnPatch(pt); });
}
