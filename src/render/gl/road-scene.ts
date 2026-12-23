// Un paysage en 3D (WebGL2) : ciel, horizon, relief, plantes, objets, route.
//
// L'horizon est une image panoramique calculée d'avance (tools/paysages/), placée au cap de la
// voiture. Tout le reste est de la géométrie, éclairée par un seul soleil, fixe dans le monde :
// quand on tourne, la lumière et les ombres tournent avec le paysage. Ce qui distingue une scène
// d'une autre tient dans sa `SceneSpec` (dossier scenes/).
import { bindFloats, makeProgram, mipmapped, staticBuffer, type GL, type Program } from './gl-utils';
import { fbm2, hash2 } from './noise';
import { PLANT_FLOATS } from './plants';
import * as S from './shaders';

/** Longueur d'une tranche de décor, en mètres de route. */
export const CHUNK = 64;

export interface PlantSpot { lat: number; y: number; s: number; h: number; variant: number; mirror: number; tone: number }
export interface SolidSpot { lat: number; y: number; s: number; size: number; yaw: number; tag?: number }

/** Point lumineux : rayon en mètres, couleur, distance (m) à laquelle son éclat a diminué de moitié. */
export interface GlowSpot { lat: number; y: number; s: number; size: number; tint: [number, number, number]; half: number }

export interface SceneSpec {
  look: S.Look;
  /** Azimut (0 : droit devant au départ) et hauteur, en radians. Le panorama doit avoir le même soleil. */
  sun: { az: number; el: number };
  /** Vitesse (1/s) à laquelle le paysage revient face à la voiture après un virage ; 0 : jamais. */
  follow?: number;
  /** Image de 360°, transparente au-dessus de l'horizon, et sa hauteur angulaire en radians. Hauteur 0 : `look` lit l'image lui-même. */
  panorama?: { url: string; height: number };
  /** Hauteur du sol, et couverture végétale 0..1 (sous-bois, champs… selon le shader de sol) ; sans elles, la route flotte dans le vide. */
  ground?(lat: number, s: number): number;
  cover?(lat: number, s: number): number;
  /**
   * Terrain fait de facettes, tranche par tranche (position en mètres depuis le début de la tranche,
   * normale) ; il a les matières de `look.solid`, avec `uKind` à -1 et le numéro de tranche pour `vTag`.
   */
  terrain?(chunk: number): Float32Array;
  /** Variétés de plantes : géométrie (voir plants.ts) et demi-largeur en fraction de la hauteur. */
  plants: { geometry: Float32Array; half: number }[];
  plantsOf(chunk: number): PlantSpot[];
  /** Texture commune aux feuillages, lue par `look.leaf` ; inutile sans plantes. */
  leafTexture?(): HTMLCanvasElement;
  /**
   * Objets pleins ; `uKind` vaut leur rang dans le shader. `behind` : encore dessinés à cette distance derrière la voiture ;
   * `spin` : tournent sur eux-mêmes, au plus à cette vitesse (rad/s) ; `swim` : nagent en rond (voir `uSwim` dans shaders.ts) ; `thin` : fils, jamais plus fins que ce nombre de pixels de part et d'autre de leur axe.
   */
  solids: { mesh: Float32Array; range: number; shadow?: boolean; behind?: number; thin?: number; spin?: number; swim?: [radius: number, turn: number, wag: number, flap: number]; spotsOf(chunk: number): SolidSpot[] }[];
  /** Herbes du premier plan : une même touffe répétée, qui s'efface à `range` mètres. */
  grass?: { geometry: Float32Array; range: number; spotsOf(chunk: number): PlantSpot[] };
  /** Catadioptres et lampes. */
  glows?: { range: number; spotsOf(chunk: number): GlowSpot[] };
  /**
   * Boîte couverte par la carte d'ombres, vue du soleil : demi-largeur, demi-profondeur le long
   * des rayons, demi-hauteur `rise` (par défaut `half` ; bien moindre sous un soleil rasant) et
   * distance de son centre devant la voiture.
   */
  shadow: { half: number; depth: number; rise?: number; ahead?: number };
  particles: { count: number; tint: [number, number, number]; fall: number };
  /** Pluie battante : nombre de gouttes autour de la voiture. */
  rain?: { count: number; tint: [number, number, number] };
  /** Contour dessiné autour des objets : épaisseur en fraction de leur taille, plafond en pixels (voir `uOutline`). */
  outline?: [number, number];
  /** Vent : écart de la cime des arbres, en fraction de leur hauteur. */
  wind?: number;
}

