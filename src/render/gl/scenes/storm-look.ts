// Matières et lumière de la scène Orage (voir `Look` dans shaders.ts). Jour très sombre : la
// lumière vient du ciel couvert, des phares, et des éclairs (`uFlash`).
import type { Look } from '../shaders';
import { HEADLIGHTS } from './headlights';

export const STORM_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(0.10, 0.12, 0.145), SKY = vec3(0.185, 0.222, 0.265), HAZE = vec3(0.100, 0.120, 0.145), BOLT = vec3(0.95, 1.10, 1.45);
const float HAZE_DIST = 330.0;
// lumière d'un éclair sur une surface : tout le ciel s'allume, un peu plus de son côté
vec3 bolt(vec3 n) { return BOLT * uFlash.x * (0.38 + 0.32 * n.y + 0.45 * max(dot(n, normalize(vec3(uFlash.y, 0.55, 1.0))), 0.0)); }
vec3 veil(vec3 c, float d) { return mix(c, HAZE + BOLT * uFlash.x * 0.12, 1.0 - exp(-pow(d / HAZE_DIST, 1.2))); }
` + HEADLIGHTS,

  sky: /* glsl */ `
float density(vec2 p) {
  return texture(uNoise, p).b * 0.50 + texture(uNoise, p * 2.7 + 0.21).b * 0.29 + texture(uNoise, p * 6.3 + 0.57).b * 0.21;
}
float jag(float y, float seed) {                    // tracé brisé, fixé par le numéro de l'éclair
  float v = 0.0, size = 0.050, step_ = 0.085;
  for (int k = 0; k < 4; k++) {
    float i = floor(y / step_), f = fract(y / step_);
    vec2 h = fract(sin(vec2(i, i + 1.0) * 127.1 + seed * 3.7 + float(k) * 31.0) * 43758.5453) - 0.5;
    v += mix(h.x, h.y, f) * size; size *= 0.48; step_ *= 0.42;
  }
  return v;
}
vec3 skyColor(vec2 q, vec3 dir) {
  float up = max(dir.y, 0.0);
  vec3 sky = mix(HAZE * 1.75, vec3(0.040, 0.048, 0.060), 1.0 - exp(-up * 6.5));
  float ca = cos(uHeading), sa = sin(uHeading);
  vec2 w = vec2(dir.x * ca + dir.z * sa, dir.z * ca - dir.x * sa) / (up + 0.085), drift = vec2(uTime * 0.0032, uTime * 0.0012);
  // deux étages : un plafond sombre et bourgeonnant, des lambeaux plus bas qui filent
  vec2 p = w * vec2(0.026, 0.044) + 0.31 + drift, to = vec2(0.010, 0.016);
  float broad = (texture(uNoise, w * 0.0085 + 0.73 + drift * 0.6).b - 0.5) * 0.75, d0 = density(p) + broad, d1 = density(p + to) + broad;
  float mass = smoothstep(0.30, 0.78, d0), relief = clamp(0.5 + (d0 - d1) * 3.4, 0.0, 1.0);
  vec3 cloud = mix(vec3(0.150, 0.172, 0.202), vec3(0.012, 0.015, 0.021), mass) * (0.35 + 1.35 * relief);
  sky = mix(sky, cloud, smoothstep(0.02, 0.16, up) * 0.95);
  float rag = density(w * vec2(0.060, 0.090) + 0.77 + drift * 3.0) + broad * 0.5;
  sky = mix(sky, vec3(0.022, 0.027, 0.035), smoothstep(0.60, 0.82, rag) * smoothstep(0.03, 0.12, up) * smoothstep(0.75, 0.30, up) * 0.75);
  // rideaux de pluie sous les nuages
  float az = atan(dir.x, dir.z) + uHeading, shaft = texture(uNoise, vec2(az * 0.47746, 0.13)).b * 0.6 + texture(uNoise, vec2(az * 1.9099 + up * 0.30, 0.63)).b * 0.4;
  sky = mix(sky, vec3(0.050, 0.060, 0.075), smoothstep(0.50, 0.72, shaft) * smoothstep(0.42, 0.10, up) * 0.65);
  if (uFlash.x > 0.0) {
    // l'éclair éclaire les nuages par l'intérieur, puis son trait, et une ou deux branches
    float x = q.x - uFlash.y, away = length(vec2(x, (q.y - 0.32) * 1.3));
    sky += BOLT * uFlash.x * (0.55 * exp(-away * 3.6) * (0.35 + 1.1 * mass) + 0.09 * (0.4 + relief));
    float px = uPixel / uCam.x, live = smoothstep(0.12, 0.40, uFlash.x);
    float main_ = abs(x - jag(q.y, uFlash.z)) / px, line = exp(-main_ * main_ / 3.2) * 3.5 + exp(-main_ * 0.16) * 0.38;
    for (int k = 0; k < 3; k++) {
      float n = float(k), from = 0.36 - 0.09 * n, side = fract(sin(uFlash.z + n * 9.1) * 437.5) < 0.5 ? -1.0 : 1.0, down = from - q.y;
      if (down < 0.0 || down > 0.15) continue;
      float t = abs(x - jag(from, uFlash.z) - side * down * (0.55 + 0.3 * n) - jag(down, uFlash.z + 5.0 + n) + jag(0.0, uFlash.z + 5.0 + n)) / px;
      line += (exp(-t * t / 1.6) * 1.7 + exp(-t * 0.22) * 0.16) * (1.0 - down / 0.15);
    }
    sky += BOLT * line * live;
  }
  return sky;
}
`,

  ground: /* glsl */ `
