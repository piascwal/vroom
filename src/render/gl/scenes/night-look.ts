// Matières et lumière de la scène Nuit (voir `Look` dans shaders.ts).
// Deux lumières : la lune, qui porte les ombres (« uSun »), et les phares de la voiture.
import type { Look } from '../shaders';

export const NIGHT_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(0.24, 0.34, 0.54), SKY = vec3(0.026, 0.041, 0.078), HAZE = vec3(0.019, 0.031, 0.060);
const float HAZE_DIST = 620.0;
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
`,

  sky: /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// étoiles : au plus une par case, d'un diamètre constant à l'écran
vec3 stars(vec2 sphere, float cell, float share, float px, float seed) {
  vec2 g = sphere / cell, id = floor(g), at = vec2(hash(id + seed), hash(id + seed + 7.3)) * 0.7 + 0.15;
  float r = hash(id + seed + 3.1), m = hash(id + seed + 11.7);
  if (r > share) return vec3(0);
  float d = length((g - id - at) * cell * vec2(cos(sphere.y), 1.0)) / px, power = 0.10 + 0.9 * pow(m, 5.0);
  float blink = 0.85 + 0.15 * sin(uTime * (1.5 + 3.0 * r / share) + m * 60.0);
  vec3 hue = mix(vec3(0.72, 0.84, 1.15), vec3(1.15, 0.92, 0.70), hash(id + seed + 5.0));
  return hue * power * blink * (exp(-d * d / (0.7 + 1.1 * power)) + 0.05 * power * exp(-d * 0.5));
}
float density(vec2 p) {
  return texture(uNoise, p).b * 0.52 + texture(uNoise, p * 2.7 + 0.21).b * 0.28 + texture(uNoise, p * 6.3 + 0.57).b * 0.20;
}
vec3 skyColor(vec2 q, vec3 dir) {
  float up = max(dir.y, 0.0), s = max(dot(dir, uSun), 0.0), ang = acos(min(s, 1.0));
  vec3 sky = mix(vec3(0.0055, 0.0100, 0.0270), vec3(0.022, 0.040, 0.086), exp(-up * 4.2));
  sky = mix(sky, HAZE * 1.7, exp(-up * 14.0) * 0.8);
  vec2 sphere = vec2(atan(dir.x, dir.z) + uHeading, asin(clamp(dir.y, -1.0, 1.0)));
  // voie lactée : une bande oblique, poussières comprises
  float band = (sphere.x + 0.35) * 0.80 - (sphere.y - 0.25) * 0.75;
  float milky = exp(-band * band / 0.030) * (0.35 + 1.1 * texture(uNoise, sphere * vec2(0.6366, 0.9)).b) * smoothstep(0.30, 0.62, texture(uNoise, sphere * vec2(1.2732, 1.7) + 0.3).b + 0.22);
  float clear = smoothstep(0.02, 0.22, up) * (1.0 - 0.75 * exp(-ang * 5.0));
  sky += vec3(0.030, 0.034, 0.052) * milky * clear;
  float px = uPixel / uCam.x;
  vec3 st = stars(sphere, 0.0314159, 0.42, px, 1.0) + stars(sphere, 0.0125664, 0.16 + 0.35 * clamp(milky, 0.0, 1.0), px, 40.0) * 0.45;
  // nuages fins, ourlés par la lune
  float ca = cos(uHeading), sa = sin(uHeading);
  vec2 w = vec2(dir.x * ca + dir.z * sa, dir.z * ca - dir.x * sa) / (up + 0.10), drift = vec2(uTime * 0.0006, 0.0);
  vec2 p = w * vec2(0.022, 0.050) + 0.47 + drift, to = normalize(vec2(uSun.x * ca + uSun.z * sa, uSun.z * ca - uSun.x * sa)) * vec2(0.012, 0.024);
  float broad = (texture(uNoise, w * 0.0075 + 0.11 + drift).b - 0.5) * 0.6, d0 = density(p) + broad, d1 = density(p + to) + broad;
  float cloud = smoothstep(0.54, 0.80, d0) * smoothstep(0.02, 0.10, up);
  float lit = clamp(0.40 + (d0 - d1) * 4.0, 0.0, 1.0), near = exp(-ang * 4.0);
  vec3 silver = mix(vec3(0.024, 0.036, 0.066), vec3(0.42, 0.49, 0.62), near * (0.35 + 0.65 * lit));
  sky += st * clear * (1.0 - cloud) * 1.5;
  // lune presque pleine : mers sombres, bord droit légèrement mangé
  const float R = 0.0135;
  float inside = 1.0 - smoothstep(R - px * 1.2, R + px * 0.4, ang);
  if (ang < R * 1.2) {
    vec3 side = normalize(cross(vec3(0, 1, 0), uSun)), top = cross(uSun, side);
    vec2 m = vec2(dot(dir, side), dot(dir, top)) / R;
    float maria = texture(uNoise, m * 0.11 + vec2(0.31, 0.64)).b * 0.7 + texture(uNoise, m * 0.33 + 0.2).b * 0.3;
    float round = sqrt(max(0.0, 1.0 - dot(m, m)));
    vec3 face = vec3(1.55, 1.50, 1.36) * mix(0.42, 1.0, smoothstep(0.36, 0.60, maria)) * (0.72 + 0.28 * round) * smoothstep(-0.10, 0.35, round - 0.55 * m.x + 0.15);
    sky = mix(sky, face, inside);
  }
  sky += vec3(0.30, 0.38, 0.52) * (exp(-max(ang - R, 0.0) * 24.0) * 0.34 + exp(-ang * 6.0) * 0.12) * (1.0 - inside);
  return mix(sky, silver, cloud * 0.72);
}
`,

  ground: /* glsl */ `
in vec3 vPos; in vec3 vNormal; in float vForest;
void main() {
  float d = length(vPos - vec3(0, uCam.y, 0)), ax = abs(vPos.x);
  vec2 w = vec2(vPos.x, vPos.z + uS);
  vec4 n1 = texture(uNoise, w / 32.0), n2 = texture(uNoise, w.yx / 8.0 + 0.3), n3 = texture(uNoise, w / 1.5);
  float near = exp(-d / 40.0);
  vec3 albedo = mix(vec3(0.075, 0.105, 0.036), vec3(0.150, 0.135, 0.060), smoothstep(0.35, 0.72, n1.b));
  albedo = mix(albedo, vec3(0.060, 0.048, 0.030), vForest * 0.75);
  albedo *= 0.55 + 0.90 * mix(n2.b, n3.b, 0.5 * near + 0.2);
  float verge = 1.0 - smoothstep(4.7, 5.5, ax + (n2.b - 0.5) * 1.1 + (n3.b - 0.5) * 0.5);
  albedo = mix(albedo, vec3(0.13, 0.115, 0.095) * (0.55 + 0.9 * n3.a), verge);
  vec2 slope = (n2.rg - 0.5) * 1.1 + (n3.rg - 0.5) * 0.9 * near;
  vec3 n = normalize(normalize(vNormal) + vec3(slope.x, 0, slope.y));
  float sh = sunlight(vPos, 0.0005) * (1.0 - 0.6 * vForest * smoothstep(60.0, 130.0, d));
  float moon = max(dot(n, uSun), 0.0) + 0.10 * (1.0 - verge);
  vec3 c = albedo * (SUN * moon * sh * 1.7 + SKY * (0.62 + 0.38 * n.y) * mix(0.7, 1.0, n1.b) * (1.0 - 0.5 * vForest)
    + headlights(vPos) * (0.55 + 0.35 * dot(n, normalize(vec3(0, 0.65, 0) - vPos))));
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
  vec3 base = vec3(0.070, 0.069, 0.068) * (0.74 + 0.56 * mid.b) * (0.35 + 1.3 * mix(0.5, grit.a, 0.35 + 0.65 * near));
  float lane = min(abs(ax - 1.05), abs(ax - 2.55)), track = exp(-lane * lane / 0.12);
  base *= 1.0 - 0.20 * track;
  float crack = abs(texture(uNoise, w / 8.0 + 0.6).b - 0.5);
  base *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.005 + fwidth(crack), crack)) * smoothstep(0.45, 0.7, wide.b) * near;
  float wear = smoothstep(0.10, 0.36, mid.b * 0.55 + grit.a * 0.45);
  float along = mod(s, 12.0), fw = fwidth(s) * 0.75 + 0.01;
  float dash = band(ax, -1.0, 0.075) * smoothstep(-fw, fw, along) * (1.0 - smoothstep(3.0 - fw, 3.0 + fw, along));
  float paint = max(dash, band(ax, 3.50, 3.65)) * wear * 0.94;
  float dust = smoothstep(3.7, 4.6, ax + (mid.b - 0.5) * 1.1 + (grit.b - 0.5) * 0.6);
  base = mix(base, vec3(0.115, 0.100, 0.080) * (0.6 + 0.8 * grit.a), dust * 0.7);
  base = mix(base, vec3(0.42, 0.42, 0.41), paint);
  vec2 slope = (grit.rg - 0.5) * 0.45 * near + (mid.rg - 0.5) * 0.10;
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  float sh = sunlight(vPos, 0.0005);
  // billes de verre de la peinture : elles renvoient les phares vers le conducteur
  float back = 0.62 + paint * (0.9 + d * 0.035);
  vec3 c = base * (SUN * max(dot(n, uSun), 0.0) * sh * 1.6 + SKY * 0.95 + headlights(vPos) * back);
  // lueur de la lune, étirée par le grain du bitume
  vec3 v = normalize(vec3(0, uCam.y, 0) - vPos);
  float fres = 0.04 + 0.96 * pow(1.0 - max(v.y, 0.0), 5.0);
  float across = acos(clamp(dot(normalize(-v.xz + 1e-4), normalize(uSun.xz)), -1.0, 1.0));
  c += SUN * exp(-across * across / 0.020) * fres * (0.4 + 0.6 * track) * (0.6 + 0.8 * grit.b) * (1.0 - dust * 0.7) * 0.42 * mix(0.08, 1.0, sh);
  c += vec3(0.022, 0.034, 0.062) * fres * 0.6;
  float a = 1.0 - smoothstep(4.35, 4.70, ax + (mid.b - 0.5) * 0.5);
  color = vec4(encode(haze(c, d)), a);
}`,

  leaf: /* glsl */ `
// atlas : à gauche la branche de sapin ; à droite les feuilles (en haut) et les herbes (en bas)
vec4 leaf(vec2 uv, vec3 n, out float thin) {
  thin = 0.0;
  if (uv.x > 1.5) return vec4(0.075, 0.056, 0.042, 1);
  vec4 t = texture(uLeaf, vec2(uv.x, 1.0 - uv.y));
  float light = t.r / max(t.a, 0.01);
  if (uv.x < 0.5) return vec4(mix(vec3(0.022, 0.040, 0.022), vec3(0.085, 0.130, 0.058), light), t.a);
  if (uv.y < 0.5) { thin = 1.0; return vec4(mix(vec3(0.060, 0.080, 0.026), vec3(0.200, 0.205, 0.085), light), t.a); }
  thin = 0.4;
  return vec4(mix(vec3(0.020, 0.034, 0.010), vec3(0.090, 0.125, 0.036), light), t.a);
}
`,

  leafLight: /* glsl */ `
vec3 leafLight(vec3 albedo, vec3 n, float ao, float sh, float thin) {
  vec3 lamps = headlights(gPos);
  if (thin > 0.7) return albedo * (SUN * sh * ao * 0.45 + SKY * (0.25 + 0.75 * ao) + lamps * (0.15 + 0.85 * ao) * 1.0);
  // la lune, presque en face, ourle les houppiers ; les phares les éclairent de face
  float rim = smoothstep(-0.30, 0.95, dot(n, uSun)), front = clamp(dot(n, normalize(vec3(0, 0.65, 0) - gPos)) * 0.6 + 0.4, 0.0, 1.0);
  return albedo * (SUN * rim * (0.35 + 0.65 * sh) * mix(0.35, 1.0, ao) * 2.6 + SKY * mix(0.35, 1.0, ao) * (0.65 + 0.35 * n.y) * 1.6 + lamps * front * mix(0.25, 1.0, ao) * 2.3);
}
`,

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal;
void main() {
  vec3 n = normalize(vNormal), lamps = headlights(vPos), albedo = vec3(0.62);
  float d = length(vPos - vec3(0, uCam.y, 0)), gem = 0.0;
  if (uKind < 0.5) {
    // balise : bande sombre en haut, catadioptre tourné vers la voiture
    albedo = mix(vec3(0.62), vec3(0.035), step(0.68, vLocal.y) * step(vLocal.y, 0.93));
    gem = step(abs(vLocal.x), 0.034) * step(abs(vLocal.y - 0.82), 0.075) * step(vLocal.z, 0.0);
  } else {
    albedo = vec3(0.30);
    gem = step(n.z, -0.5) * step(abs(vLocal.x), 0.045) * step(0.008, vLocal.y);
  }
  float sh = sunlight(vPos + vNormal * 0.03, 0.0005);
  vec3 c = albedo * (SUN * max(dot(n, uSun), 0.0) * sh * 1.5 + SKY * (0.6 + 0.4 * n.y) + lamps * (0.25 + 0.75 * max(-n.z, 0.0)));
  vec3 tint = uKind < 0.5 && vPos.x > 0.0 ? vec3(1.0, 0.42, 0.06) : vec3(1.0, 0.90, 0.68);
  c = mix(c, tint * (0.25 + 1.6 * exp(-d / 60.0)), gem);
  color = vec4(encode(haze(c, d)), 1);
}`,
};
