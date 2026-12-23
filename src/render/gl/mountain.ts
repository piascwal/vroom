// Scène Montagne en 3D (WebGL2) : ciel, massif lointain, relief enneigé, sapins, route.
//
// Le massif est une image panoramique calculée d'avance (tools/paysages/massif.mjs), placée au
// cap de la voiture. Tout le reste est de la géométrie, éclairée par un seul soleil, fixe dans
// le monde : quand on tourne, la lumière et les ombres tournent avec le paysage.
import { bindFloats, makeProgram, mipmapped, staticBuffer, type GL, type Program } from './gl-utils';
import { FIR_FLOATS, FIR_HALF_WIDTH, branchTexture, firGeometry, rockGeometry } from './fir';
import { fbm2, hash2 } from './noise';
import { CHUNK, forestDensity, groundHeight, rocksOf, treesOf, type RockSpot, type TreeSpot } from './mountain-terrain';
import * as S from './mountain-shaders';
import massifUrl from '../../assets/massif.webp';

/** Azimut (cap 0 = droit devant au départ) et hauteur du soleil : ceux du massif calculé. */
const MOUNTAIN_SUN = { az: -78 * Math.PI / 180, el: 25 * Math.PI / 180 };
const PANO_HEIGHT = 512 / 8192 * Math.PI * 2;     // hauteur angulaire de l'image du massif
const WRAP = 3072;                                // les motifs répétés le long de la route divisent tous cette longueur

const ROWS = 324, ROW_STEP = 2, BEHIND = 4;       // lignes de relief : 2 m, dont 4 derrière la voiture
const LATS = ((): Float32Array => {
  const half = [0, 4.45, 4.75, 5.1, 5.5, 6, 6.6, 7.3, 8.2, 9.2, 10.5, 12, 14, 16, 18.5, 21, 24, 27.5, 31, 35, 40, 46, 53, 61, 70, 81, 94, 110, 130, 155, 185, 220, 265, 320, 390, 480];
  return new Float32Array([...half.slice(1).reverse().map(v => -v), ...half]);
})();
const COLS = LATS.length;

const VARIANTS = 3;
const NEAR_IN = 46, NEAR_OUT = 38;                // au-delà, la géométrie du sapin laisse place à son image
const CHUNKS_AHEAD = 10, CHUNKS_BEHIND = 1;
const SHADOW_SIZE = 2048, SHADOW_HALF = 78;       // carte d'ombres : carré de 156 m devant la voiture
const FLAKES = 420;

/** Tout ce que la scène doit savoir d'une image à dessiner ; longueurs d'écran en pixels CSS. */
export interface View {
  width: number; height: number;
  focal: number; eye: number; horizon: number; nearDist: number;
  bend: number;            // décalage du point de fuite dans un virage
  heading: number;         // cap, en radians
  travelled: number;       // mètres
  time: number;            // secondes
}

interface Chunk { index: number; trees: TreeSpot[]; rocks: RockSpot[]; vao: WebGLVertexArrayObject; buffer: WebGLBuffer }

export class MountainScene {
  private readonly gl: GL;
  private readonly sky: Program; private readonly ground: Program; private readonly road: Program;
  private readonly fir: Program; private readonly far: Program; private readonly shadow: Program;
  private readonly solid: Program; private readonly flake: Program;
  private readonly empty: WebGLVertexArrayObject;
  private readonly groundVao: WebGLVertexArrayObject; private readonly groundCount: number;
  private readonly heights: WebGLTexture;
  private readonly rowOf = new Int32Array(ROWS).fill(-2147483648);
  private readonly noise: WebGLTexture; private readonly branch: WebGLTexture;
  private readonly farA: WebGLTexture; private readonly farB: WebGLTexture;
  private readonly pano: WebGLTexture; private panoFade = 0; private panoReady = false;
  private readonly shadowTex: WebGLTexture; private readonly shadowFbo: WebGLFramebuffer;
  private readonly firs: { vao: WebGLVertexArrayObject; instances: WebGLBuffer; count: number }[] = [];
  private readonly rock: { vao: WebGLVertexArrayObject; instances: WebGLBuffer; count: number };
  private readonly pole: { vao: WebGLVertexArrayObject; instances: WebGLBuffer; count: number };
  private readonly flakeVao: WebGLVertexArrayObject;
  private readonly chunks = new Map<number, Chunk>();
  private lastTime = 0;

