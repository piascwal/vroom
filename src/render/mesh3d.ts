// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { visctx } from './camera';
import { GLOW_CYAN, GLOW_WARM, drawGlow } from './sprites';
import { propLift } from './scenery';
import { boxPath, shade } from './paint';

// Silhouettes de bord de route. Volontairement sommaires : à la vitesse où elles défilent,
// c'est la forme générale qui compte, et un détail coûteux ne serait jamais vu.
// ---------------------------------------------------------------------
// 4e. MICRO-MOTEUR 3D — volumes de bord de piste
// ---------------------------------------------------------------------
// Les silhouettes plates grossissent sans jamais montrer un autre côté : quel que soit le
// soin mis à les dessiner, elles restent des découpes en carton. Ici les éléments sont de
// vrais volumes — une poignée de sommets, projetés UN PAR UN dans la même caméra que la
// route, dont on connaît la focale, la hauteur et l'horizon. Chaque sommet a sa propre
// distance, donc sa propre échelle : la face avant d'une caisse est plus grande que sa face
// arrière, et l'objet pivote réellement sur lui-même quand on le dépasse.
//
// Pas de bibliothèque : le profil de performance montrait que le JavaScript ne pesait que
// 7 % du temps, tout le reste étant du remplissage de pixels. Quelques centaines de
// triangles de plus tiennent dans cette marge ; une dépendance WebGL, elle, coûterait
// l'autonomie du fichier et supposerait un GPU dont on ne sait rien sur l'écran de la voiture.

// Caisse : 8 sommets, 5 faces (le dessous ne se voit jamais). Les couleurs sont figées par
// face plutôt que recalculées d'un éclairage, ce qui est stable et ne coûte rien.
function meshBox(w, h, d, top, side, front, y0){
  const x = w / 2, z = d / 2, b = y0 || 0, t = b + h;
  return {
    v: [[-x,b,-z],[x,b,-z],[x,b,z],[-x,b,z],[-x,t,-z],[x,t,-z],[x,t,z],[-x,t,z]],
    f: [[0,1,5,4,front],[2,3,7,6,front],[3,0,4,7,side],[1,2,6,5,side],[4,5,6,7,top]],
  };
}
// Prisme à n pans, pour tout ce qui est rond de loin (pneus, fûts)
function meshPrism(r, h, n, top, side, y0){
  const v = [], f = [], b = y0 || 0, t = b + h;
  for(let i = 0; i < n; i++){
    const a = (i / n) * Math.PI * 2;
    v.push([Math.cos(a) * r, b, Math.sin(a) * r]);
    v.push([Math.cos(a) * r, t, Math.sin(a) * r]);
  }
  for(let i = 0; i < n; i++){
    const j = (i + 1) % n;
    f.push([i * 2, j * 2, j * 2 + 1, i * 2 + 1, side]);
  }
  const cap = [];
  for(let i = 0; i < n; i++) cap.push(i * 2 + 1);
  cap.push(top);
  f.push(cap);
  return { v, f };
}
// Assemblage : plusieurs volumes translatés en un seul maillage
function meshMerge(parts){
  const v = [], f = [];
  parts.forEach(pt => {
    const off = v.length;
    pt.m.v.forEach(p => v.push([p[0] + (pt.x || 0), p[1] + (pt.y || 0), p[2] + (pt.z || 0)]));
    pt.m.f.forEach(face => f.push(face.slice(0, -1).map(i => i + off).concat(face[face.length - 1])));
  });
  return { v, f };
}

