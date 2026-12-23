// Toile WebGL des paysages en 3D, glissée sous le canevas 2D.
//
// Chargé à la demande par vision3d.ts, au premier choix d'une scène en 3D ; chaque scène a son
// propre contexte, rendu entièrement quand on la quitte. Toute difficulté
// (WebGL2 absent, rendu logiciel, shader refusé, contexte perdu) rend la main au paysage 2D.
import { RoadScene, type SceneSpec, type View } from './road-scene';

export type { View };

const MAX_PIXELS = 2.6e6;              // au-delà, le gain de netteté ne vaut plus son coût
const SLOW_FRAME = 1 / 38;             // secondes : en dessous de 38 images/s on allège
const HOPELESS_FRAME = 1 / 24;         // une fois tout allégé, en dessous de 24 on renonce à la 3D
const MIN_QUALITY = 0.5;
const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;

export class World3d {
  readonly canvas = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly scene: RoadScene;
  private quality = 1;                 // part de la résolution pleine, baissée si l'appareil peine
  private smoothed = 1 / 60;
  private lastFrame = 0;
  private settled = 0;                 // secondes passées à la qualité courante
  /** Contexte perdu ou appareil trop lent : l'appelant doit revenir au paysage 2D. */
  unusable = false;

  /** @param force accepter aussi un rendu logiciel (?rendu=3d) */
  constructor(spec: SceneSpec, below: HTMLElement, private readonly force: boolean) {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !force,
    });
    if (!gl) throw new Error('WebGL2 indisponible');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    if (!force && SOFTWARE.test(renderer)) throw new Error('Rendu logiciel : ' + renderer);
    this.gl = gl;
    this.scene = new RoadScene(gl, spec);
    this.canvas.id = 'worldCanvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.addEventListener('webglcontextlost', () => { this.unusable = true; });
    below.before(this.canvas);
  }

  /** Retire la toile et libère la mémoire graphique. */
  dispose(): void {
    this.canvas.remove();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  render(view: View): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cap = Math.min(dpr, Math.sqrt(MAX_PIXELS / (view.width * view.height)));
    const scale = Math.max(0.6, cap * this.quality);
    const w = Math.max(1, Math.round(view.width * scale)), h = Math.max(1, Math.round(view.height * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.scene.render(view, w, h);
    this.adapt();
  }

  /**
   * Mesure la cadence réelle, allège la résolution par paliers si elle reste basse, puis renonce.
   * La première seconde et demie de chaque palier ne compte pas : l'appareil y charge ses données.
   */
  private adapt(): void {
    const now = performance.now() / 1000, dt = now - this.lastFrame;
    this.lastFrame = now;
    if (dt <= 0 || dt > 1) return;                       // page revenue au premier plan
    this.settled += dt;
    if (this.settled < 1.5) return;
    this.smoothed += (dt - this.smoothed) * (1 - Math.exp(-dt / 1.2));
    if (this.quality > MIN_QUALITY && this.smoothed > SLOW_FRAME) {
      this.quality = Math.max(MIN_QUALITY, this.quality * 0.75);
      this.smoothed = 1 / 60;
      this.settled = 0;
    } else if (this.quality <= MIN_QUALITY && this.smoothed > HOPELESS_FRAME && this.settled > 5 && !this.force) {
      this.unusable = true;
    }
  }
}
