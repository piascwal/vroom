// Écrans des habitacles 3D : une toile dessinée à chaque image puis posée comme texture
// lumineuse sur le volant (F1) ou dans la casquette du tableau de bord (GT).
import * as THREE from 'three';
import { type ViewFrame, clamp01, gearText } from '../frame';

export class Screen {
  readonly canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;
  private g: CanvasRenderingContext2D;
  private last = '';

  constructor(w: number, h: number, private style: 'f1' | 'gt') {
    this.canvas.width = w; this.canvas.height = h;
    this.g = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  /** Redessine seulement si ce qui est affiché a changé (le texte change moins souvent que l'image). */
  update(f: ViewFrame) {
    const rpmStep = Math.round(f.rpm / 50);
    const blink = f.rpm >= f.redline - 120 && Math.floor(f.t * 10) % 2 === 0;
    const key = `${rpmStep}|${Math.round(f.speed)}|${gearText(f)}|${f.nitro}|${blink}|${f.running}`;
    if (key === this.last) return;
    this.last = key;
    if (this.style === 'f1') this.drawF1(f, blink); else this.drawGT(f, blink);
    this.texture.needsUpdate = true;
  }

  private font(px: number, weight = 700) {
    this.g.font = `${weight} ${px}px 'Barlow Condensed', 'Barlow', system-ui, sans-serif`;
  }

  private text(s: string, x: number, y: number, px: number, color: string, align: CanvasTextAlign = 'center', weight = 700) {
    const g = this.g;
    this.font(px, weight);
    g.textAlign = align; g.textBaseline = 'alphabetic';
    g.fillStyle = color;
    g.fillText(s, x, y);
  }

  private drawF1(f: ViewFrame, blink: boolean) {
    const g = this.g, W = this.canvas.width, H = this.canvas.height;
    g.fillStyle = '#020305'; g.fillRect(0, 0, W, H);
    if (!f.running) { this.text('VROOM', W / 2, H * 0.62, H * 0.3, '#3a4048'); return; }
    // bandeau supérieur : régime en barre, couleurs de passage
    const frac = clamp01(f.rpm / f.maxRPM), red = f.redline / f.maxRPM;
    g.fillStyle = '#14181e'; g.fillRect(W * 0.04, H * 0.06, W * 0.92, H * 0.12);
    g.fillStyle = frac > red ? '#ff3b3b' : frac > red * 0.88 ? '#ff8c3c' : '#38d39f';
    if (!blink) g.fillRect(W * 0.04, H * 0.06, W * 0.92 * frac, H * 0.12);
    const hot = f.rpm >= f.redline - 250;
    this.text(gearText(f), W * 0.5, H * 0.86, H * 0.66, hot ? '#ff3b3b' : '#f4f7fa');
    this.text(String(Math.round(f.speed)), W * 0.2, H * 0.6, H * 0.28, '#5eead4');
    this.text('KM/H', W * 0.2, H * 0.78, H * 0.11, '#7d8794', 'center', 600);
    this.text(String(Math.round(f.rpm / 10) * 10), W * 0.8, H * 0.6, H * 0.24, '#ff8c3c');
    this.text('RPM', W * 0.8, H * 0.78, H * 0.11, '#7d8794', 'center', 600);
    // cases du bas : delta et état de la nitro, comme les pages d'un vrai volant
    g.fillStyle = f.nitro === 'active' ? '#8b6bff' : f.nitro === 'ready' ? '#1f9d5c' : '#4a1414';
    g.fillRect(W * 0.04, H * 0.88, W * 0.2, H * 0.08);
    g.fillStyle = '#14181e'; g.fillRect(W * 0.76, H * 0.88, W * 0.2, H * 0.08);
  }

  private drawGT(f: ViewFrame, blink: boolean) {
    const g = this.g, W = this.canvas.width, H = this.canvas.height;
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#05070a'); bg.addColorStop(1, '#0a0d12');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (!f.running) { this.text('VROOM', W / 2, H * 0.6, H * 0.28, '#2c323a'); return; }
    // témoins de passage
    const n = 10, span = f.redline - f.idleRPM;
    const lit = Math.round(clamp01((f.rpm - (f.idleRPM + span * 0.62)) / (span * 0.38)) * n);
    for (let i = 0; i < n; i++) {
      const on = i < lit && !blink;
      g.fillStyle = on ? (i < 5 ? '#6edc5a' : i < 8 ? '#ff8c3c' : '#ff3b3b') : '#1a1f26';
      g.fillRect(W * 0.05 + i * (W * 0.9 / n), H * 0.05, W * 0.9 / n - W * 0.01, H * 0.08);
    }
    // barre de régime en escalier
    const bars = 40, frac = clamp01(f.rpm / f.maxRPM), red = f.redline / f.maxRPM;
    for (let i = 0; i < bars; i++) {
      const p = (i + 1) / bars;
      g.fillStyle = p <= frac ? (p > red ? '#ff3b3b' : p > red * 0.85 ? '#ff8c3c' : '#5eead4') : '#151a20';
      const hh = H * 0.16 * (0.35 + 0.65 * p);
      g.fillRect(W * 0.05 + (i / bars) * W * 0.9, H * 0.38 - hh, W * 0.9 / bars - 2, hh);
    }
    const hot = f.rpm >= f.redline - 250;
    this.text(gearText(f), W * 0.5, H * 0.9, H * 0.52, hot ? '#ff3b3b' : '#f4f7fa');
    this.text(String(Math.round(f.speed)), W * 0.2, H * 0.78, H * 0.3, '#f4f7fa');
    this.text('KM/H', W * 0.2, H * 0.93, H * 0.09, '#7d8794', 'center', 600);
    this.text(String(Math.round(f.rpm / 10) * 10), W * 0.8, H * 0.78, H * 0.24, '#ff8c3c');
    this.text('TR/MIN', W * 0.8, H * 0.93, H * 0.09, '#7d8794', 'center', 600);
    // séparateurs
    g.fillStyle = '#1a1f26';
    g.fillRect(W * 0.34, H * 0.48, 2, H * 0.44); g.fillRect(W * 0.66, H * 0.48, 2, H * 0.44);
  }
}
