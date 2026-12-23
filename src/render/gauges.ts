import cadranUrl from '../assets/barlow-semi-condensed-600.woff2';
import { byId } from '../ui/dom';
import { OUTER, SHADOW, SPAN, START_ANGLE, bakeBody, bakeFront, bakeNeedleShadow, bakePrint, drawNeedle } from './gauge-bake';
import type { Surroundings } from './gauge-bake';
import { SPEED_NEEDLE, SWEEP_S, TACH_NEEDLE, stepNeedle, sweepTarget } from './gauge-needle';
import type { Needle } from './gauge-needle';

// ---------------------------------------------------------------------
// 4. GAUGES (canvas)
// ---------------------------------------------------------------------
// Les matières sont calculées une fois par gauge-bake.ts, à la résolution de l'écran ; chaque
// image ne fait que superposer ces calques et tourner l'aiguille.

export interface GaugeOptions {
  value: number;
  max: number;
  redlineStart: number | null;
  majorStep: number;
  isSpeed: boolean;
  /** contact mis : éclaire le cadran, et balaye l'échelle à l'allumage */
  running: boolean;
  /** autorise le balayage à l'allumage (jamais en roulant : l'aiguille mentirait) */
  sweep: boolean;
  dt: number;
  scene: Surroundings;
  /** 0..1 : flash de la pétarade sur le compte-tours */
  flash?: number;
}

export interface Gauge {
  readonly ctx: CanvasRenderingContext2D;
  readonly needle: Needle;
  lit: number;
  wasRunning: boolean;
  sweepTime: number;
  cssSize: number;
  bakedKey: string;
  printKey: string;
  drawnKey: string;
  layers: { body: HTMLCanvasElement; front: HTMLCanvasElement; shadow: HTMLCanvasElement; print?: HTMLCanvasElement; glow?: HTMLCanvasElement } | null;
}

const MAX_SIZE = 1200;             // pixels physiques : au-delà, plus rien de visible à gagner

function createGauge(id: string): Gauge {
  return {
    ctx: byId<HTMLCanvasElement>(id).getContext('2d')!,
    needle: { pos: 0, vel: 0 }, lit: 0, wasRunning: false, sweepTime: SWEEP_S,
    cssSize: 0, bakedKey: '', printKey: '', drawnKey: '', layers: null,
  };
}
export const rpmGauge = createGauge('rpmGauge');
export const spdGauge = createGauge('spdGauge');

// Les deux compteurs ont la même taille et le même boîtier : le second reprend celui du premier.
let shared: { key: string; layers: { body: HTMLCanvasElement; front: HTMLCanvasElement; shadow: HTMLCanvasElement } } | null = null;

// Police des chiffres : l'impression est refaite quand elle arrive.
let fontReady = 0;
/** Suit la taille affichée des compteurs et charge leur police (appelé par main.ts). */
export function initGauges(): void {
  const row = rpmGauge.ctx.canvas.parentElement!;
  const sizes = new ResizeObserver(entries => {
    for (const e of entries) {
      if (e.target === row) { row.style.setProperty('--gauge-row', `${e.contentRect.height}px`); continue; }
      const gauge = e.target === rpmGauge.ctx.canvas ? rpmGauge : spdGauge;
      gauge.cssSize = e.contentRect.width;
    }
  });
  sizes.observe(row);
  sizes.observe(rpmGauge.ctx.canvas);
  sizes.observe(spdGauge.ctx.canvas);
  new FontFace('Vroom Cadran', `url(${cadranUrl})`, { weight: '600' }).load()
    .then(face => { document.fonts.add(face); fontReady = 1; })
    .catch(() => { /* la police de secours reste en place */ });
}

function prepare(gauge: Gauge, opts: GaugeOptions, size: number): NonNullable<Gauge['layers']> {
  const key = [size, opts.scene.sky, opts.scene.ground].join('|');
  if (!gauge.layers || gauge.bakedKey !== key) {
    if (shared?.key !== key) {
      shared = { key, layers: { body: bakeBody(size, opts.scene), front: bakeFront(size, opts.scene), shadow: bakeNeedleShadow(size) } };
    }
    gauge.layers = { ...shared.layers };
    gauge.bakedKey = key;
    gauge.printKey = '';
    const cv = gauge.ctx.canvas;
    if (cv.width !== size) cv.width = cv.height = size;
  }
  const printKey = [opts.max, opts.redlineStart, fontReady].join('|');
  if (gauge.printKey !== printKey) {
    gauge.layers.print = bakePrint(size, opts, false);
    gauge.layers.glow = bakePrint(size, opts, true);
    gauge.printKey = printKey;
    gauge.drawnKey = '';
  }
  return gauge.layers;
}

export function drawGauge(gauge: Gauge, opts: GaugeOptions): void {
  const { value, max, isSpeed, running, dt, flash = 0 } = opts;

  if (running && !gauge.wasRunning && opts.sweep) gauge.sweepTime = 0;
  gauge.wasRunning = running;
  const swept = running ? sweepTarget(gauge.sweepTime) : null;
  gauge.sweepTime += dt;
  stepNeedle(gauge.needle, Math.max(value / max, swept ?? 0), dt,
    isSpeed && swept == null ? SPEED_NEEDLE : TACH_NEEDLE);      // au balayage, les deux aiguilles vont du même pas
  gauge.lit += ((running ? 1 : 0) - gauge.lit) * Math.min(1, dt * 6);

  if (gauge.cssSize < 1) return;          // compteurs masqués par le bouton œil
  const size = Math.min(MAX_SIZE, Math.round(gauge.cssSize * Math.min(3, window.devicePixelRatio || 1)));
  const { body, front, shadow, print, glow } = prepare(gauge, opts, size);

  // rien n'a bougé d'un quart de pixel : l'image précédente est encore bonne
  const R = size * OUTER;
  const drawnKey = [Math.round(gauge.needle.pos * SPAN * R * 4), Math.round(gauge.lit * 100), Math.round(flash * 60), gauge.bakedKey].join('|');
  if (gauge.drawnKey === drawnKey) return;
  gauge.drawnKey = drawnKey;

  const ctx = gauge.ctx, c = size / 2;
  const angle = START_ANGLE + gauge.needle.pos * SPAN;
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(body, 0, 0);
  ctx.drawImage(print!, 0, 0);
  if (gauge.lit > 0.01) {
    ctx.globalAlpha = gauge.lit;
    ctx.drawImage(glow!, 0, 0);
    ctx.globalAlpha = 1;
  }

  // flash de pétarade (backfire) : la lueur de l'échappement éclaire le cadran, sous l'aiguille
  if (flash > 0) {
    const burst = ctx.createRadialGradient(c, c, 0, c, c, R * 0.87);
    burst.addColorStop(0, `rgba(255,170,90,${0.42 * flash})`);
    burst.addColorStop(0.55, `rgba(255,90,30,${0.22 * flash})`);
    burst.addColorStop(1, 'rgba(255,59,59,0)');
    ctx.fillStyle = burst;
    ctx.beginPath(); ctx.arc(c, c, R * 0.87, 0, Math.PI * 2); ctx.fill();
  }

  ctx.save();
  ctx.translate(c + SHADOW[0] * R, c + SHADOW[1] * R);     // l'ombre garde sa direction quand l'aiguille tourne
  ctx.rotate(angle);
  ctx.drawImage(shadow, -c, -c);
  ctx.restore();
  ctx.save();
  ctx.translate(c, c);
  ctx.rotate(angle);
  drawNeedle(ctx, R, angle, gauge.lit);
  ctx.restore();

  ctx.drawImage(front, 0, 0);
}
