// GT de course fermée, vue de la place du pilote. Même repère que la monoplace : l'œil à
// l'origine, la route vers -z, en mètres. Œil à ~1 m du sol, pavillon bas (12 cm au-dessus
// des yeux), capot verni avec ses ailes bombées, arceau soudé le long des montants.
import * as THREE from 'three';
import { ParametricGeometry } from 'three/addons/geometries/ParametricGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ViewFrame } from '../frame';
import type { Materials } from './materials';
import type { CockpitModel } from './model';
import { Screen } from './screen';
import { glassDirt } from './textures';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

function strut(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, mat: THREE.Material, r = 0.4) {
  const geo = new RoundedBoxGeometry(w, h, a.distanceTo(b), 3, Math.min(w, h) * r);
  const s = mesh(geo, mat);
  s.position.copy(a).add(b).multiplyScalar(0.5);
  s.lookAt(b);
  return s;
}

/** Capot : bombé au centre, ailes relevées au-dessus des roues, qui plonge vers l'avant. */
function hoodGeometry() {
  return new ParametricGeometry((u, v, t) => {
    const x = (u - 0.5) * 1.95;
    const z = lerp(-0.92, -2.55, v);
    const ax = Math.abs(x);
    const crown = 0.035 * (1 - Math.pow(x / 0.98, 2));
    const fender = 0.085 * Math.exp(-Math.pow((ax - 0.74) / 0.13, 2)) * (0.6 + 0.4 * Math.sin(Math.min(1, v * 1.3) * Math.PI * 0.9));
    const edge = ax > 0.9 ? -Math.pow((ax - 0.9) / 0.08, 2) * 0.12 : 0;
    const nose = -0.11 * v * v;
    t.set(x, -0.34 - 0.06 * v + crown + fender + edge + nose, z);
  }, 80, 60);
}

/** Planche de bord : dessus presque plat sous le pare-brise, qui s'enroule vers le bas. */
function dashGeometry() {
  return new ParametricGeometry((u, v, t) => {
    const x = (u - 0.5) * 1.75;
    let y: number, z: number;
    if (v < 0.65) {
      const k = v / 0.65;
      z = lerp(-0.94, -0.6, k);
      y = -0.275 - 0.015 * k * k - 0.02 * Math.pow(x / 0.88, 2);
    } else {
      const k = (v - 0.65) / 0.35, a = k * Math.PI * 0.55;
      z = -0.6 + Math.sin(a) * 0.06;
      y = -0.29 - (1 - Math.cos(a)) * 0.07 - k * 0.22 - 0.02 * Math.pow(x / 0.88, 2);
    }
    t.set(x, y, z);
  }, 60, 40);
}

function quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
  // a bas gauche, b bas droite, c haut droite, d haut gauche
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a.toArray(), ...b.toArray(), ...c.toArray(), ...d.toArray()], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

function steeringWheel(m: Materials) {
  const g = new THREE.Group();
  const R = 0.17;
  g.add(mesh(new THREE.TorusGeometry(R, 0.018, 20, 120), m.suede(18, 1)));
  // repère de point milieu, en haut
  const mark = mesh(new THREE.TorusGeometry(R, 0.0185, 20, 16, 0.2), m.matte('#f2c230'));
  mark.rotation.z = Math.PI / 2 - 0.1;
  g.add(mark);
  // branches et moyeu
  const spokeMat = m.carbonFine(8, 8);
  g.add(strut(new THREE.Vector3(-0.055, 0, -0.005), new THREE.Vector3(-R, -0.01, 0), 0.05, 0.016, spokeMat));
  g.add(strut(new THREE.Vector3(0.055, 0, -0.005), new THREE.Vector3(R, -0.01, 0), 0.05, 0.016, spokeMat));
  g.add(strut(new THREE.Vector3(0, -0.04, -0.005), new THREE.Vector3(0, -R, 0), 0.05, 0.016, spokeMat));
  const hub = mesh(new RoundedBoxGeometry(0.15, 0.1, 0.03, 4, 0.014), m.carbonFine(14, 10));
  hub.position.z = -0.006; g.add(hub);
  const btn: [number, number, string][] = [[-0.05, 0.022, '#d8342f'], [-0.05, -0.012, '#2fb5c8'], [0.05, 0.022, '#f2c230'], [0.05, -0.012, '#e8e2d2'],
    [-0.022, -0.035, '#3a3f46'], [0.022, -0.035, '#3a3f46']];
  for (const [x, y, c] of btn) {
    const b = mesh(new THREE.CylinderGeometry(0.0085, 0.0095, 0.008, 20), m.paint(c, 0.1));
    b.rotation.x = Math.PI / 2; b.position.set(x, y, 0.014); g.add(b);
  }
  const nitro = new THREE.Mesh(new RoundedBoxGeometry(0.042, 0.016, 0.008, 2, 0.003), new THREE.MeshStandardMaterial({ color: '#111', emissive: '#2ecc71', emissiveIntensity: 1.5 }));
  nitro.position.set(0, 0.02, 0.012); g.add(nitro);
  // palettes de vitesse derrière la jante
  for (const sd of [-1, 1]) {
    const pad = strut(new THREE.Vector3(sd * 0.07, 0.02, -0.03), new THREE.Vector3(sd * 0.2, 0.04, -0.03), 0.06, 0.006, m.carbonFine(6, 6), 0.3);
    g.add(pad);
  }
  return { group: g, nitro };
}