in vec3 vPos; in vec3 vNormal; in float vForest;
void main() {
  float d = length(vPos - vec3(0, uCam.y, 0)), ax = abs(vPos.x);
  vec2 w = vec2(vPos.x, vPos.z + uS);
  vec4 n1 = texture(uNoise, w / 32.0), n2 = texture(uNoise, w.yx / 8.0 + 0.3), n3 = texture(uNoise, w / 1.5);
  float near = exp(-d / 40.0);
  vec3 albedo = mix(vec3(0.052, 0.085, 0.026), vec3(0.105, 0.112, 0.045), smoothstep(0.35, 0.72, n1.b));
  albedo = mix(albedo, vec3(0.040, 0.034, 0.022), vForest * 0.75);
  albedo *= 0.55 + 0.90 * mix(n2.b, n3.b, 0.5 * near + 0.2);
  float verge = 1.0 - smoothstep(4.7, 5.5, ax + (n2.b - 0.5) * 1.1 + (n3.b - 0.5) * 0.5);
  albedo = mix(albedo, vec3(0.070, 0.060, 0.048) * (0.55 + 0.9 * n3.a), verge);
  vec2 slope = (n2.rg - 0.5) * 1.1 + (n3.rg - 0.5) * 0.9 * near;
  vec3 n = normalize(normalize(vNormal) + vec3(slope.x, 0, slope.y));
  float sh = sunlight(vPos, 0.0008);
  vec3 c = albedo * ((SUN * max(dot(n, uSun), 0.0) + SKY * 0.35) * (0.35 + 0.65 * sh) * 1.5 + SKY * (0.62 + 0.38 * n.y) * (1.0 - 0.5 * vForest)
    + headlights(vPos) * (0.40 + 0.25 * dot(n, normalize(vec3(0, 0.65, 0) - vPos))) + bolt(n));
  // flaques et boue du bas-côté, qui renvoient le ciel
  vec3 v = normalize(vPos - vec3(0, uCam.y, 0));
  float pool = smoothstep(0.56, 0.66, n2.b + 0.25 * (n1.b - 0.5)) * (1.0 - smoothstep(5.6, 8.0, ax)), fres = 0.04 + 0.96 * pow(1.0 - max(-v.y, 0.0), 5.0);
  c = mix(c, c * 0.5 + (HAZE * 1.2 + BOLT * uFlash.x * 0.5) * fres, pool * 0.8);
  color = vec4(encode(veil(c, d)), 1);
}`,

  road: /* glsl */ `
