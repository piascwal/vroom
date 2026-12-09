// Monoplace vue de la place du pilote. Repère : l'œil du pilote à l'origine, x vers la droite,
// y vers le haut, la route vers -z ; unités en mètres. Les cotes suivent à peu près une F1
// actuelle : œil à ~0,7 m du sol, roues avant de 72 cm à 1,9 m devant, halo devant les yeux.
import * as THREE from 'three';
import { ParametricGeometry } from 'three/addons/geometries/ParametricGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ViewFrame } from '../frame';
import type { Materials } from './materials';
import { Screen } from './screen';
import { tyreSidewall } from './textures';
import type { CockpitModel } from './model';

const GROUND = -0.72;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

/** Coque : le dessus du châssis devant le pilote, qui devient le nez. u en travers, v vers l'avant. */
function chassisGeometry() {
  return new ParametricGeometry((u, v, target) => {
    const z = lerp(-0.34, -3.7, v);
    const w = lerp(0.30, 0.085, smooth(Math.min(1, v * 1.15)));
    const top = -0.27 - 0.36 * Math.pow(v, 1.25);
    const crown = 0.05 * (w / 0.3);
    const s = (u - 0.5) * 2.5;                       // -1,25 … 1,25
    const a = Math.abs(s);
    let x: number, y: number;
    if (a <= 1) { x = s * w; y = top - crown * s * s; }
    else {
      // flancs : arrondi puis chute verticale
      const k = (a - 1) / 0.25;
      x = Math.sign(s) * w * (1 + 0.08 * Math.sin(k * Math.PI / 2));
      y = top - crown - k * k * 0.32;
    }
    target.set(x, y, z);
  }, 64, 120);
}

/** Ponton : dessus bombé qui tombe vers l'extérieur, avec la bouche d'entrée d'air devant. */
function sidepodGeometry(side: number) {
  return new ParametricGeometry((u, v, target) => {
    const z = lerp(0.3, -1.25, v);
    const front = smooth(Math.max(0, (v - 0.75) / 0.25));   // l'avant s'arrondit vers le bas
    const x0 = 0.33, x1 = lerp(0.95, 0.78, v);
    const x = side * lerp(x0, x1, u);
    const y = -0.34 - 0.18 * u * u - 0.22 * front * front - 0.03 * v;
    target.set(x, y, z);
  }, 24, 40);
}

function wheel(m: Materials) {
  const g = new THREE.Group();
  const r = 0.36, wdt = 0.37;
  const tyre = new THREE.CylinderGeometry(r, r, wdt, 64, 1, false);
  tyre.rotateZ(Math.PI / 2);
  const side = tyreSidewall('#f2c230');
  const sideMat = new THREE.MeshStandardMaterial({ map: side.map, roughness: 0.85 });
  g.add(mesh(tyre, [m.tread(), sideMat, sideMat]));
  // jante et cache-moyeu, en retrait
  const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, wdt * 1.01, 48, 1, true);
  rim.rotateZ(Math.PI / 2);
  const rimMesh = mesh(rim, m.satin('#1b1d21'));
  g.add(rimMesh);
  const cover = new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.01, 48);
  cover.rotateZ(Math.PI / 2);
  for (const sd of [-1, 1]) {
    const c = mesh(cover, m.carbon); c.position.x = sd * wdt * 0.48; g.add(c);
    // repères sur le cache, pour voir tourner la roue
    for (let k = 0; k < 5; k++) {
      const mark = mesh(new THREE.BoxGeometry(0.012, 0.09, 0.03), m.glow('#ff8c3c', 0.4));
      const a = (k / 5) * Math.PI * 2;
      mark.position.set(sd * wdt * 0.49, Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
      mark.rotation.x = -a;
      g.add(mark);
    }
  }
  return g;
}

/** Tube profilé entre deux points (bras de suspension, rétroviseur…). */
function strut(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, mat: THREE.Material) {
  const len = a.distanceTo(b);
  const geo = new RoundedBoxGeometry(w, h, len, 2, Math.min(w, h) * 0.45);
  const s = mesh(geo, mat);
  s.position.copy(a).add(b).multiplyScalar(0.5);
  s.lookAt(b);
  return s;
}

