import { describe, expect, it } from 'vitest';
import { EngineVoice } from '../src/audio/engine-dsp';
import { ENGINES } from '../src/engine/profiles';

const SR = 44100;

function render(key: string, rpm: number, load: number, seconds: number, seed = 1, warm = 0.5) {
  const v = new EngineVoice(SR, seed);
  v.setProfile(ENGINES[key]);
  const L = new Float32Array(128), R = new Float32Array(128);
  for (let i = 0; i < (warm * SR) / 128; i++) v.render(L, R, { rpm, load });
  const n = Math.round((seconds * SR) / 128) * 128, out = new Float64Array(n);
  for (let i = 0; i < n / 128; i++) {
    v.render(L, R, { rpm, load });
    for (let j = 0; j < 128; j++) out[i * 128 + j] = (L[j] + R[j]) / 2;
  }
  return out;
}

/** Énergie autour d'une fréquence (Goertzel, fenêtre de Hann). */
function power(x: Float64Array, f: number) {
  const w = (2 * Math.PI * f) / SR, c = 2 * Math.cos(w);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < x.length; i++) {
    const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (x.length - 1));
    const s0 = x[i] * h + c * s1 - s2; s2 = s1; s1 = s0;
  }
  return s1 * s1 + s2 * s2 - c * s1 * s2;
}
const rms = (x: Float64Array) => Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length);

describe('moteur synthétisé', () => {
  it('reste fini et borné pour chaque moteur, au ralenti, en charge et pied levé', () => {
    for (const [key, p] of Object.entries(ENGINES)) {
      for (const [rpm, load] of [[p.idleRPM, 0], [p.redline, 1], [p.redline * 0.6, 0]]) {
        const x = render(key, rpm, load, 0.5);
        const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        expect(Number.isFinite(peak), key).toBe(true);
        expect(peak, `${key} ${rpm} tr/min`).toBeLessThan(4);
        expect(rms(x), `${key} audible`).toBeGreaterThan(1e-3);
      }
    }
  });

  it('chante à la fréquence d\'allumage', () => {
    const rpm = 3000, fire = (rpm / 120) * 8;
    const x = render('v8', rpm, 1, 1);
    const onOrder = power(x, fire), between = power(x, fire * 1.27);
    expect(onOrder / between).toBeGreaterThan(30);
  });

  it('ne répète jamais deux cycles à l\'identique', () => {
    const rpm = 900, P = Math.round((SR * 120) / rpm);
    const x = render('v8', rpm, 0, 0.6);
    const a = x.subarray(0, P), b = x.subarray(P, 2 * P);
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < P; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
    expect(dot / Math.sqrt(na * nb)).toBeLessThan(0.995);
  });

  it('gronde plus en V8 à vilebrequin croisé qu\'en V8 à plat', () => {
    const halfOrders = (key: string) => {
      const rpm = 3000, fire = (rpm / 120) * 8, x = render(key, rpm, 1, 1.5);
      let half = 0, full = 0;
      for (let k = 1; k <= 4; k++) { half += power(x, (k - 0.5) * fire); full += power(x, k * fire); }
      return half / full;
    };
    expect(halfOrders('v8')).toBeGreaterThan(halfOrders('ferrari'));
  });

  it('se tait quand le moteur s\'arrête', () => {
    const v = new EngineVoice(SR, 2);
    v.setProfile(ENGINES.v8);
    const L = new Float32Array(128), R = new Float32Array(128);
    for (let i = 0; i < SR / 128; i++) v.render(L, R, { rpm: 2000, load: 1 });
    for (let i = 0; i < SR / 128; i++) v.render(L, R, { rpm: 0, load: 0 });
    expect(Math.max(...L.map(Math.abs))).toBeLessThan(1e-3);
  });
});
