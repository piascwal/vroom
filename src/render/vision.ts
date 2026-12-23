// @ts-nocheck — portage mécanique de moteur-sim.html, à typer module par module.
import { cameraState, headingState, paintState, sceneState } from '../cockpit/state';
import { spawnThunder } from '../audio/fx';
import { CAM_FOV, VISUAL_SPEED, camNear, roadSlope, visctx, visionCanvas, visionParticles } from './camera';
import { RAIN_DROPS, SCENES, STARS } from './scenes';
import { BEAM_SPRITE, GLOW_CYAN, GLOW_MIST, GLOW_RED, GLOW_WARM, decorProfile, drawGlow, getVignette } from './sprites';
import { FAR_SPAN, PROP_SPAN, farProps, propLift, propOffset, propScale, propYaw, roadNoise, roadPatches, roadProps, sceneExtras, travelled } from './scenery';
import { drawMesh, drawProp, meshFor } from './mesh3d';
import { PROP_ART, drawSprite, fogAt, getPanorama, getSprite } from './landscapes';
import { drawAsteroids, meteors, planetCache, spaceBodies, spawnBody, updateSpace } from './space';
import { traffic } from './traffic';
import { easedStops, mix, rgba, verticalStrip } from './paint';
import { drawVehicle } from './vehicles';
import { drawWorld3d, leaveWorld3d } from './vision3d';

// Véhicules devant nous, du plus loin au plus proche. `proj` est la caméra de la route : demi-
// chaussée, axe et ligne d'écran en fonction de tt.
function drawTraffic(sc, proj){
  const ahead = traffic.filter(v => v.dist > 3.2).sort((a, b) => b.dist - a.dist);
  ahead.forEach(v => {
    const tt = camNear / v.dist;
    if(tt < 0.015 || tt > 1.7) return;
    const half = proj.half(tt);
    const pxPerMetre = half / 4;              // demi-route ≈ 4 m
    const carW = v.width * pxPerMetre;
    if(carW < 1.2) return;
    const carH = v.height * pxPerMetre;
    const cx = proj.center(tt) + v.lane * half;
    const groundY = proj.row(tt);
    const fade = sc.inkOutline || sc.airless ? 1 : Math.min(1, 0.25 + tt * 3);   // ni sans air, ni cerné d'un trait, rien ne s'efface au loin
    if(sc.wet){
      // reflets des feux arrière étirés sur le bitume mouillé, sous la voiture
      const lx = v.racing ? [0] : [-0.36, 0.36];
      lx.forEach(f => {
        const rx = cx + f * carW, rw = carW * (v.racing ? 0.12 : 0.16), rh = carH * 1.8;
        const rg = visctx.createLinearGradient(0, groundY, 0, groundY + rh);
        rg.addColorStop(0, `rgba(255,60,40,${0.45 * fade})`); rg.addColorStop(1, 'rgba(255,60,40,0)');
        visctx.fillStyle = rg; visctx.fillRect(rx - rw / 2, groundY, rw, rh);
      });
    }
    drawVehicle(visctx, v, cx, groundY, carW, carH, fade, sc.carLight);
    if(sc.wet && carW > 6){
      // gerbe d'eau soulevée par les roues
      visctx.globalAlpha = 0.45 * fade;
      visctx.drawImage(GLOW_MIST, cx - carW * 0.85, groundY - carH * 0.55, carW * 1.7, carH * 0.75);
      visctx.globalAlpha = 1;
    }
  });
}

// Foudre : tire l'éclair suivant (force, tracé, tonnerre) et fait retomber le flash
function updateLightning(dt, W, vpY, running){
  sceneState.lightningTimer -= dt;
  if(sceneState.lightningTimer <= 0){
    sceneState.lightningFlash = 0.55 + Math.random() * 0.35;
    // tracé : une descente en zigzag jusqu'à l'horizon, et deux ou trois branches
    const bx = W * (0.12 + Math.random() * 0.76), main = [[bx, 0]];
    let px = bx, py = 0;
    while(py < vpY * 0.98){ py += vpY * (0.04 + Math.random() * 0.06); px += (Math.random() - 0.5) * W * 0.05; main.push([px, Math.min(py, vpY)]); }
    const paths = [main];
    for(let k = 0; k < 2 + Math.floor(Math.random() * 2); k++){
      const st = main[1 + Math.floor(Math.random() * (main.length - 3))], br = [st];
      let qx = st[0], qy = st[1], dirx = Math.random() < 0.5 ? -1 : 1;
      for(let j = 0; j < 4 + Math.floor(Math.random() * 4); j++){ qy += vpY * (0.03 + Math.random() * 0.04); qx += dirx * W * (0.01 + Math.random() * 0.03); br.push([qx, qy]); }
      paths.push(br);
    }
    sceneState.lightningBolt = { x: bx, paths, life: 0.28 };
    // le tonnerre suit l'éclair, plus ou moins vite selon la distance de la foudre
    if(running) spawnThunder(0.25 + Math.random() * 2.2, sceneState.lightningFlash);
    sceneState.lightningTimer = 4 + Math.random() * 9;
  }
  sceneState.lightningFlash = Math.max(0, sceneState.lightningFlash - dt * 4.5);
}

// Ramène le canevas à une grille de gros pixels aux couleurs franches (monde en blocs)
// Trait de dessin animé autour de ce que porte le canevas (les véhicules) : sa silhouette noire,
// décalée tout autour, passe derrière lui.
function inkOutline(px, W, H){
  if(!traffic.length) return;
  if(!paintState.inkBuf) paintState.inkBuf = document.createElement('canvas');
  const buf = paintState.inkBuf, w = visionCanvas.width, h = visionCanvas.height;
  if(buf.width !== w || buf.height !== h){ buf.width = w; buf.height = h; }
  const ink = buf.getContext('2d');
  ink.globalCompositeOperation = 'copy';
  ink.drawImage(visionCanvas, 0, 0);
  ink.globalCompositeOperation = 'source-in';
  ink.fillStyle = '#1b1830'; ink.fillRect(0, 0, w, h);
  visctx.globalCompositeOperation = 'destination-over';
  for(let i = 0; i < 8; i++) visctx.drawImage(buf, Math.cos(i * Math.PI / 4) * px, Math.sin(i * Math.PI / 4) * px, W, H);
  visctx.globalCompositeOperation = 'source-over';
}

function pixelateCanvas(sc, W, H){
  // le canevas est dimensionné en pixels CSS (resizeVisionCanvas), pas en pixels physiques :
  // multiplier par la densité d'écran doublait la taille des blocs sur un téléphone
  // Grille strictement régulière : on arrondit au bloc supérieur et on agrandit d'un facteur
  // entier, quitte à déborder du cadre d'un bloc. Avec un arrondi au plus proche, un écran de
  // 1366 px de large mêlait des blocs de 4, 5 et 6 pixels : la grille tremblait.
  const f = sc.pixelate;
  const pw = Math.max(1, Math.ceil(W / f)), ph = Math.max(1, Math.ceil(H / f));
  if(!paintState.pixelBuf) paintState.pixelBuf = document.createElement('canvas');
  if(paintState.pixelBuf.width !== pw || paintState.pixelBuf.height !== ph){ paintState.pixelBuf.width = pw; paintState.pixelBuf.height = ph; }
  const pctx = paintState.pixelBuf.getContext('2d', { willReadFrequently: true });
  pctx.imageSmoothingEnabled = false;        // au plus proche voisin dans les deux sens :
  pctx.clearRect(0, 0, pw, ph);              // c'est ce qui donne des carrés nets plutôt
  // échantillon pris au centre de chaque bloc et non dans son coin : un détail fin qui
  // passe d'un bloc à l'autre clignote moins
  pctx.drawImage(visionCanvas, f / 2, f / 2, pw * f, ph * f, 0, 0, pw, ph);   // qu'une mosaïque floue
  // Couleurs ramenées à des paliers francs, comme dans un vrai pixel art : sans cela, les
  // dégradés du ciel et du sol passaient d'un bloc à l'autre par nuances imperceptibles, et
  // l'œil, qui cherche des arêtes nettes, lisait l'ensemble comme flou.
  if(sc.posterize){
    const id = pctx.getImageData(0, 0, pw, ph), px = id.data, q = sc.posterize;
    for(let i = 0; i < px.length; i += 4){
      px[i] = Math.round(px[i] / q) * q; px[i + 1] = Math.round(px[i + 1] / q) * q; px[i + 2] = Math.round(px[i + 2] / q) * q;
    }
    pctx.putImageData(id, 0, 0);
  }
  visctx.imageSmoothingEnabled = false;
  visctx.clearRect(0, 0, W, H);
  visctx.drawImage(paintState.pixelBuf, 0, 0, pw, ph, 0, 0, pw * f, ph * f);
  visctx.imageSmoothingEnabled = true;
}

