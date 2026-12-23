// Lune : un chemin tassé dans la poussière, entre les cratères, sous un ciel noir où brille la Terre.
import type { SceneSpec } from '../road-scene';
import { fbm2 } from '../noise';
import { blob, type P3 } from '../solids';
import { MOON_LOOK } from './moon-look';
import { ROCKS, groundHeight, rocksOf } from './moon-terrain';
import moonUrl from '../../../assets/lune.webp';

const RANGE = [70, 260, 520], DETAIL: [number, number][] = [[6, 9], [12, 18], [22, 32]];

export function createScene(): SceneSpec {
  return {
    look: MOON_LOOK,
    sun: { az: -100 * Math.PI / 180, el: 17 * Math.PI / 180 },
    follow: 0.2,                                      // la Terre reste devant : sa lumière doit y rester aussi
    panorama: { url: moonUrl, height: 0 },            // l'horizon et le disque de la Terre, lus par moon-look.ts
    ground: groundHeight,
    plants: [], plantsOf: () => [],
    solids: Array.from({ length: ROCKS }, (_, kind) => ({ mesh: rock(kind), range: RANGE[kind], shadow: true, spotsOf: (chunk: number) => rocksOf(chunk).filter(r => r.kind === kind) })),
    shadow: { half: 46, depth: 170, rise: 16 },
    particles: { count: 0, tint: [1, 1, 1], fall: 0 },
  };
}

/** Bloc anguleux : une sphère taillée par quelques plans, puis érodée. */
function rock(kind: number): Float32Array {
  const r = (k: number): number => { const v = Math.sin((kind + 2) * 57.3 + k * 31.7) * 43758.5453; return v - Math.floor(v); };
  const cuts = Array.from({ length: 11 }, (_, i) => { const u = r(i) * 2 - 1, a = r(i + 20) * Math.PI * 2, s = Math.sqrt(1 - u * u); return { n: [s * Math.cos(a), u, s * Math.sin(a)], at: 0.62 + 0.24 * r(i + 40) }; });
  return blob(...DETAIL[kind], d => {
    let h = 1.05;
    for (const { n, at } of cuts) { const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c > 0.1) h = Math.min(h, at / c); }
    h *= 0.88 + 0.24 * fbm2(d[0] * 2.2 + d[1] * 1.3 + 5 * kind, d[2] * 2.2 - d[1] * 1.7, 4, 90 + kind);
    return [d[0] * h * 1.2, d[1] * h * 0.85, d[2] * h] as P3;
  });
}
