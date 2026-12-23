// Champ d'étoiles des scènes sans air (Espace, Lune) ; demande `float hash(vec2)`.
// `cell` : pas de la grille (rad), `share` : part des cases habitées, `px` : angle d'un pixel.
export const STARS = /* glsl */ `
vec3 stars(vec2 sphere, float cell, float share, float px, float seed) {
  vec2 g = sphere / cell, id = floor(g), at = vec2(hash(id + seed), hash(id + seed + 7.3)) * 0.7 + 0.15;
  float r = hash(id + seed + 3.1), m = hash(id + seed + 11.7);
  if (r > share) return vec3(0);
  float d = length((g - id - at) * cell * vec2(cos(sphere.y), 1.0)) / px, power = 0.10 + 0.9 * pow(m, 6.0), t = hash(id + seed + 5.0);
  vec3 hue = t < 0.5 ? mix(vec3(0.66, 0.80, 1.2), vec3(1), t * 2.0) : mix(vec3(1), vec3(1.25, 0.86, 0.56), t * 2.0 - 1.0);
  return hue * power * (exp(-d * d / (0.7 + 1.2 * power)) + 0.06 * power * exp(-d * 0.42));
}
`;
