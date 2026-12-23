// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { GLOW_CYAN, GLOW_RED, GLOW_WARM, drawGlow } from './sprites';
import { boxPath, shade } from './paint';

// Monoplace vue de l'arrière, aux cotes d'une F1 moderne (2 m de large, roues arrière de
// 72 cm, aileron à 95 cm). Tout est placé en mètres puis converti : c'est ce qui la garde
// juste à toutes les distances. Ce qui la fait reconnaître : les deux énormes gommes, les
// bras de suspension en diagonale, le diffuseur et ses dérives, le capot moteur en aileron
// de requin, et l'aileron étroit sur ses deux plaques — bien moins large que la voiture.
function drawRacer(ctx, v, cx, gy, w, dark, lamp){
  const k = w / v.width;
  const X = x => cx + x * k, Y = y => gy - y * k;
  const live = shade(v.color, dark), liveLit = shade(v.color, dark + 0.22), liveDim = shade(v.color, dark - 0.30);
  const acc = shade(v.accent || '#f0f0f0', dark), carbon = shade('#1c1d21', dark * 0.5);
  const rect = (x0, y0, x1, y1, col, r) => {
    ctx.fillStyle = col;
    boxPath(ctx, X(Math.min(x0, x1)), Y(Math.max(y0, y1)), Math.abs(x1 - x0) * k, Math.abs(y1 - y0) * k, (r || 0) * k);
    ctx.fill();
  };
  const poly = (pts, col) => {
    ctx.fillStyle = col; ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])));
    ctx.closePath(); ctx.fill();
  };
  const detail = w > 18;

  // pontons, en retrait derrière les roues : leur dessus descend vers l'extérieur
  [-1, 1].forEach(s => poly([[s * 0.20, 0.20], [s * 0.66, 0.20], [s * 0.66, 0.42], [s * 0.20, 0.60]], s < 0 ? live : liveDim));
  // capot moteur : large à la base, pincé en haut, prolongé par la dérive
  poly([[-0.30, 0.24], [0.30, 0.24], [0.16, 0.70], [0.06, 0.93], [-0.06, 0.93], [-0.16, 0.70]], live);
  poly([[-0.30, 0.24], [-0.08, 0.24], [-0.03, 0.93], [-0.06, 0.93], [-0.16, 0.70]], liveLit);   // flanc éclairé
  if(detail) poly([[0.06, 0.93], [-0.06, 0.93], [-0.02, 0.98], [0.02, 0.98]], liveDim);

  // bras de suspension : du carter de boîte vers chaque moyeu
  ctx.strokeStyle = carbon; ctx.lineWidth = Math.max(0.8, 0.035 * k); ctx.lineCap = 'round';
  ctx.beginPath();
  [-1, 1].forEach(s => {
    ctx.moveTo(X(s * 0.10), Y(0.44)); ctx.lineTo(X(s * 0.62), Y(0.40));
    ctx.moveTo(X(s * 0.10), Y(0.26)); ctx.lineTo(X(s * 0.62), Y(0.30));
    if(detail){ ctx.moveTo(X(s * 0.12), Y(0.30)); ctx.lineTo(X(s * 0.62), Y(0.46)); }   // biellette
  });
  ctx.stroke();

  // diffuseur : le creux sombre entre les roues, ses dérives verticales, sa lèvre relevée
  poly([[-0.60, 0.02], [0.60, 0.02], [0.60, 0.16], [0.22, 0.27], [-0.22, 0.27], [-0.60, 0.16]], '#0d0e10');
  if(detail){
    ctx.strokeStyle = 'rgba(120,124,132,0.45)'; ctx.lineWidth = Math.max(0.6, 0.015 * k);
    ctx.beginPath();
    [-0.42, -0.24, 0.24, 0.42].forEach(x => { ctx.moveTo(X(x), Y(0.03)); ctx.lineTo(X(x), Y(0.18 + (0.6 - Math.abs(x)) * 0.2)); });
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.moveTo(X(-0.60), Y(0.16)); ctx.lineTo(X(-0.22), Y(0.27)); ctx.lineTo(X(0.22), Y(0.27)); ctx.lineTo(X(0.60), Y(0.16)); ctx.stroke();
  }
  // structure anti-choc et feu de pluie
  rect(-0.10, 0.24, 0.10, 0.44, carbon, 0.02);
  const rl = 0.6 + 0.4 * lamp;
  rect(-0.065, 0.31, 0.065, 0.37, `rgba(255,40,30,${rl})`, 0.01);
  if(lamp > 0.3 && w > 6) drawGlow(GLOW_RED, X(0), Y(0.34), w * 0.45, 0.35 * lamp);
  // aileron de poutre, bas
  rect(-0.46, 0.44, 0.46, 0.49, carbon, 0.015);

  // roues arrière : gomme lisse, arrondie, un reflet sur le haut de la bande de roulement
  [-1, 1].forEach(s => {
    const x0 = s * 0.60, x1 = s * 1.00;
    rect(x0, 0.0, x1, 0.72, '#0c0c0e', 0.11);
    if(detail){
      const g = ctx.createLinearGradient(0, Y(0.72), 0, Y(0.36));
      g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      boxPath(ctx, X(Math.min(x0, x1)) + 0.06 * k, Y(0.72), 0.28 * k, 0.36 * k, 0.1 * k); ctx.fill();
      // marquage du mélange sur le flanc intérieur, vu de biais
      rect(s * 0.60, 0.30, s * 0.625, 0.42, v.compound || '#f2c230');
    }
  });

  // aileron arrière : deux plaques de bout aux couleurs de l'équipe, plan principal et volet
  [-1, 1].forEach(s => rect(s * 0.47, 0.52, s * 0.52, 0.99, acc, 0.01));
  rect(-0.47, 0.80, 0.47, 0.87, carbon, 0.02);
  rect(-0.47, 0.89, 0.47, 0.96, live, 0.02);
  if(detail){
    rect(-0.47, 0.955, 0.47, 0.965, 'rgba(255,255,255,0.35)');
    rect(-0.47, 0.83, 0.47, 0.845, acc);                           // liseré de livrée
    rect(-0.03, 0.66, 0.03, 0.80, carbon);                         // mât central
  }
}