in vec3 vPos;
float band(float x, float a, float b) { float w = fwidth(x) * 0.75 + 0.004; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// impacts de gouttes : dans chaque case, un rond qui s'élargit puis s'éteint ; rend la pente
vec2 drops(vec2 w, float cell, float rate) {
  vec2 g = w / cell, id = floor(g), sum = vec2(0);
  float t = uTime * rate + hash(id) * 7.0, turn = floor(t), age = fract(t);
  vec2 v = (g - id - 0.5 - (vec2(hash(id + turn), hash(id + turn + 3.0)) - 0.5) * 0.5) * cell; float r = length(v), ring = r - age * cell * 0.45;
  return v / max(r, 1e-3) * sin(clamp(ring * 90.0 / cell * 0.16, -3.1416, 3.1416)) * exp(-ring * ring * 900.0) * (1.0 - age);
}
void main() {
  float x = vPos.x, ax = abs(x), s = vPos.z + uS, d = length(vPos - vec3(0, uCam.y, 0));
  vec2 w = vec2(x, s);
  vec4 grit = texture(uNoise, w / 2.0), mid = texture(uNoise, w / 4.0 + 0.17), wide = texture(uNoise, vec2(x / 8.0, s / 32.0));
  float near = exp(-d / 22.0);
  vec3 base = vec3(0.036, 0.037, 0.039) * (0.74 + 0.56 * mid.b) * (0.45 + 1.1 * mix(0.5, grit.a, 0.35 + 0.65 * near));
  float lane = min(abs(ax - 1.05), abs(ax - 2.55)), track = exp(-lane * lane / 0.12);
  float wear = smoothstep(0.10, 0.36, mid.b * 0.55 + grit.a * 0.45);
  float along = mod(s, 12.0), fw = fwidth(s) * 0.75 + 0.01;
  float dash = band(ax, -1.0, 0.075) * smoothstep(-fw, fw, along) * (1.0 - smoothstep(3.0 - fw, 3.0 + fw, along));
  float paint = max(dash, band(ax, 3.50, 3.65)) * wear * 0.94;
  float dust = smoothstep(3.7, 4.6, ax + (mid.b - 0.5) * 1.1 + (grit.b - 0.5) * 0.6);
  base = mix(base, vec3(0.055, 0.048, 0.038) * (0.6 + 0.8 * grit.a), dust * 0.7);
  base = mix(base, vec3(0.36, 0.37, 0.38), paint);
  // l'eau s'accumule dans les ornières et les creux
  float water = clamp(smoothstep(0.42, 0.66, wide.b * 0.55 + mid.b * 0.30 + track * 0.16) + 0.25 * track, 0.0, 1.0);
  vec2 splash = (drops(w, 0.32, 1.7) + drops(w + 0.17, 0.21, 2.3)) * exp(-d / 9.0) + (texture(uNoise, w / 1.0 + vec2(uTime * 0.13, uTime * 0.21)).rg - 0.5) * 0.10 * exp(-d / 30.0);
  vec2 slope = mix((grit.rg - 0.5) * 0.42 * near + (mid.rg - 0.5) * 0.10, splash * 0.30, water);
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y)), v = normalize(vPos - vec3(0, uCam.y, 0));
  base *= mix(1.0, 0.62, water);
  vec3 c = base * (SKY * 1.15 + SUN * 0.5 + headlights(vPos) * (0.30 + paint * (0.55 + d * 0.030)) + bolt(n));
  // reflet : le ciel clair dans l'axe de la route, les bois sombres de part et d'autre
  vec3 r = reflect(v, n); r.y = abs(r.y);
  float side = abs(r.x) / max(r.z, 0.05), trees = smoothstep(0.10, 0.55, side) * (1.0 - smoothstep(0.10, 0.34, r.y));
  vec3 seen = mix(HAZE * 1.85, vec3(0.030, 0.036, 0.046), 1.0 - exp(-r.y * 5.0));
  seen = mix(seen, HAZE * 0.42, trees * 0.8);
  float away = length(vec2(r.x / max(r.z, 0.05) - uFlash.y, (r.y - 0.30) * 0.8));
  seen += BOLT * uFlash.x * (0.35 + 1.3 * exp(-away * 5.0));
  float fres = 0.035 + 0.965 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
  c += seen * fres * mix(0.50, 1.25, water) * (1.0 - 0.45 * dust);
  float a = 1.0 - smoothstep(4.35, 4.70, ax + (mid.b - 0.5) * 0.5);
  color = vec4(encode(veil(c, d)), a);
}`,

  leaf: /* glsl */ `