  constructor(gl: GL) {
    this.gl = gl;
    const grid = `#define COLS ${COLS}\n#define ROWS ${ROWS}\n`;
    this.sky = makeProgram(gl, S.SKY_VS, S.SKY_FS);
    this.ground = makeProgram(gl, grid + S.GROUND_VS, S.GROUND_FS);
    this.road = makeProgram(gl, S.ROAD_VS, S.ROAD_FS);
    this.fir = makeProgram(gl, S.FIR_VS, S.FIR_FS);
    this.far = makeProgram(gl, S.FAR_VS, S.FAR_FS);
    this.shadow = makeProgram(gl, S.SHADOW_VS, S.SHADOW_FS);
    this.solid = makeProgram(gl, S.SOLID_VS, S.SOLID_FS);
    this.flake = makeProgram(gl, S.FLAKE_VS, S.FLAKE_FS);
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
    this.branch = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.branch);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, this.premultiplied(branchTexture()));
    mipmapped(gl, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE);

    // --- sapins : géométrie proche, puis leur image pour le lointain
    for (let v = 0; v < VARIANTS; v++) {
      const data = firGeometry(v), vao = gl.createVertexArray()!, instances = gl.createBuffer()!;
      gl.bindVertexArray(vao);
      bindFloats(gl, staticBuffer(gl, data), [[0, 3], [1, 3], [2, 2], [3, 1]]);
      bindFloats(gl, instances, [[4, 4], [5, 3]], 1);
      this.firs.push({ vao, instances, count: data.length / FIR_FLOATS });
    }
    [this.farA, this.farB] = this.bakeFirs();

    // --- rochers et jalons
    const solidMesh = (data: Float32Array): { vao: WebGLVertexArrayObject; instances: WebGLBuffer; count: number } => {
      const vao = gl.createVertexArray()!, instances = gl.createBuffer()!;
      gl.bindVertexArray(vao);
      bindFloats(gl, staticBuffer(gl, data), [[0, 3], [1, 3]]);
      bindFloats(gl, instances, [[4, 4], [5, 2]], 1);
      return { vao, instances, count: data.length / 6 };
    };
    this.rock = solidMesh(rockGeometry());
    this.pole = solidMesh(poleGeometry());

    // --- flocons
    this.flakeVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.flakeVao);
    bindFloats(gl, staticBuffer(gl, new Float32Array(FLAKES * 4).map((_, i) => hash2(i, 5, 7))), [[0, 4]]);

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

    // --- massif : l'image arrive en différé, le massif sort alors de la brume
    this.pano = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.pano);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    void this.loadMassif();
  }

  private async loadMassif(): Promise<void> {
    const gl = this.gl, img = new Image();
    img.src = massifUrl;
    try { await img.decode(); } catch { return; }          // sans l'image, la vallée reste dans la brume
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

  /** Rend chaque variété de sapin, vue de face, dans deux images : matière et normales. */
  private bakeFirs(): [WebGLTexture, WebGLTexture] {
    const gl = this.gl, w = 512, h = 1024, W = w * VARIANTS;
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
    const bake = makeProgram(gl, S.BAKE_VS, S.BAKE_FS);
    gl.useProgram(bake.program);
    gl.uniform1f(bake.u('uHalf'), FIR_HALF_WIDTH);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.branch);
    gl.uniform1i(bake.u('uBranch'), 0);
    this.firs.forEach((f, i) => {
      gl.viewport(i * w, 0, w, h);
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
        line[c * 2] = groundHeight(LATS[c], i * ROW_STEP);
        line[c * 2 + 1] = forestDensity(LATS[c], i * ROW_STEP);
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, slot, COLS, 1, gl.RG, gl.FLOAT, line);
    }
  }

  private updateChunks(current: number): void {
    const gl = this.gl;
    const spare: Chunk[] = [];
    for (const [i, c] of this.chunks) if (i < current - CHUNKS_BEHIND || i > current + CHUNKS_AHEAD) { this.chunks.delete(i); spare.push(c); }
    for (let i = current - CHUNKS_BEHIND; i <= current + CHUNKS_AHEAD; i++) {
      if (this.chunks.has(i)) continue;
      const trees = treesOf(i, VARIANTS).sort((a, b) => a.s - b.s);
      const old = spare.pop();
      const vao = old?.vao ?? gl.createVertexArray()!, buffer = old?.buffer ?? gl.createBuffer()!;
      gl.bindVertexArray(vao);
      bindFloats(gl, buffer, [[4, 4], [5, 3]], 1);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(trees.flatMap(t => [t.lat, t.y, t.s, t.h, t.variant, t.mirror, t.tone])), gl.DYNAMIC_DRAW);
      this.chunks.set(i, { index: i, trees, rocks: rocksOf(i), vao, buffer });
    }
    for (const c of spare) { gl.deleteVertexArray(c.vao); gl.deleteBuffer(c.buffer); }
  }

  /** Matrice repère voiture → carte d'ombres (0..1), calée sur ses pixels pour ne pas scintiller. */
  private shadowMatrix(sun: number[], travelled: number): Float32Array {
    const right = [sun[2], 0, -sun[0]], l = Math.hypot(right[0], right[2]); right[0] /= l; right[2] /= l;
    const up = [sun[1] * right[2], sun[2] * right[0] - sun[0] * right[2], -sun[1] * right[0]];
    const texel = 2 * SHADOW_HALF / SHADOW_SIZE, centre = [0, 0, SHADOW_HALF - 14], depth = 170;
    const row = (axis: number[]): number[] => {
      const c = axis[0] * centre[0] + axis[1] * centre[1] + axis[2] * centre[2];
      const world = c + axis[2] * (travelled % WRAP);
      const snapped = c - (world - Math.floor(world / texel) * texel);
      return [...axis.map(v => v / (2 * SHADOW_HALF)), 0.5 - snapped / (2 * SHADOW_HALF)];
    };
    const x = row(right), y = row(up);
    const cz = sun[0] * centre[0] + sun[1] * centre[1] + sun[2] * centre[2];
    const z = [...sun.map(v => -v / (2 * depth)), 0.5 + cz / (2 * depth)];
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, x[3], y[3], z[3], 1]);
  }

  render(view: View, pixelWidth: number, pixelHeight: number): void {
    const gl = this.gl;
    const dt = Math.max(0, Math.min(0.1, view.time - this.lastTime)); this.lastTime = view.time;
    if (this.panoReady) this.panoFade = Math.min(1, this.panoFade + dt / 0.8);

    const az = MOUNTAIN_SUN.az - view.heading, ce = Math.cos(MOUNTAIN_SUN.el);
    const sun = [Math.sin(az) * ce, Math.sin(MOUNTAIN_SUN.el), Math.cos(az) * ce];
    const shadowMat = this.shadowMatrix(sun, view.travelled);
    const firstRow = Math.floor(view.travelled / ROW_STEP) - BEHIND, current = Math.floor(view.travelled / CHUNK);
    this.updateGround(firstRow);
    this.updateChunks(current);

    const use = (p: Program): Program => {
      gl.useProgram(p.program);
      gl.uniform4f(p.u('uCam'), view.focal, view.eye, view.horizon, view.nearDist);
      gl.uniform3f(p.u('uView'), view.width, view.height, view.bend);
      gl.uniform3f(p.u('uSun'), sun[0], sun[1], sun[2]);
      gl.uniform1f(p.u('uS'), view.travelled % WRAP);
      gl.uniformMatrix4fv(p.u('uShadowMat'), false, shadowMat);
      gl.uniform1i(p.u('uShadow'), 0); gl.uniform1i(p.u('uNoise'), 1);
      gl.uniform1f(p.u('uHalf'), FIR_HALF_WIDTH); gl.uniform1f(p.u('uVariants'), VARIANTS);
      return p;
    };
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
    for (const c of visible) {
      if (zOf(c) > SHADOW_HALF * 2 + 40) continue;
      gl.uniform1f(sh.u('uChunkZ'), zOf(c));
      gl.bindVertexArray(c.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.trees.length);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // --- image : du plus proche au plus lointain, le tampon de profondeur écarte le reste
    gl.viewport(0, 0, pixelWidth, pixelHeight);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    texture(0, this.shadowTex); texture(1, this.noise);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);

    // sapins proches
    const near: number[][] = this.firs.map(() => []);
    const rocks: number[] = [], poles: number[] = [];
    for (const c of visible) {
      const z0 = zOf(c);
      if (z0 > 130) break;
      for (const t of c.trees) {
        const z = z0 + t.s, d = Math.hypot(t.lat, z);
        if (z < -1 || d > NEAR_IN) continue;
        near[t.variant].push(t.lat, t.y, z, t.h, t.mirror, t.tone, Math.min(1, (NEAR_IN - d) / (NEAR_IN - NEAR_OUT) * 2));
      }
      for (const r of c.rocks) if (z0 + r.s > 0) rocks.push(r.lat, r.y, z0 + r.s, r.size, r.yaw, 0);
    }
    const fir = use(this.fir);
    texture(3, this.branch); gl.uniform1i(fir.u('uBranch'), 3);
    this.firs.forEach((f, v) => {
      if (!near[v].length) return;
      gl.bindVertexArray(f.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, f.instances);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(near[v]), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, f.count, near[v].length / 7);
    });
    // rochers, puis jalons à neige tous les 40 m
    for (let i = Math.ceil(view.travelled / 40); i * 40 - view.travelled < 320; i++) {
      for (const side of [-1, 1]) poles.push(side * 4.95, 0, i * 40 - view.travelled, 1, 0, 0);
    }
    const solid = use(this.solid);
    for (const [mesh, data, isPole] of [[this.rock, rocks, 0], [this.pole, poles, 1]] as const) {
      gl.uniform1f(solid.u('uPole'), isPole);
      gl.bindVertexArray(mesh.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instances);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.count, data.length / 6);
    }
    // sol
    const ground = use(this.ground);
    texture(4, this.heights); gl.uniform1i(ground.u('uHeights'), 4);
    gl.uniform1fv(ground.u('uLats'), LATS);
    gl.uniform3f(ground.u('uGrid'), firstRow * ROW_STEP - view.travelled, ((firstRow % ROWS) + ROWS) % ROWS, ROW_STEP);
    gl.bindVertexArray(this.groundVao);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.drawElements(gl.TRIANGLES, this.groundCount, gl.UNSIGNED_SHORT, 0);
    // route, dont le bord enneigé se fond dans l'accotement
    use(this.road);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 322);
    gl.disable(gl.BLEND);
    // forêt
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    const far = use(this.far);
    texture(2, this.farA); texture(3, this.farB);
    gl.uniform1i(far.u('uFarA'), 2); gl.uniform1i(far.u('uFarB'), 3);
    gl.uniform2f(far.u('uFade'), NEAR_OUT - 4, NEAR_IN - 4);
    for (const c of visible) {
      if (zOf(c) + CHUNK < 0) continue;
      gl.uniform1f(far.u('uChunkZ'), zOf(c));
      gl.bindVertexArray(c.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.trees.length);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    // ciel et massif, là où rien n'a été peint
    gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    const sky = use(this.sky);
    texture(2, this.pano); gl.uniform1i(sky.u('uPano'), 2);
    gl.uniform2f(sky.u('uPanoState'), this.panoFade, PANO_HEIGHT);
    gl.uniform1f(sky.u('uHeading'), view.heading); gl.uniform1f(sky.u('uTime'), view.time);
    gl.uniform1f(sky.u('uPixel'), view.width / pixelWidth);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // flocons
    gl.enable(gl.BLEND);
    const flake = use(this.flake);
    gl.uniform1f(flake.u('uTime'), view.time % 3600); gl.uniform1f(flake.u('uPixel'), view.width / pixelWidth);
    gl.bindVertexArray(this.flakeVao);
    gl.drawArrays(gl.POINTS, 0, FLAKES);
    gl.disable(gl.BLEND);
    gl.depthMask(true); gl.depthFunc(gl.LESS);
    gl.bindVertexArray(null);
  }
}

/** Jalon à neige : une perche octogonale de 2,4 m, sommet compris. */
function poleGeometry(): Float32Array {
  const out: number[] = [], r = 0.035, top = 2.4;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, b = (i + 1) / 8 * Math.PI * 2;
    const A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)];
    const v = (p: number[], y: number): number[] => [p[0] * r, y, p[1] * r, p[0], 0, p[1]];
    out.push(...v(A, 0), ...v(B, 0), ...v(B, top), ...v(A, 0), ...v(B, top), ...v(A, top));
  }
  return new Float32Array(out);
}