// Vaisseau vu de l'arrière, en vol stationnaire à un mètre de la piste. Trois silhouettes :
// 0 chasseur à ailes en flèche et deux dérives, 1 navette trapue à quatre tuyères,
// 2 intercepteur effilé à ailes en anneau. Les tuyères sont la seule vraie source de
// lumière : leur halo se pose sur la piste sous le vaisseau, et c'est elles qu'on suit de loin.
function drawShip(ctx, v, cx, gy, w, lamp){
  const k = w / v.width, t = performance.now() / 1000;
  const hover = 0.85 + Math.sin(t * 1.7 + v.phase) * 0.12;           // léger tangage vertical
  const roll = Math.sin(t * 0.9 + v.phase) * 0.04;
  const X = x => cx + x * k, Y = y => gy - (y + hover) * k;
  const hull = v.color, hullLit = shade(v.color, 0.25), hullDim = shade(v.color, -0.38), acc = v.accent;
  const flameRGB = v.flame === 'warm' ? '255,190,110' : '140,225,255';
  const flick = 0.85 + 0.15 * Math.sin(t * 37 + v.phase * 5);
  const poly = (pts, col) => {
    ctx.fillStyle = col; ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])));
    ctx.closePath(); ctx.fill();
  };
  // reflet des tuyères sur la piste, sous le vaisseau, et ombre douce
  ctx.globalAlpha *= 1;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, gy, w * 0.42, Math.max(0.6, w * 0.035), 0, 0, Math.PI * 2); ctx.fill();
  drawGlow(v.flame === 'warm' ? GLOW_WARM : GLOW_CYAN, cx, gy, w * 0.55, 0.35 * flick);

  ctx.save();
  ctx.translate(cx, Y(0.6)); ctx.rotate(roll); ctx.translate(-cx, -Y(0.6));
  const detail = w > 20;
  let nozzles;
  if(v.model === 1){
    // navette : corps large et haut, ailerons courts, quatre tuyères
    poly([[-1.15, 0.05], [1.15, 0.05], [1.0, 1.15], [0.55, 1.45], [-0.55, 1.45], [-1.0, 1.15]], hull);
    poly([[-1.15, 0.05], [-0.2, 0.05], [-0.15, 1.45], [-0.55, 1.45], [-1.0, 1.15]], hullLit);
    poly([[-1.15, 0.30], [-1.70, 0.12], [-1.70, 0.30], [-1.15, 0.55]], hullDim);
    poly([[1.15, 0.30], [1.70, 0.12], [1.70, 0.30], [1.15, 0.55]], hullDim);
    poly([[-0.9, 1.22], [0.9, 1.22], [0.9, 1.30], [-0.9, 1.30]], acc);
    nozzles = [[-0.55, 0.42, 0.22], [0.55, 0.42, 0.22], [-0.55, 0.88, 0.19], [0.55, 0.88, 0.19]];
  } else if(v.model === 2){
    // intercepteur : fuselage effilé, aile en anneau qui l'entoure
    poly([[-0.42, 0.2], [0.42, 0.2], [0.28, 1.05], [-0.28, 1.05]], hull);
    poly([[-0.42, 0.2], [-0.05, 0.2], [-0.05, 1.05], [-0.28, 1.05]], hullLit);
    ctx.strokeStyle = hullDim; ctx.lineWidth = Math.max(1, 0.16 * k);
    ctx.beginPath(); ctx.ellipse(X(0), Y(0.62), 1.55 * k, 0.62 * k, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = acc; ctx.lineWidth = Math.max(0.8, 0.05 * k);
    ctx.beginPath(); ctx.ellipse(X(0), Y(0.62), 1.55 * k, 0.62 * k, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    poly([[-0.42, 0.6], [-1.5, 0.62], [-0.42, 0.68]], hullDim);
    poly([[0.42, 0.6], [1.5, 0.62], [0.42, 0.68]], hullDim);
    nozzles = [[0, 0.55, 0.26]];
  } else {
    // chasseur : ailes en flèche, deux dérives inclinées
    poly([[-1.65, 0.45], [-0.45, 0.62], [-0.45, 0.78], [-1.65, 0.55]], hullDim);
    poly([[1.65, 0.45], [0.45, 0.62], [0.45, 0.78], [1.65, 0.55]], hullDim);
    poly([[-1.65, 0.45], [-1.2, 0.51], [-1.2, 0.56], [-1.65, 0.55]], acc);
    poly([[1.65, 0.45], [1.2, 0.51], [1.2, 0.56], [1.65, 0.55]], acc);
    poly([[-0.70, 0.25], [0.70, 0.25], [0.55, 1.05], [-0.55, 1.05]], hull);
    poly([[-0.70, 0.25], [-0.1, 0.25], [-0.1, 1.05], [-0.55, 1.05]], hullLit);
    poly([[-0.42, 1.0], [-0.55, 1.62], [-0.46, 1.64], [-0.28, 1.0]], hullDim);
    poly([[0.42, 1.0], [0.55, 1.62], [0.46, 1.64], [0.28, 1.0]], hullDim);
    poly([[-0.30, 1.04], [0.30, 1.04], [0.18, 1.18], [-0.18, 1.18]], 'rgba(40,70,110,0.9)');   // verrière
    nozzles = [[-0.33, 0.58, 0.24], [0.33, 0.58, 0.24]];
  }
  if(detail){
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(-0.3), Y(0.3)); ctx.lineTo(X(-0.3), Y(0.95)); ctx.moveTo(X(0.3), Y(0.3)); ctx.lineTo(X(0.3), Y(0.95)); ctx.stroke();
  }
  // tuyères : bague sombre, cœur incandescent, halo
  nozzles.forEach(([nx, ny, nr]) => {
    ctx.fillStyle = '#1b1e24'; ctx.beginPath(); ctx.arc(X(nx), Y(ny), nr * k, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(${flameRGB},${0.95 * flick})`; ctx.beginPath(); ctx.arc(X(nx), Y(ny), nr * 0.72 * k, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.9 * flick})`; ctx.beginPath(); ctx.arc(X(nx), Y(ny), nr * 0.35 * k, 0, Math.PI * 2); ctx.fill();
    drawGlow(v.flame === 'warm' ? GLOW_WARM : GLOW_CYAN, X(nx), Y(ny), Math.max(3, nr * 3.2 * k), 0.75 * flick);
  });
  // feux de position en bout d'aile : rouge à gauche, vert à droite, clignotants
  const blink = (Math.sin(t * 4 + v.phase) > 0.6) ? 1 : 0.25;
  const tip = v.model === 1 ? 1.70 : v.model === 2 ? 1.55 : 1.65, ty = v.model === 1 ? 0.2 : v.model === 2 ? 0.62 : 0.5;
  [[-tip, '255,60,50'], [tip, '80,255,140']].forEach(([lx, rgb]) => {
    ctx.fillStyle = `rgba(${rgb},${blink})`;
    ctx.fillRect(X(lx) - Math.max(1, 0.05 * k), Y(ty) - Math.max(1, 0.05 * k), Math.max(2, 0.1 * k), Math.max(2, 0.1 * k));
  });
  ctx.restore();
}

// Jeep lunaire vue de l'arrière : roues grillagées, châssis doré, équipage de dos, antenne en ombrelle.
// Le soleil vient de la gauche, sans air pour adoucir l'ombre.
function drawRover(ctx, v, cx, groundY, w){
  const k = w / 2.1, X = m => cx + m * k, Y = m => groundY - m * k, line = m => Math.max(0.7, m * k);
  ctx.fillStyle = 'rgba(0,0,0,0.80)';
  ctx.beginPath(); ctx.ellipse(X(0.35), groundY, 1.25 * k, Math.max(0.6, 0.10 * k), 0, 0, Math.PI * 2); ctx.fill();
  const lit = (x0, x1, a, b) => { const g = ctx.createLinearGradient(X(x0), 0, X(x1), 0); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  // châssis et sacoches sous feuille dorée
  ctx.fillStyle = '#26262a'; ctx.fillRect(X(-0.80), Y(0.52), 1.60 * k, line(0.10));
  ctx.fillStyle = lit(-0.62, 0.62, shade(v.color, 0.18), shade(v.color, -0.62));
  boxPath(ctx, X(-0.62), Y(1.02), 1.24 * k, 0.52 * k, 0.05 * k); ctx.fill();
  if(w > 14){
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = line(0.02);
    [-0.2, 0.2].forEach(m => { ctx.beginPath(); ctx.moveTo(X(m), Y(1.0)); ctx.lineTo(X(m), Y(0.52)); ctx.stroke(); });
    ctx.fillStyle = 'rgba(255,240,200,0.35)'; ctx.fillRect(X(-0.60), Y(1.02), 1.20 * k, line(0.03));
  }
  // équipage : sacs dorsaux blancs et casques
  (v.crew === 2 ? [-0.34, 0.34] : [-0.34]).forEach(m => {
    ctx.fillStyle = lit(m - 0.24, m + 0.24, '#f4f4f2', '#55565c');
    boxPath(ctx, X(m - 0.23), Y(1.56), 0.46 * k, 0.60 * k, 0.07 * k); ctx.fill();
    ctx.fillStyle = lit(m - 0.16, m + 0.16, '#ffffff', '#5c5d64');
    ctx.beginPath(); ctx.arc(X(m), Y(1.68), 0.165 * k, 0, Math.PI * 2); ctx.fill();
  });
  // antenne
  ctx.strokeStyle = '#c4c6cc'; ctx.lineWidth = line(0.03);
  ctx.beginPath(); ctx.moveTo(X(0.72), Y(0.95)); ctx.lineTo(X(0.72), Y(2.05)); ctx.stroke();
  ctx.fillStyle = lit(0.42, 1.02, '#f0f0ee', '#6a6b72');
  ctx.beginPath(); ctx.moveTo(X(0.40), Y(2.22)); ctx.quadraticCurveTo(X(0.72), Y(1.88), X(1.04), Y(2.22)); ctx.closePath(); ctx.fill();
  // roues grillagées et garde-boue
  [-0.86, 0.86].forEach(m => {
    ctx.fillStyle = lit(m - 0.17, m + 0.17, '#9a9ca2', '#2a2b2f');
    boxPath(ctx, X(m - 0.17), Y(0.80), 0.34 * k, 0.80 * k, 0.09 * k); ctx.fill();
    if(w > 14){
      ctx.strokeStyle = 'rgba(20,20,24,0.65)'; ctx.lineWidth = line(0.022);
      for(let y = 0.08; y < 0.78; y += 0.14){ ctx.beginPath(); ctx.moveTo(X(m - 0.16), Y(y + 0.05)); ctx.lineTo(X(m), Y(y)); ctx.lineTo(X(m + 0.16), Y(y + 0.05)); ctx.stroke(); }
    }
    ctx.fillStyle = shade(v.color, -0.15); ctx.fillRect(X(m - 0.20), Y(0.88), 0.40 * k, line(0.07));
  });
  // catadioptres
  ctx.fillStyle = 'rgba(255,70,50,0.9)';
  [-0.56, 0.46].forEach(m => ctx.fillRect(X(m), Y(0.68), line(0.10), line(0.06)));
}

export function drawVehicle(ctx, v, cx, groundY, w, h, fade, lamp){
  const half = w / 2;
  const detail = w > 14;          // en dessous, les petits détails ne font que du bruit
  // de nuit la carrosserie n'est plus qu'une silhouette : seuls les feux restent vifs
  const dark = -0.10 - lamp * 0.42;
  const body = shade(v.color, dark);
  const bodyTop = shade(v.color, dark + 0.20);
  const bodyLow = shade(v.color, dark - 0.28);
  const glass = `rgba(12,16,22,${0.72 + lamp * 0.20})`;
  const rubber = '#0a0b0d';

  ctx.save();
  ctx.globalAlpha = fade;

  if(v.ship){
    drawShip(ctx, v, cx, groundY, w, lamp);
    ctx.restore();
    return;
  }

  if(v.rover){
    drawRover(ctx, v, cx, groundY, w);
    ctx.restore();
    return;
  }

  // ombre : serrée sous la caisse, pas un disque flottant
  ctx.fillStyle = `rgba(0,0,0,${0.34 + lamp * 0.18})`;
  ctx.beginPath();
  ctx.ellipse(cx, groundY, half * 1.05, Math.max(0.6, h * 0.07), 0, 0, Math.PI * 2);
  ctx.fill();

  if(v.racing){
    drawRacer(ctx, v, cx, groundY, w, dark, lamp);
    ctx.restore();
    return;
  }

  if(v.truck){
    // semi-remorque : une caisse haute posée sur des roues, portes à deux battants
    const wheelH = h * 0.14, wheelW = w * 0.22;
    ctx.fillStyle = rubber;
    ctx.fillRect(cx - half + w * 0.05, groundY - wheelH, wheelW, wheelH);
    ctx.fillRect(cx + half - w * 0.05 - wheelW, groundY - wheelH, wheelW, wheelH);
    const boxTop = groundY - h, boxH = h * 0.88;
    const bg = ctx.createLinearGradient(0, boxTop, 0, boxTop + boxH);
    bg.addColorStop(0, bodyTop); bg.addColorStop(0.55, body); bg.addColorStop(1, bodyLow);
    ctx.fillStyle = bg;
    boxPath(ctx, cx - half, boxTop, w, boxH, w * 0.03); ctx.fill();
    if(detail){
      // battants : la fente centrale et les nervures, c'est tout ce qu'on voit d'un fourgon
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = Math.max(1, w * 0.015);
      ctx.beginPath(); ctx.moveTo(cx, boxTop + boxH * 0.05); ctx.lineTo(cx, boxTop + boxH * 0.95); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = Math.max(0.8, w * 0.008);
      [0.28, 0.52, 0.76].forEach(f => {
        ctx.beginPath();
        ctx.moveTo(cx - half + w * 0.06, boxTop + boxH * f);
        ctx.lineTo(cx + half - w * 0.06, boxTop + boxH * f);
        ctx.stroke();
      });
      // feux de gabarit sur le toit : la signature d'un poids lourd de nuit
      ctx.fillStyle = `rgba(255,190,90,${0.35 + 0.55 * lamp})`;
      [-0.3, 0, 0.3].forEach(f => ctx.fillRect(cx + f * w - w * 0.02, boxTop - Math.max(1, h * 0.018), w * 0.04, Math.max(1, h * 0.018)));
    }
    // bandeau réfléchissant et feux bas
    ctx.fillStyle = `rgba(240,225,120,${0.30 + 0.40 * lamp})`;
    ctx.fillRect(cx - half + w * 0.04, groundY - h * 0.20, w * 0.92, Math.max(0.8, h * 0.02));
    const lw = Math.max(1, w * 0.14), lh = Math.max(1, h * 0.07);
    ctx.fillStyle = `rgba(255,50,38,${0.55 + 0.45 * lamp})`;
    ctx.fillRect(cx - half + w * 0.06, groundY - h * 0.17, lw, lh);
    ctx.fillRect(cx + half - w * 0.06 - lw, groundY - h * 0.17, lw, lh);
    if(w > 8 && lamp > 0.35) drawGlow(GLOW_RED, cx, groundY - h * 0.14, w * 1.1, 0.28 * lamp);
    ctx.restore();
    return;
  }

  // --- berline : roues, caisse, habitacle, trois largeurs qui s'emboîtent ---------------
  const wheelH = h * 0.24, wheelW = w * 0.17;
  ctx.fillStyle = rubber;
  ctx.fillRect(cx - half + w * 0.02, groundY - wheelH, wheelW, wheelH);
  ctx.fillRect(cx + half - w * 0.02 - wheelW, groundY - wheelH, wheelW, wheelH);

  const bodyTopY = groundY - h * 0.60, bodyH = h * 0.52;
  const cabW = w * 0.76, cabTopY = groundY - h, cabH = h * 0.42;
  // habitacle : légèrement pincé vers le toit, comme une lunette arrière inclinée
  ctx.fillStyle = shade(v.color, dark - 0.06);
  ctx.beginPath();
  ctx.moveTo(cx - cabW * 0.44, cabTopY);
  ctx.lineTo(cx + cabW * 0.44, cabTopY);
  ctx.lineTo(cx + cabW / 2, cabTopY + cabH);
  ctx.lineTo(cx - cabW / 2, cabTopY + cabH);
  ctx.closePath(); ctx.fill();
  // lunette arrière
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(cx - cabW * 0.36, cabTopY + cabH * 0.16);
  ctx.lineTo(cx + cabW * 0.36, cabTopY + cabH * 0.16);
  ctx.lineTo(cx + cabW * 0.42, cabTopY + cabH * 0.80);
  ctx.lineTo(cx - cabW * 0.42, cabTopY + cabH * 0.80);
  ctx.closePath(); ctx.fill();
  if(detail){
    ctx.fillStyle = 'rgba(255,255,255,0.13)'; // arête de toit
    ctx.fillRect(cx - cabW * 0.44, cabTopY, cabW * 0.88, Math.max(0.8, h * 0.022));
  }

  // caisse
  const bg = ctx.createLinearGradient(0, bodyTopY, 0, bodyTopY + bodyH);
  bg.addColorStop(0, bodyTop); bg.addColorStop(0.45, body); bg.addColorStop(1, bodyLow);
  ctx.fillStyle = bg;
  boxPath(ctx, cx - half, bodyTopY, w, bodyH, w * 0.07); ctx.fill();

  // feux : deux blocs à hauteur d'épaule, largement débordants, c'est eux qu'on lit de loin
  const lw = Math.max(1, w * 0.22), lh = Math.max(1, h * 0.11);
  const lampY = bodyTopY + bodyH * 0.16;
  ctx.fillStyle = `rgba(255,48,36,${0.5 + 0.5 * lamp})`;
  boxPath(ctx, cx - half + w * 0.04, lampY, lw, lh, lh * 0.35); ctx.fill();
  boxPath(ctx, cx + half - w * 0.04 - lw, lampY, lw, lh, lh * 0.35); ctx.fill();

  // pare-chocs et creux d'ombre sous la caisse
  ctx.fillStyle = shade(v.color, dark - 0.42);
  ctx.fillRect(cx - half + w * 0.01, bodyTopY + bodyH * 0.72, w * 0.98, bodyH * 0.28);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(cx - half + w * 0.06, groundY - h * 0.10, w * 0.88, h * 0.10);
  if(detail){
    // plaque : la petite tache claire au centre du pare-chocs
    ctx.fillStyle = 'rgba(226,226,220,0.75)';
    ctx.fillRect(cx - w * 0.11, bodyTopY + bodyH * 0.76, w * 0.22, Math.max(1, bodyH * 0.17));
    // reflet horizontal sur le flanc : sans lui la caisse reste un aplat
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(cx - half + w * 0.03, bodyTopY + bodyH * 0.30, w * 0.94, Math.max(0.8, bodyH * 0.07));
  }
  if(w > 8 && lamp > 0.35) drawGlow(GLOW_RED, cx, lampY + lh / 2, w * 1.25, 0.30 * lamp);
  ctx.restore();
}
