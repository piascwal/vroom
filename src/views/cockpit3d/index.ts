// Habitacles en 3D : une scène WebGL transparente posée sur la route dessinée en 2D.
// Chargé à la demande (import dynamique) la première fois qu'on passe sur une vue habitacle :
// three.js ne pèse rien pour qui reste sur les compteurs.
//
// L'éclairage suit le paysage en cours : la couleur et la clarté du ciel donnent la lumière
// ambiante, le reflet dans les vernis et la force du soleil ; la nuit, il ne reste que la
// lueur des écrans. Les éclairs de l'orage passent aussi dans l'habitacle.
import * as THREE from 'three';
import { cameraState, sceneState } from '../../cockpit/state';
import { focalPx } from '../../render/camera';
import { SCENES } from '../../render/scenes';
import type { ViewFrame } from '../frame';
import { type Materials, makeMaterials } from './materials';
import type { CockpitModel } from './model';
import { buildF1 } from './f1';
import { buildGT } from './gt';

export type CockpitKind = 'f1' | 'gt';

let renderer: THREE.WebGLRenderer;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let hemi: THREE.HemisphereLight;
let sun: THREE.DirectionalLight;
let pmrem: THREE.PMREMGenerator;
let envRT: THREE.WebGLRenderTarget | null = null;

/** Ciel de reflet : une sphère dégradée aux couleurs du paysage (ciel, horizon, sol), plus
 *  un soleil le jour. Les vernis, le carbone et les rétroviseurs reflètent ainsi le bon ciel :
 *  bleu au désert, orangé au couchant, presque noir la nuit. */
function skyEnvironment(sky: string[], ground: string, day: number) {
  const env = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 48, 24);
  const pos = geo.attributes.position;
  const cols: number[] = [];
  const stops = sky.map((c) => new THREE.Color(c));
  const g = new THREE.Color(ground).multiplyScalar(0.7);
  const c = new THREE.Color();
  for (let k = 0; k < pos.count; k++) {
    const y = pos.getY(k) / 10;
    if (y >= 0) {
      // y = 0 : dernière couleur (horizon) ; y = 1 : première (zénith)
      const t = (1 - Math.sqrt(y)) * (stops.length - 1);
      const a = Math.floor(t), b = Math.min(stops.length - 1, a + 1);
      c.copy(stops[a]).lerp(stops[b], t - a);
    } else c.copy(g).lerp(stops[stops.length - 1], Math.max(0, 1 + y * 6) * 0.5);
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  if (day > 0.3) {
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6e0').multiplyScalar(6 * day) }));
    sunDisc.position.set(-4, 6.5, -5);
    env.add(sunDisc);
  }
  envRT?.dispose();
  envRT = pmrem.fromScene(env, 0.02);
  scene.environment = envRT.texture;
  geo.dispose();
}
const models: Partial<Record<CockpitKind, CockpitModel>> = {};
let current: CockpitKind | null = null;
let litFor = '';
let size = '';

/** Crée la toile et le moteur de rendu. Lève une erreur si WebGL n'est pas disponible. */
export function init(canvas: HTMLCanvasElement) {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  scene = new THREE.Scene();
  pmrem = new THREE.PMREMGenerator(renderer);

  camera = new THREE.PerspectiveCamera(58, 1, 0.02, 60);
  hemi = new THREE.HemisphereLight('#ffffff', '#222222', 1);
  scene.add(hemi);
  sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.position.set(-1.6, 3.2, -2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -1.6; sun.shadow.camera.right = 1.6;
  sun.shadow.camera.top = 1.6; sun.shadow.camera.bottom = -1.6;
  sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 8;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.01;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
}

function hexRGB(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}
const lum = ([r, g, b]: [number, number, number]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Lumière tirée du paysage : ciel en haut, sol en bas, clarté générale selon l'horizon. */
function lightFromScene() {
  const key = sceneState.currentSceneKey;
  if (key === litFor) return;
  litFor = key;
  const sc = (SCENES as Record<string, { sky: string[]; ground: string | null; sun?: unknown }>)[key] ?? SCENES.nuit;
  const top = hexRGB(sc.sky[Math.max(0, sc.sky.length - 2)]);
  const horizon = hexRGB(sc.sky[sc.sky.length - 1]);
  const day = Math.max(0, Math.min(1, (lum(horizon) - 0.12) / 0.6));
  skyEnvironment(sc.sky, sc.ground ?? '#050608', day);
  hemi.color.setRGB(...top).lerp(new THREE.Color('#ffffff'), 0.6);
  hemi.groundColor.set(sc.ground ?? '#050608').multiplyScalar(0.6);
  hemi.intensity = 0.3 + 1.05 * day;
  sun.color.setRGB(...horizon).lerp(new THREE.Color('#ffffff'), 0.6);
  sun.intensity = 0.15 + 1.9 * day;
  scene.environmentIntensity = 0.6 + 0.4 * day;
  const mats = materials();
  mats.mirror.emissive.setRGB(...horizon).lerp(new THREE.Color('#ffffff'), 0.3);
  mats.mirror.emissiveIntensity = 0.12 + 0.6 * day;
}

let mats: Materials | null = null;
const materials = () => mats ?? (mats = makeMaterials());

function build(kind: CockpitKind): CockpitModel {
  const m = materials();
  const model = kind === 'f1' ? buildF1(m) : buildGT(m);
  model.root.visible = false;
  scene.add(model.root);
  litFor = '';
  return model;
}

/** Dessine l'habitacle demandé, au format de la fenêtre. */
export function render(kind: CockpitKind, f: ViewFrame, w: number, h: number) {
  const key = `${w}x${h}`;
  if (key !== size) {
    size = key;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
  }
  const model = models[kind] ?? (models[kind] = build(kind));
  if (current !== kind) {
    for (const k of Object.keys(models) as CockpitKind[]) models[k]!.root.visible = k === kind;
    current = kind;
  }
  lightFromScene();

  // Même caméra que la route 2D : même focale (fraction de la largeur d'écran), même
  // horizon, et l'œil à la hauteur de la vue (cameraState.eyeHeight). La voiture 3D est
  // ainsi posée sur la route dessinée, à la bonne échelle, au lieu de flotter au-dessus.
  const focal = focalPx(w, h);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((h / 2) / focal));
  const pitch = -Math.atan((h / 2 - cameraState.horizonFrac * h) / focal);
  // vibrations : plus fortes avec la vitesse et le régime
  const amp = f.running ? 0.0012 + Math.min(1, f.speed / 250) * 0.003 + Math.min(1, f.rpm / f.maxRPM) * 0.0008 : 0;
  camera.position.set(Math.sin(f.t * 47) * amp * 0.6, Math.sin(f.t * 61 + 1) * amp, 0);
  camera.rotation.set(pitch + Math.sin(f.t * 37 + 2) * amp * 0.5, 0, Math.sin(f.t * 29) * amp * 0.4, 'YXZ');
  camera.updateProjectionMatrix();

  // éclair d'orage, pétarade : une bouffée de lumière
  const flash = sceneState.lightningFlash || 0;
  hemi.intensity += flash * 2.5;
  model.update(f);
  renderer.render(scene, camera);
  hemi.intensity -= flash * 2.5;
}