function steeringWheel(m: Materials, screen: Screen) {
  const g = new THREE.Group();
  // plateau : un contour en papillon, extrudé avec chanfreins
  const s = new THREE.Shape();
  const W = 0.112, Ht = 0.07, Hb = 0.062;
  s.moveTo(-W, Ht * 0.6);
  s.quadraticCurveTo(0, Ht * 1.25, W, Ht * 0.6);
  s.lineTo(W * 1.08, -Hb * 0.5);
  s.quadraticCurveTo(W * 0.9, -Hb * 1.1, W * 0.45, -Hb);
  s.quadraticCurveTo(0, -Hb * 0.7, -W * 0.45, -Hb);
  s.quadraticCurveTo(-W * 0.9, -Hb * 1.1, -W * 1.08, -Hb * 0.5);
  s.closePath();
  const body = new THREE.ExtrudeGeometry(s, { depth: 0.028, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: 4, curveSegments: 24 });
  g.add(mesh(body, m.carbonFine(40, 40)));
  const front = 0.028 + 0.007;
  // poignées caoutchoutées
  for (const sd of [-1, 1]) {
    const grip = mesh(new THREE.CapsuleGeometry(0.031, 0.085, 8, 20), m.grip(2, 4));
    grip.position.set(sd * W * 1.17, -0.004, 0.012);
    grip.rotation.z = sd * 0.12;
    g.add(grip);
    // palettes derrière
    const pad = mesh(new RoundedBoxGeometry(0.07, 0.09, 0.006, 2, 0.003), m.carbonFine(10, 10));
    pad.position.set(sd * 0.08, 0.0, -0.025);
    g.add(pad);
  }
  // écran
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.088, 0.05), new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false }));
  scr.position.set(0, 0.012, front + 0.0035);
  g.add(scr);
  const bezel = mesh(new RoundedBoxGeometry(0.098, 0.06, 0.004, 2, 0.002), m.matte('#050506'));
  bezel.position.set(0, 0.012, front - 0.0005);
  g.add(bezel);
  // témoins de passage en haut
  const leds: THREE.Mesh[] = [];
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    const col = i < 5 ? '#55e070' : i < 10 ? '#ff3b3b' : '#4f86ff';
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 12, 8), new THREE.MeshStandardMaterial({ color: '#0d0e10', emissive: col, emissiveIntensity: 0, roughness: 0.2 }));
    led.position.set(lerp(-0.07, 0.07, t), 0.054 + 0.006 * (1 - Math.pow((t - 0.5) * 2, 2)), front + 0.002);
    leds.push(led); g.add(led);
  }
  // boutons et molettes
  const btn: [number, number, string][] = [[-0.07, -0.006, '#d8342f'], [-0.062, -0.03, '#f2c230'], [-0.083, -0.045, '#2fb5c8'],
    [0.07, -0.006, '#14a06a'], [0.062, -0.03, '#e8e2d2'], [0.083, -0.045, '#7a5ac9']];
  for (const [x, y, c] of btn) {
    const b = mesh(new THREE.CylinderGeometry(0.0065, 0.0072, 0.006, 20), m.paint(c, 0.1));
    b.rotation.x = Math.PI / 2; b.position.set(x, y, front + 0.003); g.add(b);
  }
  for (const sd of [-1, 1]) {
    const knob = mesh(new THREE.CylinderGeometry(0.0095, 0.0105, 0.012, 24), m.satin('#9aa3ad'));
    knob.rotation.x = Math.PI / 2; knob.position.set(sd * 0.026, -0.036, front + 0.006); g.add(knob);
  }
  const nitro = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.01, 0.006, 2, 0.002), new THREE.MeshStandardMaterial({ color: '#111', emissive: '#2ecc71', emissiveIntensity: 1.5 }));
  nitro.position.set(0, -0.05, front + 0.002); g.add(nitro);
  return { group: g, leds, nitro };
}