export function buildGT(m: Materials): CockpitModel {
  const root = new THREE.Group();

  // capot et ailes
  const hoodPaint = m.livery('#20242b', '#ff8c3c');
  hoodPaint.side = THREE.DoubleSide;
  root.add(mesh(hoodGeometry(), hoodPaint));
  // planche de bord
  // planche : flocage noir anti-reflet, comme sur les voitures de course
  const dashMat = m.suede(16, 6);
  dashMat.color.set('#3c3c3c');
  dashMat.side = THREE.DoubleSide;
  root.add(mesh(dashGeometry(), dashMat));
  // sous la planche : la console et le pédalier, dans l'ombre ; et les portières en carbone.
  // Sans eux on verrait la route à travers le plancher.
  const lower = mesh(new THREE.PlaneGeometry(2, 1.1), m.matte('#08090a'));
  lower.position.set(0, -0.84, -0.7); root.add(lower);
  for (const sd of [-1, 1]) {
    const door = mesh(new THREE.PlaneGeometry(1.6, 1.0), m.carbonFine(14, 9));
    door.rotation.y = -sd * Math.PI / 2;
    door.position.set(sd * 0.8, -0.75, -0.2); root.add(door);
    const sill = mesh(new RoundedBoxGeometry(0.12, 0.06, 1.6, 3, 0.025), m.suede(2, 10));
    sill.position.set(sd * 0.77, -0.27, -0.2); root.add(sill);
  }
  // casquette du tableau : demi-coque au-dessus de l'écran
  const hoodShell = new THREE.CylinderGeometry(0.2, 0.2, 0.2, 40, 1, true, -Math.PI / 2, Math.PI);
  hoodShell.rotateX(Math.PI / 2);
  const binnacle = mesh(hoodShell, m.suede(4, 2));
  (binnacle.material as THREE.Material).side = THREE.DoubleSide;
  binnacle.scale.set(1, 0.28, 1);
  binnacle.position.set(0, -0.215, -0.7);
  root.add(binnacle);
  // tableau numérique
  const screen = new Screen(480, 200, 'gt');
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.125), new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false }));
  disp.position.set(0, -0.222, -0.654); disp.rotation.x = -0.32;
  root.add(disp);
  const frame = mesh(new RoundedBoxGeometry(0.32, 0.14, 0.02, 3, 0.008), m.matte('#060708'));
  frame.position.set(0, -0.224, -0.676); frame.rotation.x = -0.32;
  root.add(frame);

  // pare-brise : verre réfléchissant, bande teintée en haut, poussière en bas
  const ws = quad(new THREE.Vector3(-0.76, -0.275, -0.95), new THREE.Vector3(0.76, -0.275, -0.95),
    new THREE.Vector3(0.63, 0.125, -0.55), new THREE.Vector3(-0.63, 0.125, -0.55));
  const glass = new THREE.Mesh(ws, new THREE.MeshPhysicalMaterial({ color: '#9fb4c8', transparent: true, opacity: 0.07, roughness: 0.03, metalness: 0, envMapIntensity: 1.4, depthWrite: false }));
  root.add(glass);
  const dirt = new THREE.Mesh(ws, new THREE.MeshBasicMaterial({ map: glassDirt().map, transparent: true, opacity: 0.5, depthWrite: false }));
  root.add(dirt);
  const bandC = document.createElement('canvas'); bandC.width = 4; bandC.height = 64;
  const bg = bandC.getContext('2d')!, grd = bg.createLinearGradient(0, 0, 0, 64);
  grd.addColorStop(0, 'rgba(10,16,24,.75)'); grd.addColorStop(1, 'rgba(10,16,24,0)');
  bg.fillStyle = grd; bg.fillRect(0, 0, 4, 64);
  const bandTex = new THREE.CanvasTexture(bandC); bandTex.colorSpace = THREE.SRGBColorSpace;
  const band = new THREE.Mesh(quad(new THREE.Vector3(-0.66, 0.05, -0.63), new THREE.Vector3(0.66, 0.05, -0.63),
    new THREE.Vector3(0.63, 0.124, -0.552), new THREE.Vector3(-0.63, 0.124, -0.552)),
  new THREE.MeshBasicMaterial({ map: bandTex, transparent: true, depthWrite: false }));
  band.renderOrder = 2;
  root.add(band);
  // fente de désembuage au pied du pare-brise
  const vent = mesh(new RoundedBoxGeometry(1.1, 0.004, 0.03, 2, 0.0015), m.matte('#020203'), false, false);
  vent.position.set(0, -0.2735, -0.9); root.add(vent);

  // montants, pavillon
  const sue = m.suede(2, 8);
  for (const sd of [-1, 1]) {
    root.add(strut(new THREE.Vector3(sd * 0.8, -0.27, -0.97), new THREE.Vector3(sd * 0.67, 0.14, -0.53), 0.13, 0.07, sue, 0.45));
  }
  const roof = mesh(new RoundedBoxGeometry(1.6, 0.06, 1.3, 3, 0.025), m.suede(10, 8));
  roof.position.set(0, 0.155, 0.08); root.add(roof);
  const header = mesh(new RoundedBoxGeometry(1.4, 0.05, 0.08, 3, 0.02), sue);
  header.position.set(0, 0.135, -0.54); root.add(header);

  // arceau : arceau avant le long des montants, barre haute, barres de portière
  const cage = m.satin('#7c838c');
  const tube = (pts: [number, number, number][], mat: THREE.Material = cage, r = 0.021) =>
    root.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1), 64, r, 14), mat));
  for (const sd of [-1, 1]) {
    tube([[sd * 0.7, -0.6, -0.8], [sd * 0.68, -0.25, -0.86], [sd * 0.62, 0.0, -0.7], [sd * 0.56, 0.1, -0.54], [sd * 0.5, 0.112, -0.5]]);
    tube([[sd * 0.74, -0.18, -0.78], [sd * 0.76, -0.3, -0.2], [sd * 0.76, -0.45, 0.4]]);
    // gousset soudé au coin
    root.add(strut(new THREE.Vector3(sd * 0.58, 0.09, -0.6), new THREE.Vector3(sd * 0.44, 0.11, -0.5), 0.03, 0.008, cage));
  }
  tube([[-0.5, 0.112, -0.5], [0.5, 0.112, -0.5]], cage, 0.019);

  // rétroviseur intérieur
  const mirrorG = new THREE.Group();
  mirrorG.add(mesh(new RoundedBoxGeometry(0.26, 0.065, 0.03, 4, 0.025), m.matte('#0c0d0f')));
  const mirrorFace = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.05, 0.005, 2, 0.02), m.mirror);
  mirrorFace.position.z = 0.016; mirrorG.add(mirrorFace);
  mirrorG.position.set(0, 0.065, -0.56); mirrorG.rotation.x = -0.12;
  root.add(mirrorG);
  root.add(strut(new THREE.Vector3(0, 0.09, -0.565), new THREE.Vector3(0, 0.13, -0.56), 0.02, 0.02, m.matte('#0c0d0f')));

  // console centrale : platine d'interrupteurs
  const panel = mesh(new RoundedBoxGeometry(0.24, 0.16, 0.03, 3, 0.01), m.carbonFine(8, 6));
  panel.position.set(0.3, -0.46, -0.6); panel.rotation.x = -0.5; root.add(panel);
  const sw: string[] = ['#d8342f', '#3a3f46', '#3a3f46', '#f2c230', '#3a3f46', '#2fb5c8'];
  sw.forEach((c, i) => {
    const s = mesh(new RoundedBoxGeometry(0.03, 0.022, 0.018, 2, 0.005), m.paint(c, 0.1));
    s.position.set(0.3 + ((i % 3) - 1) * 0.06, -0.46 + (i < 3 ? 0.03 : -0.025), -0.585);
    s.rotation.x = -0.5; root.add(s);
  });

  // volant
  const wheel = steeringWheel(m);
  const tilt = new THREE.Group();
  tilt.position.set(0, -0.415, -0.43);
  tilt.rotation.x = -0.38;
  tilt.add(wheel.group);
  root.add(tilt);
  // colonne de direction

  return {
    root,
    fov: { landscape: 58, portrait: 80 },
    update(f: ViewFrame) {
      wheel.group.rotation.z = -f.curve * 0.6;
      screen.update(f);
      (wheel.nitro.material as THREE.MeshStandardMaterial).emissive.set(f.nitro === 'active' ? '#8b6bff' : f.nitro === 'ready' ? '#2ecc71' : '#4a1414');
    },
  };
}
