// Matières et lumière de la scène Coucher de soleil (voir `Look` dans shaders.ts).
// Tout est vu à contre-jour : ce qui compte est la lumière qui traverse et celle qui rase.
import type { Look } from '../shaders';

export const SUNSET_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(4.6, 2.05, 0.72), SKY = vec3(0.44, 0.38, 0.50), HAZE = vec3(1.02, 0.45, 0.22);
const float HAZE_DIST = 1250.0;
// part de la lumière qui vient vers l'œil à travers les brins et les feuilles
float backlight() { return 0.30 + 0.70 * max(uSun.z, 0.0); }
`,

  sky: /* glsl */ `
float density(vec2 p) {
  return texture(uNoise, p).b * 0.55 + texture(uNoise, p * vec2(2.3, 2.9) + 0.21).b * 0.27 + texture(uNoise, p * vec2(5.1, 6.7) + 0.57).b * 0.18;
}
vec3 skyColor(vec2 q, vec3 dir) {
  float up = max(dir.y, 0.0), s = max(dot(dir, uSun), 0.0);
  float side = pow(s * 0.5 + 0.5, 6.0);                       // 1 vers le soleil, 0 à l'opposé
  vec3 low = mix(vec3(0.46, 0.27, 0.34), vec3(1.70, 0.60, 0.15), side);
  vec3 mid = mix(vec3(0.24, 0.17, 0.34), vec3(0.86, 0.265, 0.20), side);
  vec3 high = mix(vec3(0.055, 0.050, 0.155), vec3(0.135, 0.080, 0.22), side);
  vec3 sky = mix(high, mid, exp(-up * up * 34.0));
  sky = mix(sky, low, exp(-up * 10.5));
  // nuages en bancs, posés sur un plafond plat ; le soleil les éclaire par-dessous
  float ca = cos(uHeading), sa = sin(uHeading);
  vec2 w = vec2(dir.x * ca + dir.z * sa, dir.z * ca - dir.x * sa) / (up + 0.10);
  vec2 drift = vec2(uTime * 0.0005, 0.0), p = w * vec2(0.024, 0.062) + 0.31 + drift;
  float broad = texture(uNoise, w * 0.0075 + 0.63 + drift).b;
  float d0 = density(p) + (broad - 0.5) * 0.55;
  vec2 to = normalize(vec2(uSun.x * ca + uSun.z * sa, uSun.z * ca - uSun.x * sa)) * vec2(0.010, 0.024);
  float d1 = density(p + to) + (broad - 0.5) * 0.55;
  float cloud = smoothstep(0.50, 0.74, d0) * smoothstep(0.015, 0.09, up);
  float lit = clamp(0.55 + (d0 - d1) * 5.0 - (d0 - 0.60) * 1.5, 0.0, 1.0);
  vec3 ember = mix(vec3(0.80, 0.27, 0.27), vec3(2.6, 0.86, 0.24), side), dusk = mix(vec3(0.105, 0.080, 0.18), vec3(0.30, 0.125, 0.19), side);
  sky = mix(sky, mix(dusk, ember, lit * lit), cloud * 0.88);
  float wisp = smoothstep(0.55, 0.95, texture(uNoise, vec2(w.x * 0.012 + w.y * 0.004, w.y * 0.09) + 0.77 + drift).b);
  sky += ember * wisp * 0.16 * smoothstep(0.03, 0.15, up);
  // disque et halo
  float ang = acos(min(dot(dir, uSun), 1.0));
  sky += vec3(9.0, 5.6, 2.4) * (1.0 - smoothstep(0.0125, 0.0150, ang));
  sky += SUN * (exp(-ang * 26.0) * 0.55 + exp(-ang * 7.0) * 0.16);
  return sky;
}
`,

  ground: /* glsl */ `