const WRAP = 3072;                                // les motifs répétés le long de la route divisent tous cette longueur

const ROWS = 324, ROW_STEP = 2, BEHIND = 4;       // lignes de relief : 2 m, dont 4 derrière la voiture
const LATS = ((): Float32Array => {
  const half = [0, 4.45, 4.75, 5.1, 5.5, 6, 6.6, 7.3, 8.2, 9.2, 10.5, 12, 14, 16, 18.5, 21, 24, 27.5, 31, 35, 40, 46, 53, 61, 70, 81, 94, 110, 130, 155, 185, 220, 265, 320, 390, 480];
  return new Float32Array([...half.slice(1).reverse().map(v => -v), ...half]);
})();
const COLS = LATS.length;

const NEAR_IN = 46, NEAR_OUT = 38;                // au-delà, la géométrie d'une plante laisse place à son image
const CHUNKS_AHEAD = 10, CHUNKS_BEHIND = 1;
const SHADOW_SIZE = 2048;

/** Tout ce que la scène doit savoir d'une image à dessiner ; longueurs d'écran en pixels CSS. */
export interface View {
  width: number; height: number;
  focal: number; eye: number; horizon: number; nearDist: number;
  bend: number;            // décalage du point de fuite dans un virage
  heading: number;         // cap, en radians
  travelled: number;       // mètres
  time: number;            // secondes
  /** Éclair en cours : force 0..1, écart latéral (tangente de l'angle), numéro qui fixe son tracé. */
  flash?: [number, number, number];
}

const PLANT_LAYOUT: [number, number][] = [[0, 3], [1, 3], [2, 2], [3, 1]];

interface Mesh { vao: WebGLVertexArrayObject; instances: WebGLBuffer; count: number }
interface Layer { vao: WebGLVertexArrayObject; buffer: WebGLBuffer }
interface Chunk { index: number; plants: PlantSpot[]; solids: SolidSpot[][]; glows: GlowSpot[]; grass: number; far: Layer; near: Layer | null; terrain: Layer | null; terrainCount: number }

function blankCanvas(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1;
  return cv;
}

export class RoadScene {
  private readonly gl: GL;
  private readonly sky: Program; private readonly ground: Program | null; private readonly road: Program;
  private readonly plant: Program; private readonly far: Program; private readonly shadow: Program;
  private readonly solid: Program; private readonly solidShadow: Program; private readonly particle: Program;
  private readonly glare: Program | null;
  private readonly glow: Program | null; private readonly glowVao: WebGLVertexArrayObject; private readonly glowBuffer: WebGLBuffer;
  private readonly empty: WebGLVertexArrayObject;
  private readonly groundVao: WebGLVertexArrayObject; private readonly groundCount: number;
  private readonly heights: WebGLTexture;
  private readonly rowOf = new Int32Array(ROWS).fill(-2147483648);
  private readonly noise: WebGLTexture; private readonly leaf: WebGLTexture;
  private readonly farA: WebGLTexture; private readonly farB: WebGLTexture;
  private readonly pano: WebGLTexture; private panoFade = 0; private panoReady = false;
  private readonly shadowTex: WebGLTexture; private readonly shadowFbo: WebGLFramebuffer;
  private readonly plants: Mesh[]; private readonly solids: Mesh[];
  private readonly grassBuffer: WebGLBuffer | null; private readonly grassCount: number;
  private readonly particleVao: WebGLVertexArrayObject;
  private readonly chunks = new Map<number, Chunk>();
  private readonly rain: Program | null; private readonly rainVao: WebGLVertexArrayObject;
  private lastTime = 0; private lastTravelled = 0; private speed = 0;
  private settled: number | null = null;            // cap auquel le paysage est revenu (voir `follow`)

