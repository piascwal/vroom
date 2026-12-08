
import { byId } from '../ui/dom';

// ---------------------------------------------------------------------
// 4. GAUGES (canvas)
// ---------------------------------------------------------------------
const rpmCanvas = byId<HTMLCanvasElement>('rpmGauge');
const spdCanvas = byId<HTMLCanvasElement>('spdGauge');
export const rctx = rpmCanvas.getContext('2d')!;
export const sctx = spdCanvas.getContext('2d')!;

export interface GaugeOptions {
  value: number;
  max: number;
  redlineStart: number | null;
  unitLabel: string;
  majorStep: number;
  isSpeed: boolean;
  /** 0..1 : flash de la pétarade sur le compte-tours */
  flash?: number;
}

export function drawGauge(ctx: CanvasRenderingContext2D, opts: GaugeOptions){
  const {value, max, redlineStart, unitLabel, majorStep, isSpeed, flash = 0} = opts;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const cx = W/2, cy = H/2, r = W*0.38;
  const startAngle = Math.PI * 0.75;
  const endAngle = Math.PI * 2.25;
  const span = endAngle - startAngle;

  ctx.clearRect(0,0,W,H);

  // --- lunette métal brossé ---
  const bezelOuter = r*1.16, bezelInner = r*1.0;
  const bezelGrad = ctx.createLinearGradient(cx-bezelOuter, cy-bezelOuter, cx+bezelOuter, cy+bezelOuter);
  bezelGrad.addColorStop(0.00, '#3a3f47');
  bezelGrad.addColorStop(0.20, '#8f96a1');
  bezelGrad.addColorStop(0.35, '#e4e8ec');
  bezelGrad.addColorStop(0.50, '#4a4f57');
  bezelGrad.addColorStop(0.65, '#1c1f24');
  bezelGrad.addColorStop(0.80, '#767c86');
  bezelGrad.addColorStop(1.00, '#2a2e34');
  ctx.beginPath();
  ctx.arc(cx, cy, bezelOuter, 0, Math.PI*2);
  ctx.fillStyle = bezelGrad;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, bezelInner, 0, Math.PI*2);
  ctx.fillStyle = '#0a0b0d';
  ctx.fill();

  // rivets aux 4 points cardinaux
  [0, Math.PI/2, Math.PI, Math.PI*1.5].forEach(a => {
    const rx = cx + Math.cos(a) * (bezelOuter+bezelInner)/2;
    const ry = cy + Math.sin(a) * (bezelOuter+bezelInner)/2;
    const rg = ctx.createRadialGradient(rx-1.2, ry-1.2, 0.4, rx, ry, r*0.028);
    rg.addColorStop(0, '#e8ebee');
    rg.addColorStop(0.5, '#8a8f97');
    rg.addColorStop(1, '#25282d');
    ctx.beginPath();
    ctx.arc(rx, ry, r*0.028, 0, Math.PI*2);
    ctx.fillStyle = rg;
    ctx.fill();
  });

  // fond du cadran
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI*2);
  const faceGrad = ctx.createRadialGradient(cx, cy-r*0.2, r*0.1, cx, cy, r);
  faceGrad.addColorStop(0, '#16191d');
  faceGrad.addColorStop(1, '#08090a');
  ctx.fillStyle = faceGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#262b32';
  ctx.stroke();

  // arc redline
  if(redlineStart != null){
    const a1 = startAngle + (redlineStart/max) * span;
    ctx.beginPath();
    ctx.arc(cx, cy, r*0.92, a1, endAngle);
    ctx.strokeStyle = 'rgba(255,59,59,0.85)';
    ctx.lineWidth = 6;
    ctx.stroke();
  }

  // graduations
  ctx.font = `600 ${r*0.11}px 'Segoe UI', sans-serif`;
  ctx.fillStyle = '#9aa0a8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const steps = max / majorStep;
  for(let i=0;i<=steps;i++){
    const val = i*majorStep;
    const a = startAngle + (val/max) * span;
    const inner = r*0.76, outer = r*0.89;
    const x1 = cx + Math.cos(a)*inner, y1 = cy + Math.sin(a)*inner;
    const x2 = cx + Math.cos(a)*outer, y2 = cy + Math.sin(a)*outer;
    ctx.beginPath();
    ctx.moveTo(x1,y1); ctx.lineTo(x2,y2);
    ctx.strokeStyle = (redlineStart!=null && val>=redlineStart) ? '#ff3b3b' : '#c8ccd2';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    const lx = cx + Math.cos(a)*(r*0.61), ly = cy + Math.sin(a)*(r*0.61);
    ctx.fillText(String(val), lx, ly);
  }

  // aiguille
  const v = Math.max(0, Math.min(max, value));
  const needleAngle = startAngle + (v/max) * span;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(needleAngle);
  const grad = ctx.createLinearGradient(0,0,r*0.85,0);
  grad.addColorStop(0, isSpeed ? '#5eead4' : '#ff8c3c');
  grad.addColorStop(1, isSpeed ? '#a7fff0' : '#ffd7ab');
  ctx.beginPath();
  ctx.moveTo(-r*0.16, -3.2);
  ctx.lineTo(r*0.85, 0);
  ctx.lineTo(-r*0.16, 3.2);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.shadowColor = isSpeed ? '#5eead4' : '#ff8c3c';
  ctx.shadowBlur = 10;
  ctx.fill();
  ctx.restore();

  // moyeu (chromé, plus travaillé)
  const hubGrad = ctx.createRadialGradient(cx-r*0.02, cy-r*0.02, r*0.01, cx, cy, r*0.09);
  hubGrad.addColorStop(0, '#e4e8ec');
  hubGrad.addColorStop(0.4, '#5a606a');
  hubGrad.addColorStop(1, '#101215');
  ctx.beginPath();
  ctx.arc(cx, cy, r*0.09, 0, Math.PI*2);
  ctx.fillStyle = hubGrad;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#0a0b0d';
  ctx.stroke();

  // label unité
  ctx.font = `600 ${r*0.13}px 'Segoe UI', sans-serif`;
  ctx.fillStyle = '#6b7078';
  ctx.fillText(unitLabel, cx, cy + r*0.42);

  // reflet de verre (arc diffus en haut à gauche)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI*2);
  ctx.clip();
  const glass = ctx.createRadialGradient(cx-r*0.4, cy-r*0.55, r*0.05, cx-r*0.3, cy-r*0.4, r*1.1);
  glass.addColorStop(0, 'rgba(255,255,255,0.10)');
  glass.addColorStop(0.5, 'rgba(255,255,255,0.02)');
  glass.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glass;
  ctx.fillRect(cx-r, cy-r, r*2, r*2);
  ctx.restore();

  // flash de pétarade (backfire) : burst chaud synchronisé sur spawnPop
  if(flash > 0){
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI*2);
    ctx.clip();
    const burst = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    burst.addColorStop(0, `rgba(255,170,90,${0.55*flash})`);
    burst.addColorStop(0.55, `rgba(255,90,30,${0.30*flash})`);
    burst.addColorStop(1, 'rgba(255,59,59,0)');
    ctx.fillStyle = burst;
    ctx.fillRect(cx-r, cy-r, r*2, r*2);
    ctx.restore();
  }
}