export function drawVision(speedKmh, throttle, running, dt, kick, curve){
  const W = visctx.canvas.width, H = visctx.canvas.height;
  const sc = SCENES[sceneState.currentSceneKey] || SCENES.nuit;
  visctx.clearRect(0, 0, W, H);
  const vpX = W / 2, vpY = H * cameraState.horizonFrac;
  const bend = Math.max(-1, Math.min(1, curve || 0));

  // Géométrie de la route en virage. `tt` va de 0 (horizon, au loin) à 1 (bas de l'écran,
  // sous le capot). Seul le tiers le plus lointain de la route s'infléchit ; les deux tiers
  // proches restent rigoureusement droits, comme dans un vrai virage vu depuis l'habitacle —
  // ce qui est directement devant le capot ne balaie pas latéralement l'écran, seul le
  // lointain s'incurve. Une zone morte trop étroite faisait au contraire pencher presque tout
  // le champ visuel d'un bloc dès qu'un virage apparaissait (bâtiments, décor, chaussée
  // proche compris) : un mouvement large et rapide de la quasi-totalité de la scène, que
  // l'œil lit comme un à-coup plutôt que comme un virage — d'où l'impression de lag signalée
  // alors qu'aucune image n'était réellement perdue.
  const roadHalfTop = 3;
  const CURVE_STRAIGHT = 0.62;
  const bendAt = tt => {
    const d = 1 - Math.max(0, Math.min(1, tt));
    const far = Math.max(0, d - CURVE_STRAIGHT) / (1 - CURVE_STRAIGHT);
    // amplitude calée sur la largeur réelle de la chaussée (roadSlope, dérivée de la
    // hauteur de caméra) et non plus sur la largeur d'écran : sinon, depuis que la route
    // s'est élargie avec la caméra basse, un virage identique en degrés se noyait dans un
    // ruban bien plus large et devenait quasi invisible.
    return bend * Math.pow(far, 3.2) * roadSlope * 0.65;
  };
  const roadCenterAt = tt => vpX + bendAt(tt);
  // largeur dictée par la hauteur de caméra : plus l'œil est bas, plus la chaussée s'ouvre
  const roadHalfAt = tt => roadHalfTop + roadSlope * Math.max(0, Math.min(1.6, tt));
  const rowY = tt => vpY + (H - vpY) * tt;
  const farX = roadCenterAt(0); // point de fuite réel, décalé par le virage

  // Paysage en vraie 3D : la toile WebGL porte tout le décor, ce canevas-ci ne garde que les
  // véhicules, posés sur la même route puisque la caméra est la même.
  if(sc.world3d){
    const focal = roadSlope * camNear / 4;
    if(sc.lightning) updateLightning(dt, W, vpY, running);
    const bolt = sc.lightning && sceneState.lightningBolt;
    const drawn = drawWorld3d(sceneState.currentSceneKey, {
      width: W, height: H, focal, eye: 4 * (H - vpY) / roadSlope, nearDist: camNear,
      bend: bendAt(0), heading: headingState.worldHeading * Math.PI / 180, travelled, time: performance.now() / 1000,
      flash: bolt ? [sceneState.lightningFlash, (bolt.x - W / 2) / focal, Math.floor(bolt.x * 7) % 997] : undefined,
    }, visionCanvas);
    if(drawn){
      if(running) drawTraffic(sc, { half: roadHalfAt, center: roadCenterAt, row: rowY });
      if(running && sc.pixelate) pixelateCanvas(sc, W, H);
      if(running && sc.inkOutline) inkOutline(sc.inkOutline, W, H);
      if(sc.trafficTint){                       // les véhicules prennent la couleur de l'eau
        visctx.globalCompositeOperation = 'source-atop';
        visctx.fillStyle = sc.trafficTint; visctx.fillRect(0, 0, W, H);
        visctx.globalCompositeOperation = 'source-over';
      }
      return;
    }
  } else leaveWorld3d();

  // Projecteur commun aux volumes : latéral et hauteur en mètres, distance en mètres.
  // Chaque sommet passe par ici avec SA distance, d'où la vraie perspective — et la
  // courbure de la route est prise en compte, puisque roadCenterAt en dépend.
  const project3d = (lat, hgt, dist) => {
    const tt = camNear / Math.max(0.4, dist);
    const ppm = roadHalfAt(Math.min(1.6, tt)) / 4;
    return [roadCenterAt(tt) + lat * ppm, rowY(tt) - hgt * ppm];
  };


  // --- ciel ---------------------------------------------------------------------------
  // Dans l'espace il n'y a pas de sol : le dégradé couvre toute la hauteur et la piste s'y
  // pose en transparence, si bien que les étoiles se voient au travers.
  const skyBottom = sc.space ? H : vpY;
  const sky = visctx.createLinearGradient(0, 0, 0, skyBottom);
  sc.sky.forEach((c, i) => sky.addColorStop(i / (sc.sky.length - 1), c));
  const skyLow = sc.sky[sc.sky.length - 1];   // teinte du ciel au ras de l'horizon
  visctx.fillStyle = sky;
  visctx.fillRect(0, 0, W, skyBottom);

  if(sc.space && !sc.pano){
    const starShift = (headingState.worldHeading / 360) % 1;
    STARS.forEach(st => {
      let u = (st.a - starShift) % 1;
      if(u < 0) u += 1;
      const sx = u * W * 1.0;
      const sy = st.v * H * 0.92;
      visctx.fillStyle = `rgba(230,244,255,${st.b})`;
      visctx.fillRect(sx, sy, st.r, st.r);
    });
  }

  // Tout ce qui suit appartient au paysage et non à la route : sa place à l'écran ne dépend
  // que du cap de la voiture. Le soleil, en particulier, a un azimut fixe une fois pour
  // toutes — l'accrocher au point de fuite le faisait glisser dans chaque virage, comme s'il
  // tournait avec nous.
  const pxPerDeg = W / CAM_FOV;
  const relBearing = deg => {
    const d = ((deg - headingState.worldHeading + 180) % 360 + 360) % 360 - 180;
    return d;
  };

  // --- soleil (couchant / de plein désert) ---------------------------------------------
  if(sc.sun){
    if(headingState.sunBearing == null) headingState.sunBearing = headingState.worldHeading - 5;
    // soleil couchant : il fait l'identité de la scène, il revient donc doucement devant
    // après chaque virage au lieu de quitter le cadre pour de bon
    if(sc.sun.follow) headingState.sunBearing += (headingState.worldHeading - 4 - headingState.sunBearing) * Math.min(1, dt * sc.sun.follow);
    const d = relBearing(headingState.sunBearing);
    if(Math.abs(d) < 95){
      const sx = W / 2 + d * pxPerDeg, sy = vpY + sc.sun.y * H, sr = sc.sun.r * W;
      const halo = visctx.createRadialGradient(sx, sy, 0, sx, sy, sr * (sc.sunSquare ? 1.6 : 3.4));
      halo.addColorStop(0, sc.sun.color);
      // halo teinté par scène : l'orangé d'un couchant fait une tache brune sur un ciel bleu
      const hc = sc.sun.halo || '255,200,120';
      halo.addColorStop(0.22, `rgba(${hc},0.45)`);
      halo.addColorStop(1, `rgba(${hc},0)`);
      visctx.fillStyle = halo;
      visctx.fillRect(sx - sr * 3.4, sy - sr * 3.4, sr * 6.8, sr * 6.8);
      if(sc.sunSquare){
        // monde en blocs : même le soleil est un carré, arête franche comprise
        visctx.fillStyle = sc.sun.color;
        visctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
      } else {
        // bord adouci sur les derniers pour cent : un disque à arête nette se lit comme une
        // gommette collée sur le ciel, pas comme une source lumineuse
        const disc = visctx.createRadialGradient(sx, sy, sr * 0.72, sx, sy, sr * 1.06);
        disc.addColorStop(0, sc.sun.color);
        disc.addColorStop(0.78, sc.sun.color);
        disc.addColorStop(1, rgba(sc.sun.color, 0));
        visctx.fillStyle = disc;
        visctx.beginPath(); visctx.arc(sx, sy, sr * 1.06, 0, Math.PI * 2); visctx.fill();
      }
    }
  }

  // --- nuages en blocs : la signature visuelle d'un monde cubique ----------------------
  // Dalles blanches à hauteur fixe, qui défilent avec le cap comme le reste du paysage. Leur
  // découpe est tirée d'une table fixe : des nuages qui changent de forme d'une image à
  // l'autre scintilleraient.
  if(sc.blockClouds){
    const cu = W * 0.035;                       // côté d'un bloc de nuage
    // [décalage horizontal, largeur en blocs, hauteur dans le ciel] : la hauteur varie d'une
    // dalle à l'autre, sinon les nuages forment trois bandes régulières en travers du ciel
    const shapes = [
      [0, 3, -0.20], [3.4, 2, -0.14], [1.2, 4, -0.25], [5.0, 3, -0.17],
      [2.6, 2, -0.11], [0.4, 5, -0.23], [4.2, 3, -0.15], [1.8, 2, -0.27],
    ];
    const span = cu * 30;
    [[0.30, 0.95], [0.18, 0.72]].forEach(([par, alpha]) => {
      visctx.fillStyle = `rgba(255,255,255,${alpha})`;
      let base = -((headingState.worldHeading * pxPerDeg) * par) % span;
      if(base > 0) base -= span;
      for(let rep = 0; rep < 3; rep++){
        shapes.forEach((sh, i) => {
          const bx = base + rep * span + (i * 3.6 + sh[0]) * cu;
          if(bx > W + cu || bx < -cu * 6) return;
          visctx.fillRect(bx, vpY + (sh[2] - par * 0.08) * H, sh[1] * cu, cu * 0.85);
        });
      }
    });
  }

  // --- silhouette d'horizon (sommets, collines, dunes) ---------------------------------
  // elle défile avec le cap, et se répète pour couvrir l'écran quel que soit l'angle
  if(sc.pano){
    // dans l'espace il n'y a pas de sol : le ciel profond occupe toute la hauteur
    const pano = getPanorama(sc, W, sc.space ? H : vpY);
    let base = -(headingState.worldHeading * pxPerDeg) % pano.span;
    if(base > 0) base -= pano.span;
    for(let off = base; off < W; off += pano.span) visctx.drawImage(pano.cv, Math.round(off), 0);
  } else if(sc.decor){
    const pts = decorProfile(sc.decor, W);
    const maxH = vpY * (sc.decor === 'peaks' ? 0.62 : 0.28);
    const span = W * 1.6;
    let base = -(headingState.worldHeading * pxPerDeg) % span;
    if(base > 0) base -= span;
    const stepped = sc.decor === 'stands' || sc.decor === 'skyline' || sc.decor === 'blocks'; // tribunes, immeubles et collines de blocs montent par paliers francs
    visctx.beginPath();
    [base, base + span].forEach(off => {
      visctx.moveTo(pts[0][0] + off, vpY);
      pts.forEach((pt, i) => {
        const yTop = vpY - pt[1] * maxH;
        if(stepped && i > 0) visctx.lineTo(pt[0] + off, vpY - pts[i - 1][1] * maxH);
        visctx.lineTo(pt[0] + off, yTop);
      });
      visctx.lineTo(pts[pts.length - 1][0] + off, vpY);
      visctx.closePath();
    });
    const dg = visctx.createLinearGradient(0, vpY - maxH, 0, vpY);
    if(sc.decor === 'peaks'){
      dg.addColorStop(0, '#f4f8fb');   // sommets enneigés
      dg.addColorStop(0.45, '#8fa2b3');
      dg.addColorStop(1, '#5d6f80');
    } else if(sc.decor === 'dunes'){
      dg.addColorStop(0, '#d8b87c');
      dg.addColorStop(1, '#a8874f');
    } else if(sc.decor === 'stands'){
      dg.addColorStop(0, '#dfe6ed');
      dg.addColorStop(0.35, '#8f99a5');
      dg.addColorStop(1, '#5c646e');
    } else if(sc.decor === 'blocks'){
      dg.addColorStop(0, '#66b552');   // herbe au sommet
      dg.addColorStop(0.42, '#4d8f3e');
      dg.addColorStop(1, '#3a6f2f');
    } else if(sc.decor === 'skyline'){
      dg.addColorStop(0, '#161a26');
      dg.addColorStop(1, '#2a2340');   // halo de pollution lumineuse à la base
    } else {
      dg.addColorStop(0, '#4a2f4a');
      dg.addColorStop(1, '#241a2c');
    }
    visctx.fillStyle = dg;
    visctx.fill();
  }

  // --- éclair : un tracé ramifié dans le ciel, quelques dixièmes de seconde -----------------
  if(sc.lightning && sceneState.lightningBolt && sceneState.lightningBolt.life > 0){
    const b = sceneState.lightningBolt, a = Math.min(1, b.life / 0.08) * (0.6 + 0.4 * Math.sin(b.life * 90));
    const glowR = visctx.createRadialGradient(b.x, vpY * 0.15, 0, b.x, vpY * 0.15, W * 0.35);
    glowR.addColorStop(0, `rgba(200,212,240,${0.35 * a})`); glowR.addColorStop(1, 'rgba(200,212,240,0)');
    visctx.fillStyle = glowR; visctx.fillRect(b.x - W * 0.35, 0, W * 0.7, vpY);   // les nuages s'illuminent
    visctx.lineCap = 'round'; visctx.lineJoin = 'round';
    b.paths.forEach((pts, i) => {
      [[i ? 3 : 7, `rgba(170,190,255,${0.30 * a})`], [i ? 0.8 : 1.8, `rgba(250,252,255,${a})`]].forEach(([lw, col]) => {
        visctx.strokeStyle = col; visctx.lineWidth = lw;
        visctx.beginPath(); pts.forEach((p, k) => k ? visctx.lineTo(p[0], p[1]) : visctx.moveTo(p[0], p[1])); visctx.stroke();
      });
    });
    visctx.lineCap = 'butt'; visctx.lineJoin = 'miter';
    b.life -= dt;
  }

  // --- espace : étoiles filantes, puis planètes, du plus loin au plus proche -----------------
  if(sc.deepSpace){
    updateSpace(dt, running ? speedKmh : 0, W, H);
    meteors.forEach(m => {
      const f = m.life / m.dur, env = Math.sin(Math.PI * Math.min(1, f));
      const hx = m.x + m.dx * m.speed * m.life, hy = m.y + m.dy * m.speed * m.life;
      const tx = hx - m.dx * m.len * (0.4 + 0.6 * Math.min(1, f * 3)), ty = hy - m.dy * m.len * (0.4 + 0.6 * Math.min(1, f * 3));
      const gr = visctx.createLinearGradient(hx, hy, tx, ty);
      gr.addColorStop(0, `rgba(${m.rgb},${0.95 * env})`); gr.addColorStop(1, `rgba(${m.rgb},0)`);
      visctx.strokeStyle = gr; visctx.lineWidth = m.w; visctx.lineCap = 'round';
      visctx.beginPath(); visctx.moveTo(hx, hy); visctx.lineTo(tx, ty); visctx.stroke();
      drawGlow(m.big ? GLOW_WARM : GLOW_CYAN, hx, hy, m.w * (m.big ? 9 : 5), 0.8 * env);
      if(m.big && f > 0.5){                       // le bolide se fragmente en fin de course
        visctx.fillStyle = `rgba(${m.rgb},${env})`;
        for(let k = 1; k <= 3; k++) visctx.fillRect(hx - m.dx * k * 14 + k * 3, hy - m.dy * k * 14 - k * 2, 2, 2);
      }
    });
    visctx.lineCap = 'butt';
    spaceBodies.slice().sort((a, b) => b.dist - a.dist).forEach(b => {
      if(!b.key) return;
      const sp = planetCache.get(b.key);
      const tt = camNear / b.dist, ppm = roadSlope * tt / 4;
      const x = roadCenterAt(tt) + b.lat * ppm, y = rowY(tt) - b.hgt * ppm;
      const r = b.R * ppm, half = r * sp.ext;
      // passée, ou sortie du cadre : on la renvoie très loin devant
      if(b.dist < 150 || (b.dist < 3000 && (x + half < -W * 0.1 || x - half > W * 1.1 || y - half > H || y + half < 0))){
        spawnBody(b, false); return;
      }
      visctx.globalAlpha = Math.max(0, Math.min(1, (9400 - b.dist) / 1600));
      visctx.drawImage(sp.cv, x - half, y - half, half * 2, half * 2);
      visctx.globalAlpha = 1;
    });
    drawAsteroids(true, { half: roadHalfAt, center: roadCenterAt, row: rowY }, W, H);
  }

  // --- sol ------------------------------------------------------------------------------
  // Le sol s'éclaircit vers l'horizon en tirant sur la couleur du ciel : c'est la
  // perspective aérienne. Un aplat uniforme jusqu'à l'horizon donnait un trait horizontal
  // net d'un bord à l'autre de l'écran, la marque la plus visible d'une image plate.
  if(sc.ground){
    // le fondu court sur toute la hauteur du sol, avec une décroissance rapide : très marqué
    // au ras de l'horizon, imperceptible mais jamais interrompu plus bas
    const gStrip = verticalStrip('sol|' + sceneState.currentSceneKey, H - vpY, (g, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      easedStops(grad, k => mix(sc.ground, sc.fog ? sc.fog.color : skyLow, (sc.fog ? 0.6 : 0.42) * k), 8, 3.4);
      g.fillStyle = grad;
      g.fillRect(0, 0, 1, h);
    });
    visctx.drawImage(gStrip, 0, vpY, W, H - vpY);
    // Matière du sol : des parcelles aux coins décalés (jamais un damier), tantôt un peu plus
    // claires, tantôt un peu plus sombres, ancrées à la distance parcourue. Elles s'effacent
    // vers l'horizon, où elles ne seraient plus qu'un fourmillement.
    if(sc.groundTex){
      const gt = sc.groundTex, C = gt.cell;
      const hsh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
      const corner = (i, j) => {
        const d = Math.max(1.2, (i + (hsh(i, j) - 0.5) * 0.7) * C - travelled);
        const tt = camNear / d, ppm = roadHalfAt(Math.min(1.6, tt)) / 4;
        return [roadCenterAt(tt) + (j + (hsh(j + 31.5, i) - 0.5) * 0.7) * C * ppm, rowY(tt)];
      };
      const i0 = Math.floor(travelled / C);
      for(let i = i0 + (gt.rows || 20); i >= i0; i--){
        const dNear = Math.max(1.5, i * C - travelled);
        const ttN = camNear / dNear;
        const fadeFar = Math.min(1, ttN * 7);
        if(fadeFar < 0.08) continue;
        const ppmN = roadHalfAt(Math.min(1.6, ttN)) / 4;
        const J = Math.min(gt.cols || 8, Math.ceil((W * 0.75) / (ppmN * C)) + 1);
        for(let j = -J; j < J; j++){
          const tone = hsh(i * 1.7 + 5.3, j * 2.3 + 9.1) * 2 - 1;
          if(Math.abs(tone) < 0.3) continue;
          const a = corner(i, j), b = corner(i, j + 1), c = corner(i + 1, j + 1), d = corner(i + 1, j);
          visctx.fillStyle = `rgba(${tone > 0 ? gt.light : gt.dark},${(Math.abs(tone) * gt.contrast * fadeFar).toFixed(3)})`;
          visctx.beginPath();
          visctx.moveTo(a[0], a[1]); visctx.lineTo(b[0], b[1]); visctx.lineTo(c[0], c[1]); visctx.lineTo(d[0], d[1]);
          visctx.closePath(); visctx.fill();
        }
      }
      // semis du premier plan : cailloux, touffes, tout ce qui file au ras de l'accotement
      if(gt.speck){
        const R = 2.2, r0 = Math.floor(travelled / R), sp = gt.speck;
        for(let i = r0 + 30; i > r0; i--){
          const d = i * R - travelled;
          if(d < 1.7) continue;
          const tt = camNear / d, ppm = roadHalfAt(Math.min(1.6, tt)) / 4;
          if(ppm < 5) continue;
          const y = rowY(tt), cx = roadCenterAt(tt);
          for(let k = 0; k < sp.n * 2; k++){
            const side = (k % 2) ? 1 : -1;
            const h1 = hsh(i * 3.1 + k, 7.7 + k * 1.3), h2 = hsh(i * 5.3 + k * 2.1, 3.3);
            const x = cx + side * (4.9 + h1 * h1 * 16) * ppm;
            if(x < -20 || x > W + 20) continue;
            const r = (0.03 + h2 * 0.08) * ppm;
            visctx.fillStyle = sp.colors[Math.floor(h2 * 7.3 * sp.colors.length) % sp.colors.length];
            if(h1 < (sp.tuft || 0)){
              // touffe : trois brins qui dépassent
              visctx.beginPath();
              visctx.moveTo(x - r * 1.4, y); visctx.lineTo(x - r * 0.9, y - r * 3.2); visctx.lineTo(x - r * 0.3, y);
              visctx.lineTo(x + r * 0.1, y - r * 4.2); visctx.lineTo(x + r * 0.5, y);
              visctx.lineTo(x + r * 1.2, y - r * 2.8); visctx.lineTo(x + r * 1.5, y);
              visctx.closePath(); visctx.fill();
            } else {
              visctx.beginPath(); visctx.ellipse(x, y - r * 0.3, r * 2.4, r * 0.6, 0, 0, Math.PI * 2); visctx.fill();
            }
          }
        }
      }
    }
    // Tonte en bandes : l'herbe d'un circuit est tondue en passes alternées, qui renvoient la
    // lumière différemment. Bandes transversales ancrées au sol : elles défilent sous les
    // roues et donnent la vitesse jusque loin dans le champ.
    if(sc.mow){
      const M = sc.mow.len;
      const first = Math.floor(travelled / M) * M - travelled;
      for(let k = 0; k < 60; k++){
        const d0 = first + k * M, d1 = d0 + M;
        if(d1 < 1.5) continue;
        if(Math.round((travelled + d0) / M) % 2) continue;
        const tt0 = camNear / Math.max(1.5, d0), tt1 = camNear / d1;
        if(tt1 < 0.012) break;
        const ppm0 = roadHalfAt(Math.min(1.6, tt0)) / 4, ppm1 = roadHalfAt(Math.min(1.6, tt1)) / 4;
        const c0 = roadCenterAt(tt0), c1 = roadCenterAt(tt1), L = 90;
        visctx.fillStyle = `rgba(${sc.mow.rgb},${(sc.mow.a * Math.min(1, tt1 * 9)).toFixed(3)})`;
        visctx.beginPath();
        visctx.moveTo(c0 - L * ppm0, rowY(tt0)); visctx.lineTo(c0 + L * ppm0, rowY(tt0));
        visctx.lineTo(c1 + L * ppm1, rowY(tt1)); visctx.lineTo(c1 - L * ppm1, rowY(tt1));
        visctx.closePath(); visctx.fill();
      }
    }
    // Damier d'herbe : un sol uni ne défile pas, et c'est le défilement du sol qui donne la
    // vitesse dans un monde cubique. Une case sur deux est assombrie, sur une grille de 6 m
    // ancrée à la distance parcourue — donc solidaire du décor, comme les tirets de la route.
    if(sc.pixelate){
      const CELL = 6;
      visctx.fillStyle = 'rgba(0,0,0,0.10)';
      const first = Math.ceil(travelled / CELL) * CELL - travelled;
      for(let k = 0; k < 11; k++){
        const d0 = first + k * CELL, d1 = d0 + CELL;
        if(d0 < 2) continue;
        const tt0 = camNear / d0, tt1 = camNear / d1;
        if(tt0 < 0.02) break;
        if(tt0 > 1.7) continue;
        const y0 = rowY(tt0), y1 = rowY(tt1);
        const ppm0 = roadHalfAt(Math.min(1.6, tt0)) / 4, ppm1 = roadHalfAt(Math.min(1.6, tt1)) / 4;
        const c0 = roadCenterAt(tt0), c1 = roadCenterAt(tt1);
        const rowIdx = Math.round((travelled + d0) / CELL);
        for(let j = -6; j <= 6; j++){
          if((rowIdx + j) % 2) continue;
          const l0 = j * CELL, l1 = l0 + CELL;
          visctx.beginPath();
          visctx.moveTo(c0 + l0 * ppm0, y0);
          visctx.lineTo(c0 + l1 * ppm0, y0);
          visctx.lineTo(c1 + l1 * ppm1, y1);
          visctx.lineTo(c1 + l0 * ppm1, y1);
          visctx.closePath(); visctx.fill();
        }
      }
    }
  }

  // --- décor lointain --------------------------------------------------------------------
  // dessiné avant la route : rien de ce qui est à trente mètres du bitume ne doit le recouvrir
  const farPalette = sc.propsFar || sc.props || ['pine'];
  // une planète tous les quatre éléments, pas une haie de planètes : `farSparse` dit quelle
  // proportion du décor lointain est réellement peuplée
  const farSparse = sc.farSparse != null ? sc.farSparse : 1;
  // décor pré-rendu : les éléments se recouvrent correctement, du plus loin au plus proche
  const farList = sc.art ? farProps.slice().sort((a, b) => b.dist - a.dist) : farProps;
  farList.forEach(pr => {
    if(!sc.art && pr.i >= 20) return;          // la réserve ne sert qu'aux scènes pré-rendues
    if(pr.dist < 12 || pr.seed > farSparse) return;
    if(!pr.kind){
      pr.kind = farPalette[Math.floor(Math.random() * farPalette.length)];
      pr.yaw = propYaw(pr.kind, pr.side);
    }
    const tt = camNear / pr.dist;
    if(tt < 0.008 || tt > 0.8) return;
    const ppm = roadHalfAt(Math.min(1, tt)) / 4;
    const x = roadCenterAt(tt) + pr.side * pr.offset * ppm;
    if(x < -W * 0.4 || x > W * 1.4) return;
    const lift = propLift(pr.kind) * pr.lift * ppm;
    const farArt = sc.art && getSprite(sceneState.currentSceneKey, sc, pr.kind, pr.seed);
    if(farArt){
      // apparition en fondu sur le dernier dixième de la portée, teinte de brume ensuite
      visctx.globalAlpha = Math.max(0, Math.min(1, (FAR_SPAN + 30 - pr.dist) / 70));
      drawSprite(farArt, x, rowY(tt) - lift, ppm * pr.scale, fogAt(sc, Math.hypot(pr.dist, pr.offset * (sc.fog.lateral || 1))));
      visctx.globalAlpha = 1;
      return;
    }
    // fondu atmosphérique : au loin, un arbre n'a pas la même couleur que devant le capot,
    // il tire vers le ciel. Sans ça, la ligne d'arbres de l'horizon reste aussi contrastée
    // que celle qui longe le capot, et toute la profondeur s'écrase.
    visctx.globalAlpha = Math.min(1, 0.22 + tt * 6);
    const fm = sc.solid && meshFor(pr.kind, pr.seed);
    if(fm && ppm * pr.scale > 0.55){
      drawMesh(fm, project3d, pr.side * pr.offset, pr.dist, pr.scale, pr.yaw);
    } else {
      drawProp(pr.kind, x, rowY(tt) - lift, ppm * pr.scale, sc, pr.seed);
    }
    visctx.globalAlpha = 1;
  });

  // Bord de chaussée irrégulier : la largeur varie de quelques centimètres, indexée sur la
  // distance réellement parcourue. Une route parfaitement rectiligne au pixel près est ce
  // qui trahit le plus une image de synthèse.
  const distAt = tt => camNear / Math.max(0.001, tt);
  const edgeAt = (tt, side) => {
    const d = distAt(tt);
    if(d > 240 || sc.crispEdge) return roadHalfAt(tt);   // une piste est tracée au cordeau
    const ppm = roadHalfAt(tt) / 4;
    return roadHalfAt(tt) + roadNoise((travelled + d) / 11 + (side > 0 ? 37 : 0)) * 0.30 * ppm;
  };

  // --- ruban de route : une suite de tranches horizontales, pour pouvoir le courber -----
  const SLICES = 34;
  // bande au sol entre deux écarts latéraux donnés en mètres, de l'horizon au capot
  const ribbon = (latA, latB, fill, wobble) => {
    visctx.beginPath();
    for(let i = 0; i <= SLICES; i++){
      const tt = i / SLICES, ppm = roadHalfAt(tt) / 4;
      const x = roadCenterAt(tt) + latA * ppm;
      if(i === 0) visctx.moveTo(x, rowY(tt)); else visctx.lineTo(x, rowY(tt));
    }
    for(let i = SLICES; i >= 0; i--){
      const tt = i / SLICES, ppm = roadHalfAt(tt) / 4;
      const w = wobble ? roadNoise((travelled + distAt(tt)) / 7 + latB * 3.1) * wobble : 0;
      visctx.lineTo(roadCenterAt(tt) + (latB + w * Math.sign(latB)) * ppm, rowY(tt));
    }
    visctx.closePath();
    visctx.fillStyle = fill;
    visctx.fill();
  };
  // accotement : la chaussée ne tombe pas directement dans le paysage
  if(sc.verge){
    [-1, 1].forEach(side => {
      ribbon(side * 3.6, side * (4.25 + sc.verge.w), sc.verge.color, sc.crispEdge ? 0 : sc.verge.w * 0.35);
      if(sc.verge.inner) ribbon(side * 3.6, side * (4.12 + sc.verge.w * 0.12), sc.verge.inner, 0.12);
    });
  }
  visctx.beginPath();
  for(let i = 0; i <= SLICES; i++){
    const tt = i / SLICES, y = rowY(tt);
    const x = roadCenterAt(tt) - edgeAt(tt, -1);
    if(i === 0) visctx.moveTo(x, y); else visctx.lineTo(x, y);
  }
  for(let i = SLICES; i >= 0; i--){
    const tt = i / SLICES;
    visctx.lineTo(roadCenterAt(tt) + edgeAt(tt, 1), rowY(tt));
  }
  visctx.closePath();
  const roadGrad = visctx.createLinearGradient(0, vpY, 0, H);
  roadGrad.addColorStop(0, sc.road[0]);
  roadGrad.addColorStop(1, sc.road[1]);
  visctx.fillStyle = roadGrad;
  visctx.fill();
  // Mirage : au loin, l'air surchauffé au ras du bitume renvoie le ciel. Une nappe claire
  // de la couleur du ciel bas, posée sur la chaussée près de l'horizon, qui ondule un peu.
  if(sc.mirage){
    const M = typeof sc.mirage === 'string' ? { color: sc.mirage, depth: 0.075, a: 0.75 } : sc.mirage;
    const mt = M.depth, wob = 0.85 + 0.15 * Math.sin(performance.now() / 430);
    visctx.save();
    visctx.beginPath();
    for(let i = 0; i <= 12; i++){ const tt = mt * i / 12; const x = roadCenterAt(tt) - edgeAt(tt, -1); if(i) visctx.lineTo(x, rowY(tt)); else visctx.moveTo(x, rowY(tt)); }
    for(let i = 12; i >= 0; i--){ const tt = mt * i / 12; visctx.lineTo(roadCenterAt(tt) + edgeAt(tt, 1), rowY(tt)); }
    visctx.closePath();
    const mg = visctx.createLinearGradient(0, vpY, 0, rowY(mt));
    mg.addColorStop(0, rgba(M.color, M.a * wob)); mg.addColorStop(0.5, rgba(M.color, M.a * 0.4 * wob)); mg.addColorStop(1, rgba(M.color, 0));
    visctx.fillStyle = mg; visctx.fill();
    visctx.restore();
  }

  // grille lumineuse de la piste spatiale : barreaux au sol tous les 10 m et rails
  // longitudinaux, tous ancrés à la distance parcourue comme le reste
  if(sc.grid){
    visctx.strokeStyle = 'rgba(120,225,255,0.28)';
    visctx.lineWidth = 1;
    const gridFirst = Math.ceil(travelled / 10) * 10 - travelled;
    for(let k = 0; k < 26; k++){
      const d = gridFirst + k * 10;
      if(d < 3) continue;
      const tt = camNear / d;
      if(tt < 0.02) break;
      if(tt > 1.7) continue;
      const y = rowY(tt), c = roadCenterAt(tt), h = edgeAt(tt, 1);
      visctx.beginPath(); visctx.moveTo(c - h, y); visctx.lineTo(c + h, y); visctx.stroke();
    }
    [-0.5, 0, 0.5].forEach(frac => {
      visctx.beginPath();
      for(let i = 0; i <= SLICES; i++){
        const tt = i / SLICES;
        const x = roadCenterAt(tt) + frac * roadHalfAt(tt);
        if(i === 0) visctx.moveTo(x, rowY(tt)); else visctx.lineTo(x, rowY(tt));
      }
      visctx.stroke();
    });
  }

  // Dallage de la chaussée : dans un monde en blocs, une route n'est pas un ruban lisse mais
  // un pavage. Une dalle sur deux est éclaircie, sur une grille de 2 m ancrée à la distance
  // parcourue — c'est ce pavage qui défile et qui remplit tout le premier plan, jusqu'ici un
  // grand aplat gris.
  if(sc.pixelate){
    const PAVE = 2;
    visctx.fillStyle = 'rgba(255,255,255,0.055)';
    const first = Math.ceil(travelled / PAVE) * PAVE - travelled;
    for(let k = 0; k < 16; k++){
      const d0 = first + k * PAVE, d1 = d0 + PAVE;
      if(d0 < 1.5) continue;
      const tt0 = camNear / d0, tt1 = camNear / d1;
      if(tt0 < 0.03) break;
      if(tt0 > 1.7) continue;
      const y0 = rowY(tt0), y1 = rowY(tt1);
      const ppm0 = roadHalfAt(Math.min(1.6, tt0)) / 4, ppm1 = roadHalfAt(Math.min(1.6, tt1)) / 4;
      const c0 = roadCenterAt(tt0), c1 = roadCenterAt(tt1);
      const rowIdx = Math.round((travelled + d0) / PAVE);
      for(let j = -2; j < 2; j++){
        if((rowIdx + j) % 2) continue;
        const l0 = j * PAVE, l1 = l0 + PAVE;
        visctx.beginPath();
        visctx.moveTo(c0 + l0 * ppm0, y0);
        visctx.lineTo(c0 + l1 * ppm0, y0);
        visctx.lineTo(c1 + l1 * ppm1, y1);
        visctx.lineTo(c1 + l0 * ppm1, y1);
        visctx.closePath(); visctx.fill();
      }
    }
  }

  // Nappe de nos propres phares : de nuit, ce que le conducteur voit du bitume, c'est
  // d'abord ce que ses feux éclairent. Sans elle, tout le premier plan des scènes sombres
  // restait un aplat noir — c'est là que le vide se voyait le plus.
  if(sc.carLight > 0.45){
    const beamY = vpY + (H - vpY) * 0.66;
    const bi = sc.carLight * (running ? 1 : 0.55);
    const br = W * 0.62;
    visctx.save();
    visctx.globalAlpha = 0.30 * bi;
    visctx.translate(farX, beamY);
    visctx.scale(1, 0.40);
    visctx.drawImage(BEAM_SPRITE, -br, -br, br * 2, br * 2);
    visctx.restore();
  }

  // rustines et reprises d'enrobé, ancrées au sol : elles défilent donc à la vraie vitesse
  roadPatches.forEach(pt => {
    if(sc.pixelate) return;          // taches rondes et floues : sans objet sur un pavage de blocs
    const tt = camNear / pt.dist;
    if(tt < 0.03 || tt > 1.5) return;
    const ppm = roadHalfAt(tt) / 4;
    // Discrètes et allongées dans le sens de la marche : à 0,11 d'opacité sur une ellipse
    // presque ronde, elles se lisaient comme des cratères au milieu de la chaussée.
    // sur chaussée mouillée, les reprises d'enrobé deviennent des flaques qui renvoient le ciel
    visctx.fillStyle = sc.wet ? (pt.dark ? 'rgba(150,165,185,0.13)' : 'rgba(0,0,0,0.10)') : (pt.dark ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.018)');
    visctx.beginPath();
    visctx.ellipse(roadCenterAt(tt) + pt.lat * ppm, rowY(tt),
      Math.max(0.6, pt.wid * ppm * 0.42), Math.max(0.5, pt.len * ppm * 0.07), 0, 0, Math.PI * 2);
    visctx.fill();
  });

  // traces de roues : deux bandes lustrées le long des passages, ce qui use le plus
  // visiblement une chaussée. Elles suivent la courbure comme le reste du ruban.
  if(sc.rubber){
    // sur un circuit, ce n'est pas deux ornières mais une trajectoire : une bande de gomme
    // sombre, plus marquée au cœur, que toutes les voitures empruntent
    ribbon(sc.rubber.lat - sc.rubber.w, sc.rubber.lat + sc.rubber.w, 'rgba(0,0,0,0.05)', 0);
    ribbon(sc.rubber.lat - sc.rubber.w * 0.45, sc.rubber.lat + sc.rubber.w * 0.45, 'rgba(0,0,0,0.07)', 0);
  } else if(!sc.space){
    visctx.fillStyle = 'rgba(0,0,0,0.045)';
    [-1.55, 1.55].forEach(lat => {
      visctx.beginPath();
      for(let i = 0; i <= SLICES; i++){
        const tt = i / SLICES, ppm = roadHalfAt(tt) / 4;
        const x = roadCenterAt(tt) + (lat - 0.42) * ppm;
        if(i === 0) visctx.moveTo(x, rowY(tt)); else visctx.lineTo(x, rowY(tt));
      }
      for(let i = SLICES; i >= 0; i--){
        const tt = i / SLICES, ppm = roadHalfAt(tt) / 4;
        visctx.lineTo(roadCenterAt(tt) + (lat + 0.42) * ppm, rowY(tt));
      }
      visctx.closePath();
      visctx.fill();
    });
  }

  // joints de reprise transversaux, tous les 22 m
  const seamFirst = Math.ceil(travelled / 22) * 22 - travelled;
  visctx.strokeStyle = 'rgba(255,255,255,0.05)';
  visctx.lineWidth = 1;
  for(let k = 0; k < 9; k++){
    const d = seamFirst + k * 22;
    if(d < 4) continue;
    const tt = camNear / d;
    if(tt < 0.03) break;
    const y = rowY(tt), c = roadCenterAt(tt), h = roadHalfAt(tt);
    visctx.beginPath(); visctx.moveTo(c - h, y); visctx.lineTo(c + h, y); visctx.stroke();
  }

  // bords : dans l'espace ce sont deux rubans de lumière, donc un trait large et diffus
  // sous un trait fin et vif — deux passes suffisent à donner le néon, sans filtre coûteux
  // un trait de 2 px ne survit pas à la pixellisation : il se réduit à un pointillé en
  // escalier. Dans un monde en blocs, la rive est une rangée de dalles, donc un trait large.
  const edgeWidth = sc.pixelate ? Math.max(3, sc.pixelate * 1.6) : 2;
  // Lignes de rive peintes : 15 cm de large, donc épaisses sous le capot et filiformes au
  // loin, comme tout ce qui est posé au sol. Un trait d'épaisseur constante flotte au-dessus.
  if(sc.lines){
    // salissures de bord (neige fondue, sable, terre) qui mordent sur l'enrobé
    if(sc.roadDust) [-1, 1].forEach(side => ribbon(side * 4.3, side * (3.72 - sc.roadDust.w), sc.roadDust.color, sc.roadDust.w * 0.8));
    [-1, 1].forEach(side => ribbon(side * 3.50, side * 3.66, sc.edge));
  }
  else [sc.space ? { w: 9, c: 'rgba(90,220,255,0.18)' } : null, { w: edgeWidth, c: sc.edge }]
    .filter(Boolean).forEach(pass => {
      visctx.lineWidth = pass.w;
      visctx.strokeStyle = pass.c;
      [-1, 1].forEach(side => {
        visctx.beginPath();
        for(let i = 0; i <= SLICES; i++){
          const tt = i / SLICES;
          const x = roadCenterAt(tt) + side * edgeAt(tt, side);
          if(i === 0) visctx.moveTo(x, rowY(tt)); else visctx.lineTo(x, rowY(tt));
        }
        visctx.stroke();
      });
    });
  visctx.lineWidth = 2;

  // Vibreurs rouge et blanc : blocs de 2 m alternés le long des deux bords, posés au sol.
  // Sur un circuit, c'est le repère de vitesse le plus lisible qui soit — ils se resserrent
  // vers l'horizon et se mettent à clignoter dès qu'on prend de la vitesse.
  if(sc.kerb){
    const KERB = 2;
    const kerbFirst = Math.ceil(travelled / KERB) * KERB - travelled;
    for(let k = 0; k < 44; k++){
      const d0 = kerbFirst + k * KERB;
      if(d0 < 2) continue;
      const d1 = d0 + KERB;
      const tt0 = camNear / d0, tt1 = camNear / d1;
      if(tt0 < 0.022) break;
      if(tt0 > 1.7) continue;
      // l'alternance est indexée sur la position au sol, sinon les couleurs sauteraient
      const idx = Math.round((travelled + d0) / KERB);
      visctx.fillStyle = (idx % 2) ? 'rgba(214,52,45,0.92)' : 'rgba(240,240,242,0.92)';
      [-1, 1].forEach(side => {
        const ppm0 = roadHalfAt(tt0) / 4, ppm1 = roadHalfAt(tt1) / 4;
        const x0 = roadCenterAt(tt0) + side * edgeAt(tt0, side);
        const x1 = roadCenterAt(tt1) + side * edgeAt(tt1, side);
        visctx.beginPath();
        visctx.moveTo(x0, rowY(tt0));
        visctx.lineTo(x0 + side * 0.8 * ppm0, rowY(tt0));
        visctx.lineTo(x1 + side * 0.8 * ppm1, rowY(tt1));
        visctx.lineTo(x1, rowY(tt1));
        visctx.closePath();
        visctx.fill();
      });
    }
  }

  // Ligne centrale : de vrais tirets posés au sol, un tous les 12 m sur 3 m de long, et non
  // un motif calé sur l'écran. Ils se resserrent d'eux-mêmes vers l'horizon, exactement comme
  // en perspective réelle, et leur défilement suit la vitesse sans qu'on ait à la doser.
  // Une piste de circuit n'en a pas : `dash` vaut alors null.
  const speedFactor = Math.min(1.4, speedKmh * VISUAL_SPEED / 140);
  visctx.fillStyle = sc.dash || 'rgba(0,0,0,0)';
  const dashFirst = Math.ceil(travelled / 12) * 12 - travelled;
  for(let k = 0; sc.dash && k < 22; k++){
    const d0 = dashFirst + k * 12;
    if(d0 < 2.5) continue;
    const d1 = d0 + 3;
    const tt0 = camNear / d0, tt1 = camNear / d1;
    if(tt0 < 0.02) break;
    if(tt0 > 1.6) continue;
    const w0 = Math.max(0.6, (roadHalfAt(tt0) / 4) * 0.14);
    const w1 = Math.max(0.4, (roadHalfAt(tt1) / 4) * 0.14);
    const c0 = roadCenterAt(tt0), c1 = roadCenterAt(tt1);
    visctx.beginPath();
    visctx.moveTo(c0 - w0, rowY(tt0));
    visctx.lineTo(c0 + w0, rowY(tt0));
    visctx.lineTo(c1 + w1, rowY(tt1));
    visctx.lineTo(c1 - w1, rowY(tt1));
    visctx.closePath();
    visctx.fill();
  }

  // Portée des phares : au-delà de quelques dizaines de mètres, la route et ses marquages
  // retombent dans le noir. Les plots et catadioptres, dessinés ensuite, restent visibles bien
  // plus loin — exactement ce qu'on voit d'une route de campagne la nuit.
  if(sc.dark){
    const yEnd = rowY(camNear / sc.dark.reach);
    const gr = visctx.createLinearGradient(0, vpY, 0, yEnd);
    gr.addColorStop(0, rgba(sc.fog.color, sc.dark.a)); gr.addColorStop(0.55, rgba(sc.fog.color, sc.dark.a * 0.45)); gr.addColorStop(1, rgba(sc.fog.color, 0));
    visctx.fillStyle = gr; visctx.fillRect(0, vpY, W, yEnd - vpY);
  }

  // Plots rétroréfléchissants (« yeux de chat ») : ils s'allument dans les phares, de plus en
  // plus faibles avec la distance, et c'est souvent tout ce qu'on voit de la route la nuit.
  if(sc.studs){
    const st = sc.studs, sFirst = Math.ceil((travelled - st.phase) / st.every) * st.every + st.phase - travelled;
    for(let k = 0; k < 40; k++){
      const d = sFirst + k * st.every;
      if(d < 2.5) continue;
      if(d > st.range) break;
      const tt = camNear / d;
      if(tt > 1.6) continue;
      const ppm = roadHalfAt(tt) / 4, a = Math.pow(1 - d / st.range, 1.3);
      st.lats.forEach(([lat, rgb]) => {
        const x = roadCenterAt(tt) + lat * ppm, y = rowY(tt);
        visctx.fillStyle = `rgba(${rgb},${a.toFixed(3)})`;
        visctx.fillRect(x - Math.max(0.8, 0.07 * ppm), y - Math.max(0.6, 0.03 * ppm), Math.max(1.6, 0.14 * ppm), Math.max(1.2, 0.06 * ppm));
        if(ppm > 2) drawGlow(rgb[0] === '2' && rgb.startsWith('255,6') ? GLOW_RED : GLOW_WARM, x, y, Math.max(2, 0.3 * ppm), 0.5 * a);
      });
    }
  }

  // --- brume d'horizon : retirée ---------------------------------------------------------
  // Ni la bande d'origine (arrêtée à 26 % de la hauteur, coupée d'un trait net sur un écran
  // haut) ni la version étendue à tout l'écran n'ont convaincu à l'usage : le voile posé sur
  // le paysage se voyait plus qu'il ne servait. Plus rien n'est dessiné ici pour l'instant.
  // Les teintes `haze` des scènes sont laissées dans la table : elles ne coûtent rien et
  // seront le point de départ si on reprend le sujet.

  // --- espace : astéroïdes au-dessus du plan de la piste -----------------------------------
  if(sc.deepSpace) drawAsteroids(false, { half: roadHalfAt, center: roadCenterAt, row: rowY }, W, H);

  // --- mur de circuit : béton, panneaux publicitaires, grillage de retenue ---------------
  // Un circuit n'est pas bordé d'objets isolés mais d'un mur continu, qui suit la piste et
  // ses virages. Il est construit comme la route : des tranches, chacune projetée à sa
  // distance, donc en vraie perspective. Les panneaux sont ancrés à la distance parcourue,
  // c'est leur défilement qui porte la vitesse sur les côtés.
  if(sc.wall){
    const wl = sc.wall;
    const at = (d, lat, hgt) => {
      const tt = camNear / d, ppm = roadHalfAt(Math.min(1.6, tt)) / 4;
      return [roadCenterAt(tt) + lat * ppm, rowY(tt) - hgt * ppm, ppm];
    };
    const vstrip = (lat, h0, h1, fill) => {
      visctx.beginPath();
      for(let i = 0; i <= SLICES; i++){
        const tt = i / SLICES, ppm = roadHalfAt(tt) / 4, x = roadCenterAt(tt) + lat * ppm;
        if(i === 0) visctx.moveTo(x, rowY(tt) - h1 * ppm); else visctx.lineTo(x, rowY(tt) - h1 * ppm);
      }
      for(let i = SLICES; i >= 0; i--){
        const tt = i / SLICES, ppm = roadHalfAt(tt) / 4;
        visctx.lineTo(roadCenterAt(tt) + lat * ppm, rowY(tt) - h0 * ppm);
      }
      visctx.closePath();
      visctx.fillStyle = fill;
      visctx.fill();
    };
    const quad = (d0, d1, lat, h0, h1, fill) => {
      const a = at(d0, lat, h0), b = at(d1, lat, h0), c = at(d1, lat, h1), e = at(d0, lat, h1);
      visctx.fillStyle = fill;
      visctx.beginPath();
      visctx.moveTo(a[0], a[1]); visctx.lineTo(b[0], b[1]); visctx.lineTo(c[0], c[1]); visctx.lineTo(e[0], e[1]);
      visctx.closePath(); visctx.fill();
      return Math.abs(a[0] - b[0]);
    };
    (wl.sides || [-1, 1]).forEach(side => {
      const lat = side * wl.lat;
      vstrip(lat, 0, wl.h, wl.color);
      const P = wl.panel || 12, first = Math.ceil(travelled / P) * P - travelled;
      for(let k = 0; wl.ads && k < 40; k++){
        const d0 = first + k * P, d1 = d0 + P * 0.94;
        if(camNear / d0 > 1.6) continue;
        if(camNear / d1 < 0.012) break;
        const idx = Math.round((travelled + d0) / P) + (side > 0 ? 3 : 0);
        const w = quad(d0, d1, lat, 0.16, wl.h - 0.08, wl.ads[idx % wl.ads.length]);
        if(w > 14){
          // motif de marque : un bandeau et un pavé, purement graphiques
          const ink = wl.ink[idx % wl.ink.length], span = d1 - d0;
          quad(d0 + span * 0.12, d0 + span * 0.62, lat, 0.40, 0.62, ink);
          quad(d0 + span * 0.70, d0 + span * 0.86, lat, 0.30, 0.74, ink);
        }
      }
      // éclairage : le mur de gauche montre sa face à l'ombre, celui de droite au soleil
      if(side < 0) vstrip(lat, 0, wl.h, 'rgba(0,0,0,0.16)');
      vstrip(lat, wl.h - 0.07, wl.h, wl.cap);
      vstrip(lat, 0, 0.12, 'rgba(0,0,0,0.22)');            // pied du mur, dans l'herbe
      // joints de coffrage tous les 4 m : c'est eux qui font défiler un mur nu
      if(wl.joints){
        const JF = 4, jFirst = Math.ceil(travelled / JF) * JF - travelled;
        visctx.strokeStyle = wl.joints; visctx.lineWidth = 1;
        for(let k = 0; k < 50; k++){
          const d = jFirst + k * JF;
          if(camNear / d > 1.6) continue;
          if(camNear / d < 0.03) break;
          const lo = at(d, lat, 0), hi = at(d, lat, wl.h);
          visctx.beginPath(); visctx.moveTo(lo[0], lo[1]); visctx.lineTo(hi[0], hi[1]); visctx.stroke();
        }
      }
      if(!wl.fence) return;
      // grillage : voile de maille, poteaux tous les 4 m, câbles
      vstrip(lat, wl.h, wl.h + wl.fence, wl.mesh);
      const PF = 4, fFirst = Math.ceil(travelled / PF) * PF - travelled;
      visctx.strokeStyle = wl.post;
      for(let k = 0; k < 45; k++){
        const d = fFirst + k * PF;
        if(camNear / d > 1.6) continue;
        if(camNear / d < 0.02) break;
        const lo = at(d, lat, wl.h), hi = at(d, lat, wl.h + wl.fence);
        visctx.lineWidth = Math.max(0.7, 0.09 * lo[2]);
        visctx.beginPath(); visctx.moveTo(lo[0], lo[1]); visctx.lineTo(hi[0], hi[1]);
        // la potence penche vers la piste en haut du poteau
        const top = at(d, lat - side * 0.5, wl.h + wl.fence + 0.35);
        visctx.lineTo(top[0], top[1]); visctx.stroke();
      }
      [wl.h + wl.fence, wl.h + wl.fence * 0.5].forEach(hgt => {
        vstrip(lat, hgt - 0.03, hgt + 0.03, wl.post);
      });
    });
    visctx.lineWidth = 2;
  }

  // --- flaques de lumière des réverbères sur la chaussée ------------------------------------
  // Chaque lampe éclaire une ellipse de bitume sous elle, allongée dans le sens de la route :
  // c'est ce chapelet de flaques qui dessine la route en ville la nuit.
  (sc.rows || []).forEach(rw => {
    if(!rw.pool) return;
    const E = rw.every, n0 = Math.floor(travelled / E);
    for(let n = n0 + Math.ceil(PROP_SPAN / E) + 1; n >= n0; n--){
      const d = n * E - travelled + (rw.phase || 0);
      if(d < 2) continue;
      (rw.sides || [-1, 1]).forEach(side => {
        const dd = d + (side < 0 ? (rw.stagger || 0) : 0);
        const dA = Math.max(camNear / 1.5, dd - rw.pool.len), dB = dd + rw.pool.len;
        const tc = camNear / dd, ta = camNear / dA, tb = camNear / dB;
        if(tb < 0.01 || tc > 1.2) return;     // tout près, la flaque est déjà sous le capot
        const ppm = roadHalfAt(Math.min(1.6, tc)) / 4;
        const cx = roadCenterAt(Math.min(1, tc)) + side * (rw.lat - rw.pool.reach) * ppm;
        const y0 = rowY(tb), y1 = rowY(ta);
        const rx = rw.pool.wide * ppm;
        visctx.globalAlpha = rw.pool.a * Math.max(0, Math.min(1, (PROP_SPAN - dd) / 60));
        visctx.drawImage(GLOW_WARM, cx - rx, y0, rx * 2, Math.max(1, y1 - y0));
      });
    }
    visctx.globalAlpha = 1;
  });

  // --- décor de bord de route ------------------------------------------------------------
  // dessiné juste après la chaussée : les véhicules et les particules passeront devant
  const palette = sc.props || ['pine', 'bush', 'pole'];
  // Portique de signalisation : deux pieds hors chaussée, une poutre qui enjambe la route et
  // deux panneaux directionnels (motifs purement graphiques : bandeaux et flèche)
  const g3 = (d, lat, hgt) => {
    const tt = camNear / d, ppm = roadHalfAt(Math.min(1.6, tt)) / 4;
    return [roadCenterAt(Math.min(1, tt)) + lat * ppm, rowY(tt) - hgt * ppm, ppm];
  };
  const drawGantry = d => {
    const G = sc.gantry;
    if(d < camNear / 1.5) return;
    visctx.globalAlpha = Math.max(0, Math.min(1, (PROP_SPAN - d) / 40));
    const box = (l0, l1, h0, h1, col) => {
      const a = g3(d, l0, h0), b = g3(d, l1, h1);
      visctx.fillStyle = col; visctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      return [a, b];
    };
    box(-G.lat - 0.2, -G.lat + 0.2, 0, G.h, G.steel);
    box(G.lat - 0.2, G.lat + 0.2, 0, G.h, G.steelDark);
    box(-G.lat - 0.2, G.lat + 0.2, G.h - 0.55, G.h, G.steel);
    box(-G.lat - 0.2, G.lat + 0.2, G.h - 0.55, G.h - 0.48, 'rgba(0,0,0,0.3)');
    [[-3.7, -0.25], [0.25, 3.7]].forEach(([l0, l1], i) => {
      box(l0, l1, G.h - 2.35, G.h - 0.55, '#e8ece8');
      const [a, b] = box(l0 + 0.08, l1 - 0.08, G.h - 2.27, G.h - 0.63, G.panel);
      const pw = b[0] - a[0];
      if(pw > 18){
        visctx.fillStyle = 'rgba(240,244,240,0.92)';
        const ph = a[1] - b[1];
        [0.22, 0.48].forEach(f => visctx.fillRect(a[0] + pw * 0.1, b[1] + ph * f, pw * (0.5 + (i ? 0.15 : 0.05)), Math.max(1, ph * 0.1)));
        // flèche vers le bas, au-dessus de la voie
        const ax = a[0] + pw * 0.8, ay = b[1] + ph * 0.25;
        visctx.beginPath(); visctx.moveTo(ax - pw * 0.06, ay + ph * 0.3); visctx.lineTo(ax + pw * 0.06, ay + ph * 0.3); visctx.lineTo(ax, ay + ph * 0.55); visctx.closePath(); visctx.fill();
        visctx.fillRect(ax - pw * 0.015, ay, pw * 0.03, ph * 0.32);
      }
    });
    visctx.globalAlpha = 1;
  };
  const nearList = sc.art ? roadProps.concat(sceneExtras(sc)).sort((a, b) => b.dist - a.dist) : roadProps;
  nearList.forEach(pr => {
    if(pr.dist < 1.5) return;
    if(!pr.fixed && sc.nearSparse != null && pr.seed > sc.nearSparse) return;
    if(pr.kind === 'gantry'){ drawGantry(pr.dist); return; }
    if(!pr.kind){
      pr.kind = palette[Math.floor(Math.random() * palette.length)];
      pr.offset = propOffset(pr.kind);
      pr.yaw = propYaw(pr.kind, pr.side);
      pr.scale = propScale(pr.kind);
    }
    const tt = camNear / pr.dist;
    // pas de coupure de proximité : c'est le cadre qui élimine ce qui est passé (test sur x
    // plus bas), sans quoi on supprimerait justement les éléments les plus rapides
    if(tt < 0.012 || tt > 3.4) return;
    const ppm = roadHalfAt(Math.min(1, tt)) / 4;
    const x = roadCenterAt(tt) + pr.side * pr.offset * ppm;
    if(x < -W * 0.3 || x > W * 1.3) return;
    // volumes sur les scènes qui les demandent, silhouettes plates ailleurs
    const s3 = ppm * pr.scale;
    const nearArt = sc.art && getSprite(sceneState.currentSceneKey, sc, pr.kind, pr.seed, pr.variant);
    if(nearArt){
      visctx.globalAlpha = Math.max(0, Math.min(1, (PROP_SPAN - pr.dist) / 40));
      // Ombres longues : soleil bas droit devant, chaque objet projette son ombre vers nous,
      // posée au sol en perspective — le signe le plus sûr d'une fin de journée
      if(sc.longShadows){
        const spec = PROP_ART[pr.kind], L = spec.h * 0.75 * pr.scale * sc.longShadows.k;
        const w = Math.min(spec.w * 0.3, 2.2) * pr.scale, lat = pr.side * pr.offset;
        const dn = Math.max(camNear / 1.5, pr.dist - L);
        const P = (d, l) => { const t2 = camNear / d, p2 = roadHalfAt(Math.min(1.6, t2)) / 4; return [roadCenterAt(Math.min(1, t2)) + l * p2, rowY(t2)]; };
        const a1 = P(pr.dist, lat - w * 0.5), a2 = P(pr.dist, lat + w * 0.5), b2 = P(dn, lat + w * 1.1), b1 = P(dn, lat - w * 1.1);
        const sg = visctx.createLinearGradient(0, a1[1], 0, b1[1]);
        sg.addColorStop(0, `rgba(${sc.longShadows.rgb},${sc.longShadows.a})`); sg.addColorStop(1, `rgba(${sc.longShadows.rgb},0)`);
        visctx.fillStyle = sg;
        visctx.beginPath(); visctx.moveTo(a1[0], a1[1]); visctx.lineTo(a2[0], a2[1]); visctx.lineTo(b2[0], b2[1]); visctx.lineTo(b1[0], b1[1]); visctx.closePath(); visctx.fill();
      }
      const fd = sc.fog.lateral ? Math.hypot(pr.dist, pr.offset * sc.fog.lateral) : pr.dist;
      drawSprite(nearArt, x, rowY(tt), s3, fogAt(sc, fd));
      // Catadioptres et lampes : ils ne sont pas noyés dans la nuit comme le reste, ils
      // renvoient la lumière des phares (ou l'émettent). Dessinés par-dessus, sans brume.
      const gl = PROP_ART[pr.kind].glint;
      if(gl){
        const G = typeof gl === 'function' ? gl(pr.variant || 0) : gl;
        const reach = G.emit ? 1 : Math.max(0, 1 - pr.dist / (G.range || 190));
        if(reach > 0.02){
          const gx = x + pr.side * (G.dx || 0) * s3 * (G.mirror ? 1 : 0) + (G.mirror ? 0 : (G.dx || 0) * s3);
          const gy = rowY(tt) - G.y * s3;
          visctx.globalAlpha = Math.min(1, reach * 1.2) * Math.max(0, Math.min(1, (PROP_SPAN - pr.dist) / 40));
          visctx.fillStyle = `rgb(${G.rgb})`;
          visctx.fillRect(gx - G.w * s3 / 2, gy - G.h * s3 / 2, Math.max(1, G.w * s3), Math.max(1, G.h * s3));
          drawGlow(G.sprite === 'cyan' ? GLOW_CYAN : G.sprite === 'red' ? GLOW_RED : GLOW_WARM, gx, gy, Math.min(W * 0.18, Math.max(2.5, (G.halo || 0.35) * s3)), G.glow || 0.6);
        }
      }
      visctx.globalAlpha = 1;
      return;
    }
    // sous une certaine taille un volume ne montre plus qu'un aplat : la silhouette plate
    // fait aussi bien pour bien moins cher, et sert donc de niveau de détail lointain
    // même fondu atmosphérique que le décor lointain, sur la portion la plus éloignée
    visctx.globalAlpha = Math.min(1, 0.30 + tt * 7);
    const mesh = sc.solid && s3 > 1.1 && meshFor(pr.kind, pr.seed);
    if(mesh){
      if(s3 > 1.6){
        visctx.fillStyle = 'rgba(0,0,0,0.17)';
        visctx.beginPath();
        visctx.ellipse(x, rowY(tt), s3 * 0.95, s3 * 0.24, 0, 0, Math.PI * 2);
        visctx.fill();
      }
      drawMesh(mesh, project3d, pr.side * pr.offset, pr.dist, pr.scale, pr.yaw);
    } else {
      drawProp(pr.kind, x, rowY(tt), ppm * pr.scale, sc, pr.seed);
    }
    visctx.globalAlpha = 1;
  });

  const accelBoost = running ? Math.max(0, throttle) : 0;
  const kickBoost = running ? Math.max(0, kick || 0) : 0;
  const baseSpeed = running ? (speedFactor * 0.9 + accelBoost * 0.6 + kickBoost * 1.4) : 0;

  // --- câbles entre les poteaux, avec leur flèche --------------------------------------
  if(sc.poles){
    const P = sc.poles, E = P.every, hgt = 7.46;
    const atp = (d, lat, y) => {
      const tt = camNear / d, ppm = roadHalfAt(Math.min(1.6, tt)) / 4;
      return [roadCenterAt(tt) + lat * ppm, rowY(tt) - y * ppm];
    };
    visctx.strokeStyle = 'rgba(38,30,24,0.6)';
    visctx.lineWidth = 1;
    // Chaque câble est échantillonné dans le monde, point par point, puis projeté avec la même
    // caméra que la route : il suit donc la courbure de la route et se termine exactement au
    // poteau. Une seule courbe tracée entre les deux extrémités projetées ne pouvait pas le
    // faire : en virage elle s'écartait de la ligne réelle, et quand un poteau venait de passer
    // derrière la caméra, son point de contrôle partait en plein milieu de l'écran.
    const dNear = camNear / 1.6;                 // en deçà, la caméra n'a plus de projection juste
    const n0 = Math.floor(travelled / E);
    for(let n = n0; n <= n0 + Math.ceil(PROP_SPAN / E) + 1; n++){
      const da = n * E - travelled, db = da + E;
      if(db <= dNear || db > PROP_SPAN) continue;
      visctx.globalAlpha = Math.max(0, Math.min(1, (PROP_SPAN - db) / 40));
      [-0.85, 0.85].forEach(off => {
        visctx.beginPath();
        let started = false;
        for(let i = 0; i <= 24; i++){
          // pas resserré du côté proche, où la perspective déforme le plus
          const f = i / 24, t = f * f;
          const d = da + (db - da) * t;
          if(d < dNear) continue;
          const sagT = 4 * t * (1 - t);            // flèche maximale à mi-portée
          const q = atp(d, P.lat + off, hgt - P.sag * sagT);
          if(started) visctx.lineTo(q[0], q[1]); else { visctx.moveTo(q[0], q[1]); started = true; }
        }
        if(started) visctx.stroke();
      });
    }
    visctx.globalAlpha = 1;
  }

  // --- particules : traînées de vitesse, flocons, pluie ou poussière selon la scène ------
  visctx.lineCap = 'round';
  const [pr, pg, pb] = sc.particleRGB;
  visionParticles.forEach(p => {
    if(sc.particle === 'none') return;
    // la neige et la poussière flottent : elles avancent moins vite que le paysage
    const drift = sc.particle === 'snow' ? 0.35 : sc.particle === 'dust' ? 0.7 : 1;
    p.z += dt * (baseSpeed * drift + (sc.particle === 'snow' ? 0.12 : 0)) * (0.6 + Math.abs(p.angle) * 0.4);
    p.sway += dt * (sc.particle === 'snow' ? 1.6 : 3.2);
    if(p.z > 1){ p.z = 0; p.angle = Math.random() * 2 - 1; p.size = Math.random(); }
    if(!running && sc.particle !== 'snow') return;
    if(baseSpeed <= 0 && sc.particle !== 'snow') return;
    const zz = p.z * p.z; // accélération visuelle vers les bords, comme en perspective réelle
    // l'origine des traînées suit le point de fuite : en virage, tout le flux part de côté
    const originX = farX + (vpX - farX) * zz;
    const swayX = sc.particle === 'snow' ? Math.sin(p.sway) * zz * W * 0.05 : 0;
    const x = originX + p.angle * zz * W * 0.55 + swayX;
    const y = vpY + zz * (H - vpY);

    if(sc.particle === 'snow'){
      const r = 0.8 + zz * (2 + p.size * 3.5);
      visctx.fillStyle = `rgba(${pr},${pg},${pb},${Math.min(0.95, 0.25 + zz * 0.7)})`;
      visctx.beginPath(); visctx.arc(x, y, r, 0, Math.PI * 2); visctx.fill();
      return;
    }
    if(sc.particle === 'rain'){
      // La pluie tombe presque à la verticale. L'inclinaison était calculée sur l'écart au
      // point de fuite : au bord du cadre elle atteignait 40°, et les gouttes se lisaient
      // comme des rayures en travers de la chaussée plutôt que comme de la pluie.
      const len = 8 + zz * 34;
      visctx.strokeStyle = `rgba(${pr},${pg},${pb},${Math.min(0.45, 0.08 + zz * 0.3)})`;
      visctx.lineWidth = 0.7 + zz * 0.8;
      visctx.beginPath();
      visctx.moveTo(x, y);
      visctx.lineTo(x - (x - originX) * 0.04, y - len);
      visctx.stroke();
      return;
    }
    // Traînées de vitesse : elles n'appartiennent qu'à la vision périphérique. Tracées sur
    // toute la largeur, elles se posaient en travers de la chaussée et se lisaient comme des
    // rayures sur le bitume — le défaut le plus voyant de la scène. On les efface donc
    // là où elles couvriraient la route, et on les garde fines et discrètes : c'est le bord
    // du champ qui file quand on va vite, pas le sol devant soi.
    const roadHalfHere = roadHalfAt(Math.min(1.6, zz));
    const overRoad = Math.abs(x - roadCenterAt(zz)) < roadHalfHere * 1.04;
    if(overRoad && sc.particle !== 'dust') return;
    const lenScale = sc.particle === 'dust' ? 0.55 : 1;
    const len = (4 + zz * 22 * (0.5 + speedFactor * 0.8 + accelBoost * 0.5 + kickBoost * 0.9)) * lenScale;
    const mag = Math.hypot(x - farX, y - vpY) || 1;
    const onRoadFade = overRoad ? 0.28 : 1;   // la poussière rase encore le bitume, en très discret
    const alpha = Math.min(0.55, (0.06 + zz * 0.34 + accelBoost * 0.16 + kickBoost * 0.24)
      * (sc.particle === 'dust' ? 0.5 : 1) * onRoadFade);
    visctx.strokeStyle = `rgba(${pr},${pg - Math.round(zz * 25)},${pb - Math.round(zz * 40)},${alpha})`;
    visctx.lineWidth = 0.8 + zz * 1.1;
    visctx.beginPath();
    visctx.moveTo(x, y);
    visctx.lineTo(x - (x - farX) / mag * len, y - (y - vpY) / mag * len);
    visctx.stroke();
  });

  // --- pluie battante : traits obliques poussés par le vent, sur tout l'écran -------------
  if(sc.heavyRain){
    const wind = 0.22, fall = 1.9 + (running ? speedKmh / 200 : 0);
    visctx.strokeStyle = `rgba(${sc.heavyRain},0.22)`; visctx.lineWidth = 1;
    visctx.beginPath();
    RAIN_DROPS.forEach(d => {
      d.y += dt * fall * d.s; d.x += dt * wind * d.s;
      if(d.y > 1){ d.y -= 1; d.x = Math.random(); }
      if(d.x > 1) d.x -= 1;
      const x = d.x * W, y = d.y * H, len = d.l * H * (1 + (running ? speedKmh / 260 : 0));
      visctx.moveTo(x, y); visctx.lineTo(x - wind * len * 0.5, y - len);
    });
    visctx.stroke();
  }

  // --- véhicules devant nous ------------------------------------------------------------
  // le plus loin dessiné en premier pour un recouvrement correct, et après les particules
  // pour qu'une traînée ne traverse pas une voiture qu'on est en train de doubler.
  // La perspective est celle d'une vraie caméra (tt = distance de référence / distance),
  // donc un véhicule doublé grossit vite puis sort par le bas de l'écran.
  if(running) drawTraffic(sc, { half: roadHalfAt, center: roadCenterAt, row: rowY });

  // --- halo au point de fuite (feux lointains), discret en plein jour --------------------
  const gs = sc.glowStrength;
  if(gs > 0.02){
    const glow = visctx.createRadialGradient(farX, vpY, 0, farX, vpY, W * 0.06);
    glow.addColorStop(0, `rgba(${sc.glow},${(running ? 0.5 + accelBoost * 0.3 + kickBoost * 0.4 : 0.15) * gs})`);
    glow.addColorStop(1, `rgba(${sc.glow},0)`);
    visctx.fillStyle = glow;
    visctx.fillRect(farX - W * 0.06, vpY - W * 0.06, W * 0.12, W * 0.12);
  }

  // --- vignettage : les bords s'assombrissent, comme sur toute image réelle. C'est ce qui
  // referme le cadre et empêche la chaussée de partir en aplat jusqu'aux quatre coins.
  if(!sc.pixelate) visctx.drawImage(getVignette(W, H, vpY), 0, 0);   // pas de dégradé flou sur un monde en blocs

  // --- pixellisation : dernière étape, elle s'applique à l'image finie ------------------
  if(sc.pixelate) pixelateCanvas(sc, W, H);

  // --- éclairs (orage) : un flash bref sur toute la scène --------------------------------
  if(sc.lightning){
    updateLightning(dt, W, vpY, running);
    if(sceneState.lightningFlash > 0){
      visctx.fillStyle = `rgba(210,225,245,${sceneState.lightningFlash * 0.5})`;
      visctx.fillRect(0, 0, W, H);
    }
  } else {
    sceneState.lightningFlash = 0;
  }
}
