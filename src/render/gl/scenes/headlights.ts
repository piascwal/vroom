// Phares de la voiture, pour les scènes de nuit : à ajouter au champ `light` d'un `Look`.
export const HEADLIGHTS = /* glsl */ `
const vec3 LAMP = vec3(2.9, 2.62, 2.15);
// Éclairement des phares en un point : large nappe devant la voiture, qui monte un peu dans les arbres.
// La source est presque dans l'axe du regard, ses ombres restent cachées derrière les objets.
vec3 headlights(vec3 p) {
  vec3 v = p - vec3(0.0, 0.65, -0.5);
  float d = length(v), az = atan(v.x, max(v.z, 0.01)), el = v.y / d;
  float across = exp(-az * az / 0.11) + 0.28 * exp(-az * az / 0.60);
  float above = max(el - 0.01, 0.0), below = max(-el - 0.05, 0.0);
  float along = exp(-above * above / 0.055) * exp(-below * below / 0.055);
  return LAMP * across * along / (1.0 + d * d / 380.0) * (1.0 - smoothstep(90.0, 210.0, d));
}
`;