in vec3 vPos; in vec3 vNormal; in float vForest;     // vForest : pré fauché
void main() {
  float d = length(vPos - vec3(0, uCam.y, 0)), ax = abs(vPos.x);
  vec2 w = vec2(vPos.x, vPos.z + uS);
  vec4 n1 = texture(uNoise, w / 32.0), n2 = texture(uNoise, w.yx / 8.0 + 0.3), n3 = texture(uNoise, w / 1.5);
  float near = exp(-d / 40.0), mown = smoothstep(0.35, 0.65, vForest + (n2.b - 0.5) * 0.3);
  // herbes hautes et sèches, par plages plus ou moins vertes
  vec3 grass = mix(vec3(0.30, 0.185, 0.058), vec3(0.125, 0.115, 0.036), smoothstep(0.35, 0.72, n1.b));
  grass *= 0.62 + 0.76 * mix(n2.b, n3.b, 0.5 * near + 0.2);
  // chaume : des andains tous les 3 m, parallèles à la route
  float row = abs(fract(w.x / 3.0 + (n1.b - 0.5) * 0.25) - 0.5) * 2.0, soft = clamp(fwidth(w.x / 3.0) * 1.6, 0.0, 1.0);
  vec3 stubble = mix(vec3(0.44, 0.285, 0.105), vec3(0.27, 0.165, 0.060), mix(smoothstep(0.45, 0.85, row), 0.4, soft));
  stubble *= 0.70 + 0.60 * mix(n2.b, n3.a * 0.6 + n3.b * 0.4, 0.75 * near + 0.1);
  vec3 albedo = mix(grass, stubble, mown);
  // accotement : terre et gravier
  float verge = 1.0 - smoothstep(4.7, 5.5, ax + (n2.b - 0.5) * 1.1 + (n3.b - 0.5) * 0.5);
  albedo = mix(albedo, vec3(0.20, 0.140, 0.092) * (0.55 + 0.9 * n3.a), verge);
  vec2 slope = (n2.rg - 0.5) * 1.1 + (n3.rg - 0.5) * 0.9 * near;
  vec3 n = normalize(normalize(vNormal) + vec3(slope.x, 0, slope.y));
  float sh = sunlight(vPos, 0.0004);
  // les brins dressés prennent la lumière rasante bien mieux qu'un sol nu
  float blades = (1.0 - verge * 0.8) * backlight() * mix(0.21, 0.17, mown);
  float sun = max(dot(n, uSun), 0.0) * 0.85 + blades * (0.55 + 0.9 * n3.b);
  vec3 c = albedo * (SUN * sun * sh + SKY * (0.62 + 0.38 * n.y) * mix(0.72, 1.0, n1.b) * 0.80);
  color = vec4(encode(haze(c, d)), 1);
}`,

  road: /* glsl */ `
