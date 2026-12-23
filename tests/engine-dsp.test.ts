import { describe, expect, it } from 'vitest';
import { EngineVoice } from '../src/audio/engine-dsp';
import { ENGINES } from '../src/engine/profiles';

const SR = 44100;

function render(key: string, rpm: number, load: number, seconds: number, seed = 1, warm = 0.5, extra: { boost?: number } = {}) {
  const v = new EngineVoice(SR, seed);
  v.setProfile(ENGINES[key]);
  const L = new Float32Array(128), R = new Float32Array(128);
  for (let i = 0; i < (warm * SR) / 128; i++) v.render(L, R, { rpm, load, ...extra });
  const n = Math.round((seconds * SR) / 128) * 128, out = new Float64Array(n);
  for (let i = 0; i < n / 128; i++) {
    v.render(L, R, { rpm, load, ...extra });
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
    // à vilebrequin plat chaque banc s'allume régulièrement, à la moitié de la fréquence
    // d'allumage ; les quarts n'apparaissent que si les bancs reçoivent à intervalles inégaux
    const uneven = (key: string) => {
      const rpm = 3000, fire = (rpm / 120) * 8, x = render(key, rpm, 1, 1.5);
      let odd = 0, full = 0;
      for (let k = 1; k <= 4; k++) { odd += power(x, (k - 0.75) * fire) + power(x, (k - 0.25) * fire); full += power(x, k * fire); }
      return odd / full;
    };
    expect(uneven('v8')).toBeGreaterThan(uneven('ferrari') * 2);
  });

  it('n\'est pas un bourdon : en charge, le timbre s\'étend bien au-delà du fondamental', () => {
    // sur de vrais enregistrements, la bande 500-2000 Hz est à moins de 12 dB de la bande la
    // plus forte ; l'ancienne version la laissait 20 dB en dessous
    for (const key of ['v8', 'ferrari', 'porsche', 'v12', 'lambo', 'bugatti']) {
      const rpm = 4000, cycle = rpm / 120, x = render(key, rpm, 1, 1);
      let low = 0, mid = 0;
      for (let f = cycle; f < 2000; f += cycle) { if (f < 500) low += power(x, f); else mid += power(x, f); }
      expect(10 * Math.log10(mid / low), key).toBeGreaterThan(-12);
    }
  });

  it('se troue au rupteur, et cogne plus fort sous nitro', () => {
    const v = new EngineVoice(SR, 3), rpm = 6000, L = new Float32Array(128), R = new Float32Array(128);
    v.setProfile(ENGINES.v8);
    const level = (blocks: number, cut: number) => {
      let e = 0;
      for (let i = 0; i < blocks; i++) { v.render(L, R, { rpm, load: 1, cut }); for (const s of L) e += s * s; }
      return Math.sqrt(e / (blocks * 128));
    };
    level(200, 0);
    const lit = level(60, 0);
    level(8, 2); // la ligne se vide
    expect(level(8, 2)).toBeLessThan(lit * 0.5);
    expect(level(60, 0)).toBeGreaterThan(lit * 0.9);
    expect(rms(render('v8', rpm, 1, 0.5, 1, 0.5, { boost: 1 }))).toBeGreaterThan(rms(render('v8', rpm, 1, 0.5)) * 1.15);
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
