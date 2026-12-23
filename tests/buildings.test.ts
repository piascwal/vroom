import { describe, expect, it } from 'vitest';
import { BAY, MATTER, PLANS, buildingMesh, heightOf } from '../src/render/gl/buildings';

describe('immeubles de la scène Ville', () => {
  const meshes = PLANS.map((_, kind) => buildingMesh(kind));

  it('marque chaque sommet d\'une matière connue', () => {
    const known = new Set<number>(Object.values(MATTER));
    for (const mesh of meshes) for (let i = 0; i < mesh.length; i += 6) expect(known.has(Math.round(Math.hypot(mesh[i + 3], mesh[i + 4], mesh[i + 5]) * 1000) / 1000)).toBe(true);
  });

  it('cale les façades sur la trame des fenêtres', () => {
    PLANS.forEach((plan, kind) => {
      const bay = BAY[plan.style], mesh = meshes[kind];
      for (let i = 0; i < mesh.length; i += 6) {
        if (Math.abs(Math.hypot(mesh[i + 3], mesh[i + 4], mesh[i + 5]) - MATTER.facade) > 0.01) continue;
        for (const v of [mesh[i], mesh[i + 2]]) expect(Math.abs(v / bay - Math.round(v / bay))).toBeLessThan(1e-3);
      }
    });
  });

  it('reste dans une emprise et un nombre de triangles raisonnables', () => {
    meshes.forEach((mesh, kind) => {
      let wide = 0, tall = 0;
      for (let i = 0; i < mesh.length; i += 6) { wide = Math.max(wide, Math.abs(mesh[i])); tall = Math.max(tall, mesh[i + 1]); }
      expect(wide).toBeLessThan(18.5);
      expect(tall).toBeGreaterThan(heightOf(PLANS[kind]));
      expect(mesh.length / 18).toBeLessThan(8000);
    });
  });
});