in vec3 vPos;
float band(float x, float a, float b) { float w = fwidth(x) * 0.75 + 0.004; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
void main() {
  float x = vPos.x, ax = abs(x), s = vPos.z + uS, d = length(vPos - vec3(0, uCam.y, 0));
  vec2 w = vec2(x, s);
  vec4 grit = texture(uNoise, w / 2.0), mid = texture(uNoise, w / 4.0 + 0.17), wide = texture(uNoise, vec2(x / 8.0, s / 32.0));
  float near = exp(-d / 22.0);
  // enrobé vieilli, plus lisse et plus sombre sous les roues
  vec3 base = vec3(0.080, 0.070, 0.066) * (0.74 + 0.56 * mid.b) * (0.40 + 1.2 * mix(0.5, grit.a, 0.35 + 0.65 * near));
  float lane = min(abs(ax - 1.05), abs(ax - 2.55)), track = exp(-lane * lane / 0.12);
  base *= 1.0 - 0.22 * track;
  float crack = abs(texture(uNoise, w / 8.0 + 0.6).b - 0.5);
  float seam = (1.0 - smoothstep(0.0, 0.005 + fwidth(crack), crack)) * smoothstep(0.45, 0.7, wide.b);
  base *= 1.0 - 0.35 * seam * near;
  float wear = smoothstep(0.12, 0.40, mid.b * 0.55 + grit.a * 0.45);
  float along = mod(s, 12.0), fw = fwidth(s) * 0.75 + 0.01;
  float dash = band(ax, -1.0, 0.075) * smoothstep(-fw, fw, along) * (1.0 - smoothstep(3.0 - fw, 3.0 + fw, along));
  float paint = max(dash, band(ax, 3.50, 3.65)) * wear * 0.92;
  base = mix(base, vec3(0.62, 0.58, 0.52), paint);
  // poussière et paille poussées sur les bords
  float dust = smoothstep(3.6, 4.6, ax + (mid.b - 0.5) * 1.1 + (grit.b - 0.5) * 0.6);
  base = mix(base, vec3(0.24, 0.165, 0.10) * (0.6 + 0.8 * grit.a), dust * 0.85);
  vec2 slope = (grit.rg - 0.5) * 0.45 * near + (mid.rg - 0.5) * 0.10;
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  float sh = sunlight(vPos, 0.0004);
  vec3 c = base * (SUN * (max(dot(n, uSun), 0.0) + 0.05) * sh * 1.15 + SKY * 0.95);
  // traînée du soleil : les facettes du bitume, prises en enfilade, l'étirent vers la voiture
  vec3 v = normalize(vec3(0, uCam.y, 0) - vPos), r = vec3(-v.x, v.y, -v.z);
  float fres = 0.04 + 0.96 * pow(1.0 - max(v.y, 0.0), 5.0);
  vec2 rh = normalize(r.xz + 1e-4), sunh = normalize(uSun.xz);
  float across = acos(clamp(dot(rh, sunh), -1.0, 1.0));
  float streak = exp(-across * across / 0.022) + 0.30 * exp(-across * across / 0.16);
  float polish = (0.55 + 0.45 * track) * (0.55 + 0.9 * grit.b * near + 0.45 * (1.0 - near)) * (1.0 - dust * 0.7) * (1.0 - paint * 0.4);
  c += SUN * streak * fres * polish * 0.62 * mix(0.10, 1.0, sh);
  c += vec3(0.62, 0.33, 0.30) * fres * 0.40 * polish * mix(0.6, 1.0, sh);
  float a = 1.0 - smoothstep(4.35, 4.70, ax + (mid.b - 0.5) * 0.5);
  color = vec4(encode(haze(c, d)), a);
}`,

  leaf: /* glsl */ `
// moitié gauche de la texture : feuillages ; moitié droite : herbes (translucidité forte)
vec4 leaf(vec2 uv, vec3 n, out float thin) {
  thin = 0.0;
  if (uv.x > 1.5) return vec4(0.105, 0.060, 0.038, 1);
  vec4 t = texture(uLeaf, vec2(uv.x, 1.0 - uv.y));
  float light = t.r / max(t.a, 0.01);
  if (uv.x > 0.5) { thin = 1.0; return vec4(mix(vec3(0.20, 0.120, 0.036), vec3(0.56, 0.37, 0.14), light), t.a); }
  thin = 0.35;
  return vec4(mix(vec3(0.018, 0.022, 0.009), vec3(0.100, 0.100, 0.030), light), t.a);
}
`,

  leafLight: /* glsl */ `
vec3 leafLight(vec3 albedo, vec3 n, float ao, float sh, float thin) {
  float ndl = dot(n, uSun);
  if (thin > 0.7) return albedo * (SUN * sh * ao * ao * backlight() * 0.62 + SKY * (0.25 + 0.75 * ao) * 0.75);
  // houppiers : le bord tourné vers le soleil s'allume, le cœur reste en silhouette
  float rim = smoothstep(-0.45, 0.95, ndl);
  vec3 through = vec3(0.075, 0.052, 0.009) * thin * 1.7 * rim * rim * backlight();
  return (albedo * rim * mix(0.25, 1.0, ao) * 1.1 + through * ao) * SUN * sh + albedo * SKY * mix(0.25, 1.0, ao) * (0.65 + 0.35 * n.y) * 1.7;
}
`,

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal;
void main() {
  vec3 n = normalize(vNormal);
  float d = length(vPos - vec3(0, uCam.y, 0)), near = exp(-d / 30.0);
  // botte de foin : paille enroulée, spirale visible sur les faces
  vec2 q = vec2(vLocal.z, vLocal.y - 0.7275);
  float r = length(q), turn = atan(q.y, q.x), face = smoothstep(0.50, 0.56, abs(vLocal.x)) * (1.0 - smoothstep(0.68, 0.74, r));
  vec4 fibre = mix(texture(uNoise, vec2(vLocal.x * 0.10, turn * 0.9)), texture(uNoise, vec2(r * 1.5 + turn * 0.012, turn * 0.14)), face);
  float coil = 0.5 + 0.5 * sin((r * 15.0 + turn / 6.2832) * 6.2832 + fibre.b * 3.0);
  vec3 albedo = vec3(0.47, 0.305, 0.115) * (0.45 + 1.0 * fibre.b) * (0.75 + 0.5 * mix(0.5, fibre.a, near));
  albedo *= mix(1.0, 0.60 + 0.50 * coil, face * mix(0.4, 1.0, near));
  float twine = 1.0 - smoothstep(0.004, 0.012, abs(abs(fract(vLocal.x * 5.0) - 0.5) - 0.25) * 0.2);
  albedo *= 1.0 - 0.30 * twine * (1.0 - face) * near;
  n = normalize(n + (vec3(fibre.rg, 0.5) - 0.5) * 0.7);
  float sh = sunlight(vPos + vNormal * 0.12 + uSun * 0.25, 0.0002);
  // la frange de paille du pourtour s'embrase à contre-jour
  vec3 v = normalize(vec3(0, uCam.y, 0) - vPos);
  float fringe = pow(1.0 - abs(dot(normalize(vNormal), v)), 3.0) * smoothstep(-0.3, 0.4, dot(vNormal, uSun) + 0.2);
  float ao = 0.35 + 0.65 * smoothstep(0.0, 0.6, vLocal.y);
  vec3 c = albedo * (SUN * (max(dot(n, uSun), 0.0) + fringe * backlight() * 0.8) * sh + SKY * (0.62 + 0.38 * n.y) * ao);
  color = vec4(encode(haze(c, d)), 1);
}`,

  glare: /* glsl */ `
vec3 glare(vec3 dir) {
  float ang = acos(clamp(dot(dir, uSun), -1.0, 1.0));
  return vec3(1.0, 0.44, 0.13) * (exp(-ang * 11.0) * 0.40 + exp(-ang * 3.6) * 0.15);
}`,
};
