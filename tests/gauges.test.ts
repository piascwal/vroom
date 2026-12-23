import { describe, expect, it } from 'vitest';
import { ticksOf } from '../src/render/gauge-bake';
import { SPEED_NEEDLE, SWEEP_S, TACH_NEEDLE, stepNeedle, sweepTarget } from '../src/render/gauge-needle';

/** Trajectoire d'une aiguille qui part de `from` vers `to`. */
function run(spec: typeof TACH_NEEDLE, from: number, to: number, seconds: number, dt = 1 / 60) {
  const n = { pos: from, vel: 0 }, path: number[] = [];
  for (let t = 0; t < seconds; t += dt) { stepNeedle(n, to, dt, spec); path.push(n.pos); }
  return path;
}

describe('aiguilles', () => {
  it('rejoignent la valeur exacte, avec un dépassement à peine visible', () => {
    for (const spec of [TACH_NEEDLE, SPEED_NEEDLE]) {
      const path = run(spec, 0.2, 0.7, 1.5);
      expect(path.at(-1)).toBeCloseTo(0.7, 4);
      expect(Math.max(...path)).toBeLessThan(0.7 + 0.5 * 0.05);
    }
  });

  it('le compte-tours a rattrapé un coup de gaz en moins de 0,15 s', () => {
    expect(run(TACH_NEEDLE, 0.1, 0.9, 0.15).at(-1)).toBeGreaterThan(0.85);
  });

  it('restent entre leurs butées et y rebondissent, même à 20 images/s', () => {
    for (const dt of [1 / 120, 1 / 60, 0.05]) {
      const down = run(TACH_NEEDLE, 1, 0, 1, dt);
      expect(Math.min(...down)).toBeGreaterThanOrEqual(0);
      expect(down.at(-1)).toBeCloseTo(0, 3);
      expect(Math.max(...run(TACH_NEEDLE, 0, 5, 1, dt))).toBeLessThanOrEqual(1.012);
    }
  });

  it('balayent toute l\'échelle à l\'allumage puis rendent la main', () => {
    expect(sweepTarget(0)).toBe(0);
    expect(sweepTarget(SWEEP_S * 0.55)).toBeCloseTo(1, 6);
    expect(sweepTarget(SWEEP_S)).toBeNull();
  });
});

describe('graduations', () => {
  it('vont de zéro au fond d\'échelle, un grand trait par chiffre', () => {
    for (const dense of [true, false]) for (const spec of [
      { max: 240, majorStep: 20, redlineStart: null, isSpeed: true },
      { max: 6000, majorStep: 1000, redlineStart: 5300, isSpeed: false },
      { max: 10000, majorStep: 1000, redlineStart: 9000, isSpeed: false },
    ]) {
      const ticks = ticksOf(spec, dense);
      expect(ticks[0]).toEqual({ value: 0, kind: 'major' });
      expect(ticks.at(-1)).toEqual({ value: spec.max, kind: 'major' });
      expect(ticks.filter(t => t.kind === 'major')).toHaveLength(spec.max / spec.majorStep + 1);
    }
  });
});