// Immeuble : la caisse, puis les fenêtres allumées posées en très léger relief sur la face
// avant. Chaque fenêtre est un vrai quadrilatère à quatre sommets, donc sa perspective est
// juste — bien plus convaincant qu'une grille peinte à plat, qui ne se déforme jamais.
function meshBuilding(w, h, d, variant){
  const box = meshBox(w, h, d, '#39415a', '#141924', '#1e2432');
  const v = box.v.slice(), f = box.f.slice();
  const cols = 3 + (variant % 2), rows = 5 + (variant % 3);
  const mw = (w * 0.78) / cols, mh = (h * 0.82) / rows;
  const z = -d / 2 - 0.05;
  for(let r = 0; r < rows; r++){
    for(let c = 0; c < cols; c++){
      if(((r * 7 + c * 13 + variant * 5) % 5) >= 2) continue;   // toutes ne sont pas allumées
      const x0 = -w * 0.39 + c * mw + mw * 0.22, x1 = x0 + mw * 0.56;
      const y0 = h * 0.09 + r * mh + mh * 0.22, y1 = y0 + mh * 0.5;
      const o = v.length;
      v.push([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
      f.push([o, o + 1, o + 2, o + 3, ((r + c) % 3) ? '#ffd68c' : '#bcdcff']);
    }
  }
  return { v, f };
}

// Lampadaire : mât, crosse et boîtier. Le halo reste une image pré-calculée par-dessus.
function meshStreetlight(){
  return meshMerge([
    { m: meshBox(0.26, 7.6, 0.26, '#5a626c', '#343a42', '#454c55') },
    { m: meshBox(1.9, 0.20, 0.20, '#5a626c', '#343a42', '#454c55'), x: 0.95, y: 7.4 },
    { m: meshBox(0.7, 0.22, 0.34, '#ffe6b4', '#8a7c5e', '#d8c496'), x: 1.9, y: 7.2 },
  ]);
}

// Les volumes. Dimensions en mètres, comme tout le reste de la scène.
const MESHES = {
  barrier: meshMerge([
    { m: meshBox(1.55, 0.52, 0.30, '#f2f5f8', '#c8cdd4', '#eef1f4', 0.42) },   // lisse haute
    { m: meshBox(1.55, 0.22, 0.30, '#d33a3a', '#a52c2c', '#d33a3a', 0.20) },   // bande rouge
    { m: meshBox(0.16, 0.62, 0.16, '#8d949c', '#6e747b', '#7d848c') },         // poteau
  ]),
  panel: meshMerge([
    { m: meshBox(3.4, 1.5, 0.22, '#e8ecf0', '#9aa3ad', '#1f6fc4', 1.1) },
    { m: meshBox(0.18, 1.15, 0.18, '#8d949c', '#6e747b', '#7d848c'), x: -1.2 },
    { m: meshBox(0.18, 1.15, 0.18, '#8d949c', '#6e747b', '#7d848c'), x: 1.2 },
  ]),
  tyres: meshMerge([
    { m: meshPrism(0.48, 0.30, 7, '#2a2d31', '#1a1c1f', 0.00) },
    { m: meshPrism(0.48, 0.30, 7, '#2a2d31', '#1a1c1f', 0.31) },
    { m: meshPrism(0.48, 0.30, 7, '#3a3d41', '#1a1c1f', 0.62) },
    { m: meshBox(1.15, 0.10, 1.15, '#e8e2d2', '#c0bba9', '#d8d2c2', 0.92) },   // couvercle
  ]),
  fence: meshMerge([
    { m: meshBox(0.20, 5.2, 0.20, '#aab2bb', '#7d848c', '#9aa3ad') },
    { m: meshBox(0.14, 0.14, 1.6, '#aab2bb', '#7d848c', '#9aa3ad'), y: 5.0 },  // potence
  ]),
  streetlight: meshStreetlight(),
  building: meshBuilding(9, 21, 9, 0),
  building1: meshBuilding(12, 15, 8, 1),
  building2: meshBuilding(7, 28, 7, 2),
  tower: meshMerge([
    { m: meshBox(0.5, 21, 0.5, '#5a626c', '#2e343c', '#41474f') },
    { m: meshBox(3.2, 0.3, 0.3, '#5a626c', '#2e343c', '#41474f'), y: 18.5 },
    { m: meshBox(2.4, 0.3, 0.3, '#5a626c', '#2e343c', '#41474f'), y: 20 },
  ]),
};
// trois gabarits d'immeuble, tirés d'après la graine pour ne pas aligner des jumeaux
export function meshFor(kind, seed){
  if(kind === 'building') return MESHES[['building', 'building1', 'building2'][Math.floor(seed * 3) % 3]];
  return MESHES[kind];
}

// Rendu d'un maillage : chaque sommet projeté avec sa propre distance, faces triées de la
// plus lointaine à la plus proche (peintre) et faces arrière écartées au signe de leur aire.
export function drawMesh(mesh, project, oLat, oDist, s, yaw){
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const n = mesh.v.length;
  const px = new Array(n), py = new Array(n), pz = new Array(n);
  for(let i = 0; i < n; i++){
    const p = mesh.v[i];
    const x = p[0] * s, y = p[1] * s, z = p[2] * s;
    const rx = x * cy + z * sy;
    const rz = -x * sy + z * cy;
    const d = oDist + rz;
    if(d < 0.4) return;            // le volume traverse la caméra : on l'abandonne
    pz[i] = d;
    const q = project(oLat + rx, y, d);
    px[i] = q[0]; py[i] = q[1];
  }
  const faces = mesh.f;
  const order = [];
  for(let k = 0; k < faces.length; k++){
    const f = faces[k];
    let acc = 0;
    for(let i = 0; i < f.length - 1; i++) acc += pz[f[i]];
    order.push([acc / (f.length - 1), k]);
  }
  order.sort((a, b) => b[0] - a[0]);
  for(let o = 0; o < order.length; o++){
    const f = faces[order[o][1]];
    const m = f.length - 1;
    // aire signée : négative ou positive selon le sens de parcours, donc face cachée
    let area = 0;
    for(let i = 0; i < m; i++){
      const a = f[i], b = f[(i + 1) % m];
      area += px[a] * py[b] - px[b] * py[a];
    }
    if(area >= 0) continue;   // face tournant à l'envers : elle nous montre son dos
    visctx.fillStyle = f[m];
    visctx.beginPath();
    visctx.moveTo(px[f[0]], py[f[0]]);
    for(let i = 1; i < m; i++) visctx.lineTo(px[f[i]], py[f[i]]);
    visctx.closePath();
    visctx.fill();
  }
}

export function drawProp(kind, x, y, s, sc, seed){
  if(s < 0.5) return;   // trop loin pour qu'il en reste quoi que ce soit de lisible
  const leaf = sc.foliage || ['#1e2a1e', '#141c14'];
  const c = leaf[seed < 0.5 ? 0 : 1];
  const ctx = visctx;
  if(s > 1.6 && !propLift(kind)){   // ombre de contact — sauf pour ce qui flotte vraiment
    ctx.fillStyle = 'rgba(0,0,0,0.17)';
    ctx.beginPath();
    ctx.ellipse(x, y, s * 0.95, s * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if(kind === 'pole' || kind === 'snowpole' || kind === 'marker' || kind === 'tower'){
    const h = (kind === 'marker' ? 1.1 : kind === 'snowpole' ? 2.6 : kind === 'tower' ? 22 : 7.5) * s;
    ctx.strokeStyle = kind === 'marker' ? '#d8d4cc' : (sc.propDark || '#2a2f36');
    ctx.lineWidth = Math.max(1, (kind === 'pole' ? 0.2 : 0.13) * s);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
    if((kind === 'pole' || kind === 'tower') && s > 1.5){   // traverse de poteau électrique
      ctx.beginPath(); ctx.moveTo(x - 0.9 * s, y - h * 0.88); ctx.lineTo(x + 0.9 * s, y - h * 0.88); ctx.stroke();
    }
    if(kind !== 'pole' && s > 1){     // bande réfléchissante
      ctx.fillStyle = '#e0483a';
      ctx.fillRect(x - 0.16 * s, y - h, 0.32 * s, 0.35 * s);
    }
    return;
  }
  if(kind === 'pine' || kind === 'snowfir'){
    // Trois étages de branches emboîtés au lieu d'un seul triangle : c'est la découpe
    // horizontale qui fait lire « conifère » plutôt que « cône vert », et elle donne aussi
    // la prise de lumière étage par étage.
    const h = (5 + seed * 3) * s, w = h * 0.30;
    ctx.fillStyle = sc.trunk || '#3a2a1c';
    ctx.fillRect(x - Math.max(0.5, h * 0.035), y - h * 0.24, Math.max(1, h * 0.07), h * 0.24);
    const tiers = s > 1.2 ? [[1.00, 0.52, 0.46], [0.72, 0.34, 0.74], [0.46, 0.20, 1.00]]
                          : [[1.00, 0.20, 1.00]];
    const litSide = shade(c, 0.13), dimSide = shade(c, -0.24);
    tiers.forEach(([top, base, wf]) => {
      ctx.fillStyle = litSide;
      ctx.beginPath();
      ctx.moveTo(x, y - h * top);
      ctx.lineTo(x + w * wf, y - h * base);
      ctx.lineTo(x - w * wf, y - h * base);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = dimSide;       // moitié droite à l'ombre
      ctx.beginPath();
      ctx.moveTo(x, y - h * top);
      ctx.lineTo(x + w * wf, y - h * base);
      ctx.lineTo(x, y - h * base);
      ctx.closePath(); ctx.fill();
    });
    if(kind === 'snowfir'){           // la neige tient sur le haut de chaque étage
      ctx.fillStyle = 'rgba(240,247,252,0.88)';
      tiers.forEach(([top, base, wf]) => {
        ctx.beginPath();
        ctx.moveTo(x, y - h * top);
        ctx.lineTo(x + w * wf * 0.42, y - h * (top - (top - base) * 0.42));
        ctx.lineTo(x - w * wf * 0.42, y - h * (top - (top - base) * 0.42));
        ctx.closePath(); ctx.fill();
      });
    }
    return;
  }
  if(kind === 'tree'){
    // tronc franc jusqu'à mi-hauteur, houppier posé au-dessus : sans quoi le feuillage
    // recouvre le tronc et l'arbre n'a plus l'air que d'une boule posée au sol
    const h = (4.5 + seed * 2.5) * s;
    ctx.fillStyle = sc.trunk || '#3a2a1c';
    ctx.fillRect(x - Math.max(0.6, h * 0.045), y - h * 0.56, Math.max(1, h * 0.09), h * 0.56);
    // Houppier en lobes : une ellipse unique donne une boule verte posée sur un bâton. Trois
    // masses qui se chevauchent, la plus haute et la plus à gauche éclairées, suffisent à
    // faire un volume — et l'irrégularité du contour fait le reste.
    const cy = y - h * 0.74, cr = h * 0.32;
    const lobes = s > 1.2 ? [[-0.52, 0.16, 0.66], [0.54, 0.20, 0.62], [0.00, -0.24, 0.82], [0.14, 0.30, 0.58]]
                          : [[0, 0, 1]];
    ctx.fillStyle = shade(c, -0.18);
    lobes.forEach(([lx, ly, r]) => {
      ctx.beginPath();
      ctx.ellipse(x + lx * cr, cy + ly * cr, cr * r, cr * r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    if(s > 1.2){
      ctx.fillStyle = shade(c, 0.15);
      lobes.slice(0, 3).forEach(([lx, ly, r]) => {
        ctx.beginPath();
        ctx.ellipse(x + lx * cr - cr * 0.16, cy + ly * cr - cr * 0.22, cr * r * 0.74, cr * r * 0.66, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    return;
  }
  if(kind === 'cypress'){
    const h = (5 + seed * 2.5) * s;
    ctx.fillStyle = sc.trunk || '#2b2018';
    ctx.fillRect(x - Math.max(0.5, h * 0.03), y - h * 0.26, Math.max(1, h * 0.06), h * 0.26);
    ctx.fillStyle = shade(c, -0.16);
    ctx.beginPath();
    ctx.ellipse(x, y - h * 0.64, h * 0.11, h * 0.40, 0, 0, Math.PI * 2);
    ctx.fill();
    if(s > 1.2){   // arête éclairée sur le flanc gauche : la colonne cesse d'être un aplat
      ctx.fillStyle = shade(c, 0.14);
      ctx.beginPath();
      ctx.ellipse(x - h * 0.035, y - h * 0.66, h * 0.055, h * 0.33, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if(kind === 'cactus'){
    // Un cactus fait de rectangles à angles vifs et d'une seule couleur ne ressemble à rien.
    // Chaque segment devient une capsule (sommet arrondi), avec un flanc éclairé à gauche,
    // un flanc à l'ombre à droite, et des côtes verticales sur les sujets assez gros — ce
    // sont ces cannelures qui font reconnaître un saguaro.
    const h = (2.6 + seed * 2.4) * s, w = Math.max(1, 0.42 * s);
    const lit = shade(c, 0.18), dim = shade(c, -0.30);
    const seg = (sx, sy, sw, sh) => {
      ctx.fillStyle = c;
      boxPath(ctx, sx, sy, sw, sh, Math.min(sw, sh) / 2); ctx.fill();
      if(s > 1.2){
        ctx.fillStyle = lit;
        boxPath(ctx, sx, sy, sw * 0.34, sh, Math.min(sw * 0.34, sh) / 2); ctx.fill();
        ctx.fillStyle = dim;
        boxPath(ctx, sx + sw * 0.72, sy, sw * 0.28, sh, Math.min(sw * 0.28, sh) / 2); ctx.fill();
      }
    };
    const armY = y - h * 0.62, armLen = h * 0.28;
    // bras gauche : la partie horizontale puis la montante, dans cet ordre
    seg(x - w / 2 - armLen, armY, armLen + w * 0.6, w * 0.8);
    seg(x - w / 2 - armLen, armY - armLen * 0.8, w * 0.8, armLen * 1.1);
    if(seed > 0.45){
      seg(x + w / 2 - w * 0.6, armY + h * 0.15, armLen + w * 0.6, w * 0.8);
      seg(x + w / 2 + armLen - w * 0.8, armY + h * 0.15 - armLen, w * 0.8, armLen * 1.2);
    }
    seg(x - w / 2, y - h, w, h);      // tronc principal, dessiné par-dessus les bras
    if(s > 2.4){                      // côtes verticales
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = Math.max(0.6, w * 0.05);
      [-0.18, 0.06, 0.28].forEach(f => {
        ctx.beginPath();
        ctx.moveTo(x + f * w, y - h * 0.94);
        ctx.lineTo(x + f * w, y - h * 0.04);
        ctx.stroke();
      });
    }
    return;
  }
  if(kind === 'building'){
    // immeuble : masse sombre, une face plus claire pour le relief, et des fenêtres allumées
    const h = (11 + seed * 22) * s, w = (7 + seed * 8) * s;
    ctx.fillStyle = sc.propStone || '#161a22';
    ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';   // face éclairée, à peu de frais
    ctx.fillRect(x - w / 2, y - h, w * 0.28, h);
    if(s > 1.9){
      const cols = Math.min(6, Math.max(2, Math.round(w / (1.9 * s))));
      const rows = Math.min(11, Math.max(3, Math.round(h / (3.2 * s))));
      const cw = w / cols, ch = h / rows;
      for(let r = 0; r < rows; r++){
        for(let cI = 0; cI < cols; cI++){
          const lit = ((r * 7 + cI * 13 + Math.floor(seed * 100)) % 5) < 2;
          if(!lit) continue;
          ctx.fillStyle = ((r + cI) % 3) ? 'rgba(255,214,140,0.85)' : 'rgba(190,220,255,0.75)';
          ctx.fillRect(x - w / 2 + cI * cw + cw * 0.25, y - h + r * ch + ch * 0.22,
                       Math.max(1, cw * 0.5), Math.max(1, ch * 0.45));
        }
      }
    }
    return;
  }
  if(kind === 'streetlight'){
    // lampadaire : mât, crosse et halo — c'est le halo qui fait la nuit urbaine
    const h = 8 * s, arm = 1.8 * s;
    const lean = seed < 0.5 ? -1 : 1;
    ctx.strokeStyle = sc.propDark || '#3a4048';
    ctx.lineWidth = Math.max(1, 0.16 * s);
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x, y - h);
    ctx.lineTo(x + lean * arm, y - h * 0.97);
    ctx.stroke();
    const lx = x + lean * arm, ly = y - h * 0.95;
    if(s > 0.9) drawGlow(GLOW_WARM, lx, ly, arm * 2.6, 0.6);
    ctx.fillStyle = '#ffe0a8';
    ctx.fillRect(lx - 0.22 * s, ly - 0.1 * s, 0.44 * s, 0.2 * s);
    return;
  }
  if(kind === 'planet' || kind === 'moon'){
    // planète croisée : un disque, son terminateur, et parfois un anneau
    const r = (kind === 'moon' ? 5 : 9 + seed * 12) * s;
    const hue = ['#c96a4a', '#4a7fc9', '#c9a84a', '#7a5ac9', '#4ac9a8'][Math.floor(seed * 5) % 5];
    ctx.fillStyle = kind === 'moon' ? '#c8ccd4' : hue;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    // terminateur : découpé sur le disque, sinon l'ombre déborde et fait une seconde planète
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath(); ctx.arc(x + r * 0.5, y + r * 0.16, r * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if(kind === 'planet' && seed > 0.55){
      ctx.strokeStyle = 'rgba(220,225,240,0.5)';
      ctx.lineWidth = Math.max(1, r * 0.09);
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.65, r * 0.34, -0.32, 0, Math.PI * 2); ctx.stroke();
    }
    return;
  }
  if(kind === 'lightpost'){
    // balise de piste : mât fin et sombre, feu bleu au sommet — c'est le feu qu'on doit voir,
    // pas le mât
    const h = 1.3 * s;
    ctx.fillStyle = '#2a3442';
    ctx.fillRect(x - 0.05 * s, y - h, 0.10 * s, h);
    ctx.fillStyle = '#3a4656';
    ctx.fillRect(x - 0.05 * s, y - h, 0.03 * s, h);
    ctx.fillStyle = 'rgba(160,236,255,0.95)';
    ctx.fillRect(x - 0.09 * s, y - h - 0.12 * s, 0.18 * s, 0.14 * s);
    if(s > 1) drawGlow(GLOW_CYAN, x, y - h - 0.05 * s, 0.9 * s, 0.6);
    return;
  }
  if(kind === 'pylon'){
    // portique lumineux : deux mâts et une arche, la structure qui borde la piste spatiale
    const h = 6 * s, w = 2.6 * s;
    ctx.strokeStyle = 'rgba(63,208,255,0.55)';
    ctx.lineWidth = Math.max(1, 0.13 * s);
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 2, y - h);
    ctx.lineTo(x + w / 2, y - h); ctx.lineTo(x + w / 2, y);
    ctx.stroke();
    return;
  }
  if(kind === 'barrier'){
    // rail de sécurité : des segments courts et serrés, dont le défilement stroboscopique
    // est le repère de vitesse le plus fort d'un bord de piste
    const h = 1.0 * s, w = 1.5 * s;
    ctx.fillStyle = '#eef1f4';
    ctx.fillRect(x - w / 2, y - h, w, h * 0.62);
    ctx.fillStyle = seed < 0.34 ? '#d33a3a' : (seed < 0.67 ? '#2f6fd0' : '#eef1f4');
    ctx.fillRect(x - w / 2, y - h * 0.38, w, h * 0.2);
    ctx.fillStyle = sc.propDark || '#9aa3ad';
    ctx.fillRect(x - w * 0.08, y - h * 0.2, w * 0.16, h * 0.2);
    return;
  }
  if(kind === 'panel'){
    const h = 1.6 * s, w = 3.4 * s;
    ctx.fillStyle = ['#d8342f', '#1f6fc4', '#f0c020', '#1d9e5a'][Math.floor(seed * 4) % 4];
    ctx.fillRect(x - w / 2, y - h, w, h * 0.72);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(x - w * 0.4, y - h * 0.78, w * 0.8, h * 0.16);
    ctx.fillStyle = sc.propDark || '#9aa3ad';
    ctx.fillRect(x - w * 0.03, y - h * 0.28, w * 0.06, h * 0.28);
    return;
  }
  if(kind === 'tyres'){
    const r = 0.42 * s;
    ctx.fillStyle = '#1a1c1f';
    for(let i = 0; i < 3; i++){
      ctx.beginPath();
      ctx.ellipse(x, y - r * (0.7 + i * 1.25), r * 1.15, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = seed < 0.5 ? '#e8e2d2' : '#d8342f';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 3.2, r * 1.15, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if(kind === 'fence'){
    // grillage de retenue : mât et maille suggérée, très haut, il raye le ciel au passage
    const h = 5.5 * s;
    ctx.strokeStyle = sc.propDark || '#9aa3ad';
    ctx.lineWidth = Math.max(1, 0.14 * s);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
    if(s > 2){
      ctx.strokeStyle = 'rgba(200,210,220,0.30)';
      ctx.lineWidth = Math.max(1, 0.05 * s);
      for(let i = 1; i <= 3; i++){
        const yy = y - h * (i / 3.4);
        ctx.beginPath(); ctx.moveTo(x - 1.6 * s, yy); ctx.lineTo(x + 1.6 * s, yy); ctx.stroke();
      }
    }
    return;
  }
  if(kind === 'rock'){
    const h = (0.45 + seed * 1.0) * s, w = h * (1.1 + seed * 0.7);
    ctx.fillStyle = sc.propStone || '#4a4f57';
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.lineTo(x - w * 0.6, y - h * 0.75);
    ctx.lineTo(x + w * 0.1, y - h);
    ctx.lineTo(x + w * 0.75, y - h * 0.55);
    ctx.lineTo(x + w, y);
    ctx.closePath(); ctx.fill();
    if(s > 1.4){   // pan d'ombre, pour que le rocher ait une face et pas seulement un contour
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.1, y - h);
      ctx.lineTo(x + w * 0.75, y - h * 0.55);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w * 0.1, y);
      ctx.closePath(); ctx.fill();
    }
    return;
  }
  // --- monde en blocs -------------------------------------------------------------------
  // Tout y est bâti à partir d'un seul cube, dessiné avec sa face droite à l'ombre et son
  // arête supérieure éclairée : c'est ce contraste, et rien d'autre, qui donne le volume
  // d'un décor cubique. Les tailles sont des multiples entiers du cube.
  if(kind === 'blocktree' || kind === 'blockcactus' || kind === 'torch' || kind === 'woodfence'
     || kind === 'cobble' || kind === 'blockhill'
     || kind === 'cow' || kind === 'pig' || kind === 'villager'){
    const u = s * 0.85;                       // côté du cube, en pixels
    const cube = (bx, by, bw, bh, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';                       // face de droite
      ctx.fillRect(bx + bw * 0.76, by, bw * 0.24, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';                 // arête du dessus
      ctx.fillRect(bx, by, bw, Math.max(0.8, bh * 0.15));
    };
    if(kind === 'blocktree'){
      const trunk = sc.trunk || '#6b4a28';
      const leafA = leaf[0], leafB = leaf[1];
      // fût d'abord, houppier ensuite : le feuillage doit recouvrir le haut du tronc
      for(let i = 0; i < 4; i++) cube(x - u / 2, y - u * (i + 1), u, u, trunk);
      // silhouette classique : deux rangs larges, un rang étroit au sommet
      const rows = [[5, -4], [5, -5], [3, -6]];
      rows.forEach(([wBlocks, level], ri) => {
        for(let i = 0; i < wBlocks; i++){
          const bx = x + (i - (wBlocks - 1) / 2) * u - u / 2;
          cube(bx, y + level * u, u, u, ((i + ri) % 2) ? leafA : leafB);
        }
      });
      return;
    }
    // Vache, cochon, personnage : vus de profil, tournés d'un côté ou de l'autre selon la
    // graine. Les cotes sont données en mètres (une vache fait 1,45 m au garrot, un
    // personnage 1,85 m), et `part` les convertit en cubes — c'est ce qui les met d'emblée à
    // la bonne taille par rapport aux arbres et aux barrières.
    if(kind === 'cow' || kind === 'pig' || kind === 'villager'){
      const dir = seed < 0.5 ? 1 : -1;
      const part = (x0, x1, hTop, hBot, col) => {
        const a = x + dir * x0 * s, b = x + dir * x1 * s;
        cube(Math.min(a, b), y - hTop * s, Math.abs(b - a), (hTop - hBot) * s, col);
      };
      if(kind === 'cow'){
        const hide = '#e6e6e0', spot = '#33302c';
        part(-0.86, -0.56, 0.48, 0, spot);          // pattes
        part(0.30, 0.60, 0.48, 0, spot);
        part(-0.95, 0.72, 1.24, 0.48, hide);        // corps
        part(-0.72, -0.34, 1.16, 0.74, spot);       // taches
        part(0.06, 0.46, 1.06, 0.60, spot);
        part(0.68, 1.14, 1.42, 0.82, spot);         // tête
        part(1.06, 1.24, 1.18, 0.94, '#d9a3a3');    // museau
        part(0.90, 1.00, 1.52, 1.42, '#e8e0c6');    // cornes
        part(1.12, 1.22, 1.52, 1.42, '#e8e0c6');
        return;
      }
      if(kind === 'pig'){
        const skin = '#efa2ac', dark = '#d47f8d';
        part(-0.52, -0.30, 0.32, 0, dark);          // pattes
        part(0.18, 0.40, 0.32, 0, dark);
        part(-0.60, 0.48, 0.86, 0.32, skin);        // corps
        part(0.44, 0.84, 0.94, 0.44, skin);         // tête
        part(0.80, 0.94, 0.80, 0.56, dark);         // groin
        part(0.50, 0.62, 1.02, 0.94, dark);         // oreille
        return;
      }
      // personnage : jambes, torse, bras, tête — les proportions d'un bonhomme en cubes
      const shirts = ['#b8443c', '#3f7d46', '#3c5f9e', '#9a6a2e', '#6e4a8e'];
      const shirt = shirts[Math.floor(seed * shirts.length) % shirts.length];
      const skin = seed < 0.5 ? '#c99b74' : '#8a6242';
      const hair = seed < 0.33 ? '#2a2018' : (seed < 0.66 ? '#4a3524' : '#7a5c30');
      part(-0.17, -0.02, 0.86, 0, '#39445c');       // jambes
      part(0.02, 0.17, 0.86, 0, '#39445c');
      part(-0.21, 0.21, 1.46, 0.86, shirt);         // torse
      // manches un ton plus sombre : à la même couleur que le torse, les bras disparaissaient
      // dedans et le personnage n'était plus qu'un buste large
      const sleeve = shade(shirt, -0.20);
      part(-0.32, -0.21, 1.44, 0.78, sleeve);       // bras
      part(0.21, 0.32, 1.44, 0.78, sleeve);
      part(-0.19, 0.19, 1.84, 1.46, skin);          // tête
      part(-0.19, 0.19, 1.84, 1.70, hair);          // cheveux
      if(s > 9){                                     // yeux, seulement de près
        part(0.02, 0.09, 1.66, 1.60, '#241c16');
        part(0.13, 0.19, 1.66, 1.60, '#241c16');
      }
      return;
    }
    if(kind === 'blockcactus'){
      const h = 3 + Math.round(seed * 2);
      for(let i = 0; i < h; i++) cube(x - u / 2, y - u * (i + 1), u, u, leaf[0]);
      cube(x + u / 2, y - u * (h - 1), u, u, leaf[1]);          // bras
      return;
    }
    if(kind === 'torch'){
      for(let i = 0; i < 3; i++) cube(x - u * 0.18, y - u * (i + 1), u * 0.36, u, '#6b4a28');
      cube(x - u * 0.3, y - u * 3.7, u * 0.6, u * 0.6, '#ffcf4a');   // flamme
      if(s > 0.9) drawGlow(GLOW_WARM, x, y - u * 3.4, u * 3.2, 0.5);
      return;
    }
    if(kind === 'woodfence'){
      const wood = '#8a6034';
      cube(x - u * 1.6, y - u * 1.6, u * 0.4, u * 1.6, wood);        // poteaux
      cube(x + u * 1.2, y - u * 1.6, u * 0.4, u * 1.6, wood);
      cube(x - u * 1.6, y - u * 1.5, u * 3.2, u * 0.28, wood);       // lisses
      cube(x - u * 1.6, y - u * 0.9, u * 3.2, u * 0.28, wood);
      return;
    }
    if(kind === 'cobble'){
      const stone = sc.propStone || '#8f8f8f';
      cube(x - u, y - u, u, u, stone);
      cube(x, y - u, u, u, stone);
      cube(x - u * 0.5, y - u * 2, u, u, stone);
      return;
    }
    // blockhill : butte en marches, pour le décor lointain
    const steps = 3 + Math.round(seed * 2);
    for(let i = 0; i < steps; i++){
      const wBlocks = (steps - i) * 2;
      for(let j = 0; j < wBlocks; j++){
        const bx = x + (j - (wBlocks - 1) / 2) * u - u / 2;
        cube(bx, y - u * (i + 1), u, u, (i + j) % 2 ? leaf[0] : leaf[1]);
      }
    }
    return;
  }

  // Buisson : une seule ellipse donnait une tache sombre parfaitement lisse, très visible
  // quand elle passe près de la caméra. Quatre lobes qui se chevauchent cassent le contour,
  // et la couronne éclairée en haut à gauche lui donne enfin un dessus et un dessous.
  const h = (0.6 + seed * 1.1) * s;
  const by = y - h * 0.42;
  const lobes = s > 1.2 ? [[-0.52, 0.10, 0.56], [0.50, 0.14, 0.52], [-0.06, -0.16, 0.68], [0.24, 0.24, 0.44]]
                        : [[0, 0, 0.95]];
  ctx.fillStyle = shade(c, -0.20);
  lobes.forEach(([lx, ly, r]) => {
    ctx.beginPath();
    ctx.ellipse(x + lx * h, by + ly * h, h * r, h * r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  if(s > 1.2){
    ctx.fillStyle = shade(c, 0.16);
    lobes.slice(0, 3).forEach(([lx, ly, r]) => {
      ctx.beginPath();
      ctx.ellipse(x + lx * h - h * 0.10, by + ly * h - h * 0.16, h * r * 0.66, h * r * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}