  constructor(gl: GL, private readonly spec: SceneSpec) {
    this.gl = gl;
    const { look } = spec, varieties = `#define VARIANTS ${Math.max(1, spec.plants.length)}\n`;
    const grid = `#define COLS ${COLS}\n#define ROWS ${ROWS}\n`;
    this.sky = makeProgram(gl, S.SKY_VS, S.skyFragment(look));
    this.ground = spec.ground ? makeProgram(gl, grid + S.GROUND_VS, S.groundFragment(look)) : null;
    this.road = makeProgram(gl, S.ROAD_VS, S.roadFragment(look));
    this.plant = makeProgram(gl, S.PLANT_VS, S.plantFragment(look));
    this.far = makeProgram(gl, varieties + S.FAR_VS, S.farFragment(look));
    this.shadow = makeProgram(gl, varieties + S.SHADOW_VS, S.SHADOW_FS);
    this.solid = makeProgram(gl, S.SOLID_VS, S.solidFragment(look));
    this.solidShadow = makeProgram(gl, S.SOLID_SHADOW_VS, S.SOLID_SHADOW_FS);
    this.particle = makeProgram(gl, S.FLAKE_VS, S.FLAKE_FS);
    this.glare = look.glare ? makeProgram(gl, S.SKY_VS, S.glareFragment(look)) : null;
    this.glow = spec.glows ? makeProgram(gl, S.GLOW_VS, S.GLOW_FS) : null;
    this.glowVao = gl.createVertexArray()!; this.glowBuffer = gl.createBuffer()!;
    gl.bindVertexArray(this.glowVao);
    bindFloats(gl, this.glowBuffer, [[0, 4], [1, 4]]);
    this.empty = gl.createVertexArray()!;

    // --- relief : un maillage fixe, dont les hauteurs sont lues dans une texture tournante
    this.groundVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.groundVao);
    const idx = new Uint16Array((COLS - 1) * (ROWS - 1) * 6);
    let k = 0;
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) {
      const a = r * COLS + c;
      idx.set([a, a + 1, a + COLS, a + 1, a + COLS + 1, a + COLS], k); k += 6;
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    this.groundCount = idx.length;
    this.heights = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.heights);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG32F, COLS, ROWS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    this.noise = this.makeNoise();
    this.leaf = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.leaf);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.premultiplied(spec.leafTexture?.() ?? blankCanvas()));
    mipmapped(gl, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE);

    // --- plantes : géométrie proche, puis leur image pour le lointain ; objets pleins ; herbes
    const mesh = (data: Float32Array, layout: [number, number][], instance: [number, number][]): Mesh => {
      const vao = gl.createVertexArray()!, instances = gl.createBuffer()!;
      gl.bindVertexArray(vao);
      bindFloats(gl, staticBuffer(gl, data), layout);
      bindFloats(gl, instances, instance, 1);
      return { vao, instances, count: data.length / layout.reduce((n, [, size]) => n + size, 0) };
    };
    this.plants = spec.plants.map(p => mesh(p.geometry, PLANT_LAYOUT, [[4, 4], [5, 3]]));
    [this.farA, this.farB] = this.bakePlants();
    this.solids = spec.solids.map(o => mesh(o.mesh, [[0, 3], [1, 3]], [[4, 4], [5, 2]]));
    this.grassBuffer = spec.grass ? staticBuffer(gl, spec.grass.geometry) : null;
    this.grassCount = spec.grass ? spec.grass.geometry.length / PLANT_FLOATS : 0;

    // --- particules
    this.particleVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.particleVao);
    bindFloats(gl, staticBuffer(gl, new Float32Array(spec.particles.count * 4).map((_, i) => hash2(i, 5, 7))), [[0, 4]]);

    this.rain = spec.rain ? makeProgram(gl, S.RAIN_VS, S.RAIN_FS) : null;
    this.rainVao = gl.createVertexArray()!;
    if (spec.rain) {
      gl.bindVertexArray(this.rainVao);
      bindFloats(gl, staticBuffer(gl, new Float32Array(spec.rain.count * 4).map((_, i) => hash2(i, 9, 7))), [[0, 4]], 1);
    }

    // --- carte d'ombres
    this.shadowTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // --- horizon : l'image arrive en différé, elle sort alors de la brume
    this.pano = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.pano);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    if (spec.panorama) void this.loadPanorama(spec.panorama.url);
  }

  private async loadPanorama(url: string): Promise<void> {
    const gl = this.gl, img = new Image();
    img.src = url;
    try { await img.decode(); } catch { return; }          // sans l'image, l'horizon reste dans la brume
    if (gl.isContextLost()) return;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    const scale = Math.min(1, max / img.width);
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
    gl.bindTexture(gl.TEXTURE_2D, this.pano);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    mipmapped(gl, gl.REPEAT, gl.CLAMP_TO_EDGE);
    this.panoReady = true;
  }

  /** Texture d'un canevas transparent, couleurs prémultipliées pour que les mip-maps ne bavent pas. */
  private premultiplied(cv: HTMLCanvasElement): ImageData {
    const im = cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = d[i + c] * d[i + 3] / 255;
    return im;
  }

  private makeNoise(): WebGLTexture {
    const gl = this.gl, N = 512, h = new Float32Array(N * N), px = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = fbm2(x / N * 6, y / N * 6, 6, 3, 6);
    let lo = 1, hi = 0;
    for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < h.length; i++) h[i] = (h[i] - lo) / (hi - lo);
    const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x, r = y * N + (x + 1) % N, d = ((y + 1) % N) * N + x;
      px[k * 4] = byte(0.5 - (h[r] - h[k]) * 11);
      px[k * 4 + 1] = byte(0.5 - (h[d] - h[k]) * 11);
      px[k * 4 + 2] = byte(h[k]);
      px[k * 4 + 3] = byte(0.35 * hash2(x, y, 90) + 0.65 * hash2(x >> 1, y >> 1, 91));
    }
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    mipmapped(gl, gl.REPEAT, gl.REPEAT);
    return tex;
  }

  /** Rend chaque variété de plante, vue de face, dans deux images : matière et normales. */
  private bakePlants(): [WebGLTexture, WebGLTexture] {
    const gl = this.gl, w = 512, h = 1024, W = w * Math.max(1, this.plants.length);
    const fbo = gl.createFramebuffer()!, depth = gl.createRenderbuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const make = (slot: number): WebGLTexture => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + slot, gl.TEXTURE_2D, t, 0);
      return t;
    };
    const a = make(0), b = make(1);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const bake = makeProgram(gl, S.BAKE_VS, S.bakeFragment(this.spec.look));
    gl.useProgram(bake.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.leaf);
    gl.uniform1i(bake.u('uLeaf'), 0);
    this.plants.forEach((f, i) => {
      gl.viewport(i * w, 0, w, h);
      gl.uniform1f(bake.u('uHalf'), this.spec.plants[i].half);
      gl.bindVertexArray(f.vao);
      gl.drawArrays(gl.TRIANGLES, 0, f.count);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const t of [a, b]) { gl.bindTexture(gl.TEXTURE_2D, t); mipmapped(gl, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE); }
    gl.deleteFramebuffer(fbo); gl.deleteRenderbuffer(depth); gl.deleteProgram(bake.program);
    return [a, b];
  }

  /** Calcule les lignes de relief entrées dans le champ depuis l'image précédente. */
  private updateGround(first: number): void {
    const gl = this.gl, line = new Float32Array(COLS * 2);
    gl.bindTexture(gl.TEXTURE_2D, this.heights);
    for (let i = first; i < first + ROWS; i++) {
      const slot = ((i % ROWS) + ROWS) % ROWS;
      if (this.rowOf[slot] === i) continue;
      this.rowOf[slot] = i;
      for (let c = 0; c < COLS; c++) {
        line[c * 2] = this.spec.ground!(LATS[c], i * ROW_STEP);
        line[c * 2 + 1] = this.spec.cover?.(LATS[c], i * ROW_STEP) ?? 0;
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, slot, COLS, 1, gl.RG, gl.FLOAT, line);
    }
  }

  private updateChunks(current: number): void {
    const gl = this.gl;
    const spare: Chunk[] = [];
    for (const [i, c] of this.chunks) if (i < current - CHUNKS_BEHIND || i > current + CHUNKS_AHEAD) { this.chunks.delete(i); spare.push(c); }
    const layer = (old: Layer | null | undefined): Layer => old ?? { vao: gl.createVertexArray()!, buffer: gl.createBuffer()! };
    for (let i = current - CHUNKS_BEHIND; i <= current + CHUNKS_AHEAD; i++) {
      if (this.chunks.has(i)) continue;
      const old = spare.pop();
      const plants = this.spec.plantsOf(i).sort((a, b) => a.s - b.s), far = layer(old?.far);
      gl.bindVertexArray(far.vao);
      bindFloats(gl, far.buffer, [[4, 4], [5, 3]], 1);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(plants.flatMap(t => [t.lat, t.y, t.s, t.h, t.variant, t.mirror, t.tone])), gl.DYNAMIC_DRAW);
      let near: Layer | null = null, grass = 0;
      if (this.spec.grass && this.grassBuffer) {
        const tufts = this.spec.grass.spotsOf(i).sort((a, b) => a.s - b.s);
        near = layer(old?.near); grass = tufts.length;
        gl.bindVertexArray(near.vao);
        bindFloats(gl, this.grassBuffer, PLANT_LAYOUT);
        bindFloats(gl, near.buffer, [[4, 4], [5, 3]], 1);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(tufts.flatMap(t => [t.lat, t.y, t.s, t.h, t.mirror, t.tone, 1])), gl.DYNAMIC_DRAW);
      }
      let terrain: Layer | null = null, terrainCount = 0;
      if (this.spec.terrain) {
        const mesh = this.spec.terrain(i);
        terrain = layer(old?.terrain); terrainCount = mesh.length / 6;
        gl.bindVertexArray(terrain.vao);
        bindFloats(gl, terrain.buffer, [[0, 3], [1, 3]]);
        gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
      }
      this.chunks.set(i, { index: i, plants, solids: this.spec.solids.map(o => o.spotsOf(i)), glows: this.spec.glows?.spotsOf(i) ?? [], far, near, grass, terrain, terrainCount });
    }
    for (const c of spare) for (const l of [c.far, c.near, c.terrain]) if (l) { gl.deleteVertexArray(l.vao); gl.deleteBuffer(l.buffer); }
  }

  /** Matrice repère voiture → carte d'ombres (0..1), calée sur ses pixels pour ne pas scintiller. */
  private shadowMatrix(sun: number[], travelled: number): Float32Array {
    const right = [sun[2], 0, -sun[0]], l = Math.hypot(right[0], right[2]); right[0] /= l; right[2] /= l;
    const up = [sun[1] * right[2], sun[2] * right[0] - sun[0] * right[2], -sun[1] * right[0]];
    const { half, depth, rise = half, ahead = half - 14 } = this.spec.shadow, centre = [0, 0, ahead];
    const row = (axis: number[], extent: number): number[] => {
      const texel = 2 * extent / SHADOW_SIZE;
      const c = axis[0] * centre[0] + axis[1] * centre[1] + axis[2] * centre[2];
      const world = c + axis[2] * (travelled % WRAP);
      const snapped = c - (world - Math.floor(world / texel) * texel);
      return [...axis.map(v => v / (2 * extent)), 0.5 - snapped / (2 * extent)];
    };
    const x = row(right, half), y = row(up, rise);
    const cz = sun[0] * centre[0] + sun[1] * centre[1] + sun[2] * centre[2];
    const z = [...sun.map(v => -v / (2 * depth)), 0.5 + cz / (2 * depth)];
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, x[3], y[3], z[3], 1]);
  }

  render(view: View, pixelWidth: number, pixelHeight: number): void {
    const gl = this.gl;
    const dt = Math.max(0, Math.min(0.1, view.time - this.lastTime)); this.lastTime = view.time;
    if (dt > 0) this.speed += (Math.max(0, Math.min(90, (view.travelled - this.lastTravelled) / dt)) - this.speed) * Math.min(1, dt * 4);
    this.lastTravelled = view.travelled;
    if (this.panoReady) this.panoFade = Math.min(1, this.panoFade + dt / 0.8);

    const { spec } = this;
    this.settled ??= spec.follow ? view.heading : 0;
    this.settled += (view.heading - this.settled) * Math.min(1, dt * (spec.follow ?? 0));
    const heading = view.heading - this.settled;
    const az = spec.sun.az - heading, ce = Math.cos(spec.sun.el);
    const sun = [Math.sin(az) * ce, Math.sin(spec.sun.el), Math.cos(az) * ce];
    const shadowMat = this.shadowMatrix(sun, view.travelled);
    const firstRow = Math.floor(view.travelled / ROW_STEP) - BEHIND, current = Math.floor(view.travelled / CHUNK);
    if (this.ground) this.updateGround(firstRow);
    this.updateChunks(current);

    const halves = new Float32Array(spec.plants.length ? spec.plants.map(p => p.half) : [0]);
    const use = (p: Program): Program => {
      gl.useProgram(p.program);
      gl.uniform4f(p.u('uCam'), view.focal, view.eye, view.horizon, view.nearDist);
      gl.uniform3f(p.u('uView'), view.width, view.height, view.bend);
      gl.uniform3f(p.u('uSun'), sun[0], sun[1], sun[2]);
      gl.uniform1f(p.u('uS'), view.travelled % WRAP);
      gl.uniformMatrix4fv(p.u('uShadowMat'), false, shadowMat);
      gl.uniform1i(p.u('uShadow'), 0); gl.uniform1i(p.u('uNoise'), 1);
      gl.uniform1fv(p.u('uHalves'), halves);
      gl.uniform1i(p.u('uPano'), 5); gl.uniform2f(p.u('uPanoState'), this.panoFade, spec.panorama?.height ?? 0);
      gl.uniform1f(p.u('uHeading'), heading); gl.uniform1f(p.u('uTime'), view.time % 3600); gl.uniform1f(p.u('uPixel'), pixel);
      gl.uniform3fv(p.u('uFlash'), view.flash ?? [0, 0, 0]); gl.uniform1f(p.u('uWind'), spec.wind ?? 0);
      return p;
    };
    const pixel = view.width / pixelWidth;
    const texture = (unit: number, tex: WebGLTexture | null): void => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
    const visible = [...this.chunks.values()].sort((a, b) => a.index - b.index);
    const zOf = (c: Chunk): number => c.index * CHUNK - view.travelled;

    // --- ombres
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    texture(0, null); texture(2, this.farA);
    const sh = use(this.shadow);
    gl.uniform1i(sh.u('uFarA'), 2);
    // les arbres au-delà de la carte comptent aussi, si leur ombre y tombe
    const reach = (spec.shadow.ahead ?? spec.shadow.half - 14) + spec.shadow.half + 20 / Math.tan(spec.sun.el);
    for (const c of visible) {
      if (zOf(c) > reach) continue;
      gl.uniform1f(sh.u('uChunkZ'), zOf(c));
      gl.bindVertexArray(c.far.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.plants.length);
    }
    const solidData = spec.solids.map((o, k) => {
      const data: number[] = [];
      for (const c of visible) for (const p of c.solids[k]) {
        const z = zOf(c) + p.s;
        if (z > -(o.behind ?? (o.shadow ? 20 : 0)) && z < o.range) data.push(p.lat, p.y, z, p.size, p.yaw, p.tag ?? 0);
      }
      const { vao, instances } = this.solids[k];
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
      return data.length / 6;
    });
    const drawSolids = (only: (o: SceneSpec['solids'][number]) => boolean, before?: (k: number) => void): void => {
      spec.solids.forEach((o, k) => {
        if (!solidData[k] || !only(o)) return;
        before?.(k);
        gl.bindVertexArray(this.solids[k].vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, this.solids[k].count, solidData[k]);
      });
    };
    const drawTerrain = (within: number): void => {
      for (const c of visible) {
        if (!c.terrain || zOf(c) > within || zOf(c) + CHUNK < 0) continue;
        gl.bindVertexArray(c.terrain.vao);
        gl.vertexAttrib4f(4, 0, 0, zOf(c), 1); gl.vertexAttrib4f(5, 0, ((c.index % 48) + 48) % 48, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, c.terrainCount);
      }
    };
    use(this.solidShadow);
    drawSolids(o => !!o.shadow);
    drawTerrain(reach);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // --- image : du plus proche au plus lointain, le tampon de profondeur écarte le reste
    gl.viewport(0, 0, pixelWidth, pixelHeight);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    texture(0, this.shadowTex); texture(1, this.noise); texture(5, this.pano);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);

    // plantes proches
    const near: number[][] = this.plants.map(() => []);
    for (const c of visible) {
      const z0 = zOf(c);
      if (z0 > NEAR_IN) break;
      for (const t of c.plants) {
        const z = z0 + t.s, d = Math.hypot(t.lat, z);
        if (z < -4 || d > NEAR_IN) continue;
        near[t.variant].push(t.lat, t.y, z, t.h, t.mirror, t.tone, Math.min(1, (NEAR_IN - d) / (NEAR_IN - NEAR_OUT) * 2));
      }
    }
    const plant = use(this.plant);
    texture(3, this.leaf); gl.uniform1i(plant.u('uLeaf'), 3);
    gl.uniform1f(plant.u('uChunkZ'), 0); gl.uniform1f(plant.u('uRange'), 0);
    this.plants.forEach((f, v) => {
      if (!near[v].length) return;
      gl.bindVertexArray(f.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, f.instances);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(near[v]), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, f.count, near[v].length / 7);
    });
    if (spec.grass) {
      gl.uniform1f(plant.u('uRange'), spec.grass.range);
      for (const c of visible) {
        if (!c.near || zOf(c) > spec.grass.range || zOf(c) + CHUNK < 0) continue;
        gl.uniform1f(plant.u('uChunkZ'), zOf(c));
        gl.bindVertexArray(c.near.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, this.grassCount, c.grass);
      }
    }
    const solid = use(this.solid);
    const setSolid = (k: number): void => { gl.uniform1f(solid.u('uKind'), k); gl.uniform1f(solid.u('uThin'), spec.solids[k].thin ?? 0); gl.uniform1f(solid.u('uSpin'), spec.solids[k].spin ?? 0); gl.uniform4fv(solid.u('uSwim'), spec.solids[k].swim ?? [0, 0, 0, 0]); };
    gl.uniform2f(solid.u('uOutline'), 0, 0);
    drawSolids(() => true, setSolid);
    if (spec.terrain) { gl.uniform1f(solid.u('uKind'), -1); gl.uniform1f(solid.u('uThin'), 0); gl.uniform1f(solid.u('uSpin'), 0); gl.uniform4f(solid.u('uSwim'), 0, 0, 0, 0); drawTerrain(WRAP); }
    if (spec.outline) { gl.uniform2fv(solid.u('uOutline'), spec.outline); drawSolids(() => true, setSolid); }
    // sol
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (this.ground) {
      const ground = use(this.ground);
      texture(4, this.heights); gl.uniform1i(ground.u('uHeights'), 4);
      gl.uniform1fv(ground.u('uLats'), LATS);
      gl.uniform3f(ground.u('uGrid'), firstRow * ROW_STEP - view.travelled, ((firstRow % ROWS) + ROWS) % ROWS, ROW_STEP);
      gl.bindVertexArray(this.groundVao);
      gl.drawElements(gl.TRIANGLES, this.groundCount, gl.UNSIGNED_SHORT, 0);
    }
    // route, dont le bord se fond dans l'accotement
    use(this.road);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 322);
    gl.disable(gl.BLEND);
    // plantes lointaines
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    const far = use(this.far);
    texture(2, this.farA); texture(3, this.farB);
    gl.uniform1i(far.u('uFarA'), 2); gl.uniform1i(far.u('uFarB'), 3);
    gl.uniform2f(far.u('uFade'), NEAR_OUT - 4, NEAR_IN - 4);
    for (const c of visible) {
      if (zOf(c) + CHUNK < 0) continue;
      gl.uniform1f(far.u('uChunkZ'), zOf(c));
      gl.bindVertexArray(c.far.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.plants.length);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    // ciel et horizon, là où rien n'a été peint
    gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    use(this.sky);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    // points lumineux
    if (this.glow && spec.glows) {
      const { range } = spec.glows, data: number[] = [];
      for (const c of visible) for (const g of c.glows) {
        const z = zOf(c) + g.s;
        if (z > 2 && z < range) data.push(g.lat, g.y, z, g.size, ...g.tint, g.half);
      }
      const glow = use(this.glow);
      gl.uniform1f(glow.u('uRange'), range);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
      gl.bindVertexArray(this.glowVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, data.length / 8);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    }
    // particules
    const particle = use(this.particle);
    gl.uniform1f(particle.u('uFall'), spec.particles.fall); gl.uniform3fv(particle.u('uTint'), spec.particles.tint);
    gl.bindVertexArray(this.particleVao);
    gl.drawArrays(gl.POINTS, 0, spec.particles.count);
    if (this.rain && spec.rain) {
      const rain = use(this.rain);
      gl.uniform1f(rain.u('uSpeed'), this.speed); gl.uniform3fv(rain.u('uTint'), spec.rain.tint);
      gl.bindVertexArray(this.rainVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, spec.rain.count);
    }
    // éblouissement : il s'ajoute à l'image sans jamais dépasser le blanc
    if (this.glare) {
      gl.disable(gl.DEPTH_TEST);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
      use(this.glare);
      gl.bindVertexArray(this.empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true); gl.depthFunc(gl.LESS);
    gl.bindVertexArray(null);
  }
}