export function buildF1(m: Materials): CockpitModel {
  const root = new THREE.Group();
  const paint = m.livery('#101216', '#ff8c3c');
  paint.side = THREE.DoubleSide;

  // châssis et nez
  root.add(mesh(chassisGeometry(), paint));
  // bords du cockpit : boudins rembourrés de part et d'autre, appuie-tête latéraux
  for (const sd of [-1, 1]) {
    const pad = mesh(new RoundedBoxGeometry(0.11, 0.2, 0.62, 4, 0.045), m.suede(3, 6));
    pad.position.set(sd * 0.33, -0.2, 0.0); pad.rotation.y = sd * -0.04;
    root.add(pad);
    const lip = mesh(new RoundedBoxGeometry(0.045, 0.04, 0.6, 3, 0.018), m.carbon);
    lip.position.set(sd * 0.3, -0.285, -0.48); lip.rotation.y = sd * 0.12;
    root.add(lip);
    root.add(mesh(sidepodGeometry(sd), paint));
    // bouche d'entrée d'air : un creux noir à l'avant du ponton
    const inlet = mesh(new RoundedBoxGeometry(0.42, 0.12, 0.05, 3, 0.03), m.matte('#020203'));
    inlet.position.set(sd * 0.6, -0.68, -1.27); root.add(inlet);
  }

  // roues avant, et suspension
  const wheels: THREE.Group[] = [];
  for (const sd of [-1, 1]) {
    const wg = wheel(m);
    wg.position.set(sd * 0.76, GROUND + 0.36, -2.1);
    root.add(wg); wheels.push(wg);
    const hub = new THREE.Vector3(sd * 0.56, GROUND + 0.38, -2.1);
    root.add(strut(new THREE.Vector3(sd * 0.1, -0.56, -1.9), hub.clone().add(new THREE.Vector3(0, 0.07, 0.04)), 0.07, 0.022, m.carbon));
    root.add(strut(new THREE.Vector3(sd * 0.09, -0.62, -2.4), hub.clone().add(new THREE.Vector3(0, 0.07, -0.04)), 0.07, 0.022, m.carbon));
    root.add(strut(new THREE.Vector3(sd * 0.09, -0.68, -1.75), hub.clone().add(new THREE.Vector3(0, -0.1, 0)), 0.065, 0.02, m.carbon));
    // rétroviseur sur le ponton
    const mirrorG = new THREE.Group();
    const housing = mesh(new RoundedBoxGeometry(0.2, 0.075, 0.06, 4, 0.03), paint);
    mirrorG.add(housing);
    const glass = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.058, 0.01, 2, 0.008), m.mirror);
    glass.position.z = 0.027; mirrorG.add(glass);
    mirrorG.position.set(sd * 0.55, -0.27, -0.95);
    mirrorG.rotation.y = sd * -0.18;
    root.add(mirrorG);
    root.add(strut(new THREE.Vector3(sd * 0.52, -0.3, -0.95), new THREE.Vector3(sd * 0.5, -0.43, -0.85), 0.02, 0.05, m.carbon));
  }

  // halo : colonne centrale puis l'arceau au-dessus de la tête
  const haloMat = m.satin('#1a1c20');
  const pillar = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.36, -0.95), new THREE.Vector3(0, -0.2, -0.82),
    new THREE.Vector3(0, 0.01, -0.62), new THREE.Vector3(0, 0.1, -0.45),
  ]);
  const pillarMesh = mesh(new THREE.TubeGeometry(pillar, 40, 0.02, 16), haloMat);
  pillarMesh.scale.x = 1.5;
  root.add(pillarMesh);
  const ring: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ring.push(new THREE.Vector3(Math.sin(a) * 0.37, 0.11 - 0.03 * Math.max(0, Math.cos(a + Math.PI)), -Math.cos(a) * 0.47 + 0.02));
  }
  root.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 120, 0.021, 16, true), haloMat));
  // pieds arrière du halo, de chaque côté
  for (const sd of [-1, 1]) root.add(strut(new THREE.Vector3(sd * 0.37, 0.07, 0.05), new THREE.Vector3(sd * 0.36, -0.25, 0.3), 0.05, 0.05, haloMat));

  // volant
  const screen = new Screen(320, 180, 'f1');
  const sw = steeringWheel(m, screen);
  const tilt = new THREE.Group();
  tilt.position.set(0, -0.255, -0.4);
  tilt.rotation.x = -0.3;
  tilt.add(sw.group);
  root.add(tilt);

  let spin = 0;
  return {
    root,
    fov: { landscape: 58, portrait: 80 },
    update(f: ViewFrame) {
      sw.group.rotation.z = -f.curve * 0.55;
      spin -= (f.speed / 3.6) / 0.36 * f.dt;
      for (const w of wheels) w.rotation.x = spin;
      screen.update(f);
      const span = f.redline - f.idleRPM;
      const lit = Math.round(Math.max(0, Math.min(1, (f.rpm - (f.idleRPM + span * 0.55)) / (span * 0.45))) * sw.leds.length);
      const blink = f.rpm >= f.redline - 120 && Math.floor(f.t * 12) % 2 === 0;
      sw.leds.forEach((l, i) => { (l.material as THREE.MeshStandardMaterial).emissiveIntensity = f.running && i < lit && !blink ? 4 : 0; });
      const nm = sw.nitro.material as THREE.MeshStandardMaterial;
      nm.emissive.set(f.nitro === 'active' ? '#8b6bff' : f.nitro === 'ready' ? '#2ecc71' : '#4a1414');
    },
  };
}