// atlas de woodland.ts : à gauche la branche de sapin ; à droite les feuilles (en haut) et les herbes (en bas)
vec4 leaf(vec2 uv, vec3 n, out float thin) {
  thin = 0.0;
  if (uv.x > 1.5) return vec4(0.045, 0.034, 0.026, 1);
  vec4 t = texture(uLeaf, vec2(uv.x, 1.0 - uv.y));
  float light = t.r / max(t.a, 0.01);
  if (uv.x < 0.5) return vec4(mix(vec3(0.018, 0.034, 0.019), vec3(0.065, 0.105, 0.048), light), t.a);
  if (uv.y < 0.5) { thin = 1.0; return vec4(mix(vec3(0.042, 0.064, 0.018), vec3(0.135, 0.165, 0.058), light), t.a); }
  thin = 0.4;
  return vec4(mix(vec3(0.017, 0.032, 0.010), vec3(0.075, 0.115, 0.036), light), t.a);
}
`,

  leafLight: /* glsl */ `
vec3 leafLight(vec3 albedo, vec3 n, float ao, float sh, float thin) {
  vec3 lamps = headlights(gPos), flash = bolt(n);
  if (thin > 0.7) return albedo * ((SUN * sh * 0.8 + SKY * 1.25 + flash) * (0.25 + 0.75 * ao) + lamps * (0.10 + 0.60 * ao));
  float front = clamp(dot(n, normalize(vec3(0, 0.65, 0) - gPos)) * 0.6 + 0.4, 0.0, 1.0);
  return albedo * ((SUN * max(dot(n, uSun), 0.0) * sh * 1.6 + SKY * (0.72 + 0.62 * n.y) * 1.55 + flash * 1.3) * mix(0.28, 1.0, ao) + lamps * front * mix(0.25, 1.0, ao) * 1.3);
}
`,

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal;
void main() {
  vec3 n = normalize(vNormal), lamps = headlights(vPos);
  float d = length(vPos - vec3(0, uCam.y, 0));
  // balise : bande sombre en haut, catadioptre tourné vers la voiture
  vec3 albedo = mix(vec3(0.52), vec3(0.030), step(0.68, vLocal.y) * step(vLocal.y, 0.93));
  float gem = step(abs(vLocal.x), 0.034) * step(abs(vLocal.y - 0.82), 0.075) * step(vLocal.z, 0.0);
  vec3 c = albedo * (SUN * max(dot(n, uSun), 0.0) + SKY * (0.75 + 0.40 * n.y) + lamps * (0.15 + 0.50 * max(-n.z, 0.0)) + bolt(n));
  c = mix(c, (vPos.x > 0.0 ? vec3(1.0, 0.42, 0.06) : vec3(1.0, 0.90, 0.68)) * (0.25 + 1.6 * exp(-d / 60.0)), gem);
  color = vec4(encode(veil(c, d)), 1);
}`,
};
