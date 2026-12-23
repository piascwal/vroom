// Matières et lumière de la scène Lune (voir `Look` dans shaders.ts). Pas d'air : ni brume, ni bleu
// dans les ombres, un soleil rasant et un ciel noir en plein jour.
import type { Look } from '../shaders';
import { STARS } from './stars';

export const MOON_LOOK: Look = {
  light: /* glsl */ `
const vec3 SUN = vec3(2.55, 2.48, 2.37), SKY = vec3(0.040, 0.041, 0.046), HAZE = vec3(0);
const float HAZE_DIST = 1e6;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// La poussière lunaire renvoie la lumière sans s'assombrir vers le bord du disque (loi de
// Lommel-Seeliger) ; tools/paysages/lune.mjs emploie la même formule.
float dust(vec3 n, vec3 toEye) {
  float x = dot(n, uSun), a = max(0.5 * (x + sqrt(x * x + 0.0036)) - 0.004, 0.0), b = max(dot(n, toEye), 0.0);
  return 2.2 * a / (a + b + 0.35);
}
// petits cratères, un par case de cell mètres au plus : pente (xy) et clarté du fond (z)
vec3 pits(vec2 w, float cell, float share, float seed) {
  vec2 g = w / cell, id = floor(g); id.y = mod(id.y, 3072.0 / cell); id += seed;
  float blur = max(fwidth(w.x), fwidth(w.y)) / cell, seen = 1.0 - smoothstep(0.05, 0.22, blur);
  if (seen <= 0.0 || hash(id) > share) return vec3(0);
  float r = 0.10 + 0.19 * pow(hash(id + 3.7), 1.5); vec2 at = 0.5 + (vec2(hash(id + 7.1), hash(id + 9.3)) - 0.5) * (1.0 - 3.3 * r), v = (fract(g) - at) / r;
  float q = length(v); if (q >= 1.65) return vec3(0);
  float fresh = 0.35 + 0.65 * hash(id + 5.9);                       // les plus anciens sont émoussés
  float slope = q < 1.0 ? 1.15 * smoothstep(0.10, 0.75, q) * (1.0 - smoothstep(0.86, 1.0, q)) : -0.42 * smoothstep(1.0, 1.12, q) * (1.0 - smoothstep(1.12, 1.65, q));
  return vec3(v / max(q, 0.01) * slope * fresh, (smoothstep(0.80, 1.05, q) - smoothstep(1.05, 1.65, q)) * 0.5 * fresh) * seen;
}
vec3 regolith(vec2 w) {
  float a = texture(uNoise, w / 64.0).b, b = texture(uNoise, w.yx / 24.0 + 0.3).b;
  return mix(vec3(0.200, 0.194, 0.185), vec3(0.285, 0.277, 0.264), smoothstep(0.30, 0.70, a * 0.6 + b * 0.4));
}
`,

  sky: STARS + /* glsl */ `
vec3 skyColor(vec2 q, vec3 dir) {
  vec2 sphere = vec2(atan(dir.x, dir.z) + uHeading, asin(clamp(dir.y, -1.0, 1.0))); float px = uPixel / uCam.x;
  // voie lactée en travers du ciel, faite de deux bruits
  vec3 axis = normalize(vec3(0.55, 0.62, -0.56)), away = vec3(sin(sphere.x) * cos(sphere.y), sin(sphere.y), cos(sphere.x) * cos(sphere.y));
  float off = dot(away, axis), fine = texture(uNoise, sphere * vec2(1.2732, 1.7)).b * 0.6 + texture(uNoise, sphere * vec2(3.8197, 5.0)).b * 0.4, band = exp(-off * off * 26.0) * smoothstep(0.25, 0.80, fine);
  vec3 sky = vec3(0.0007, 0.0008, 0.0014) + vec3(0.016, 0.017, 0.024) * band;
  vec3 dots = stars(sphere, 0.0314159, 0.34, px, 1.0) * 1.5 + stars(sphere, 0.0125664, 0.10 + 0.3 * band, px, 40.0) * 0.7 + stars(sphere, 0.0062832, 0.05 + 0.45 * band, px, 90.0) * 0.28;
  sky += mix(vec3(dot(dots, vec3(0.3333))), dots, 0.45);
  // la Terre reste en vue : elle suit la route dans les virages, comme les planètes d'Espace
  float R = 0.088; vec2 e = (vec2(q.x - uView.z / uCam.x, q.y) - vec2(0.235, 0.145 + 0.20 * uCam.z / uCam.x)) / R; float r = length(e);
  sky += vec3(0.10, 0.22, 0.48) * exp(-max(r - 1.0, 0.0) * 5.0) * 0.10 * uPanoState.x;
  if (max(abs(e.x), abs(e.y)) < 1.08) {
    vec2 uv = vec2((e.x / 2.16 + 0.5) * 512.0 / 8192.0, (0.5 - e.y / 2.16) * 512.0 / 768.0);
    vec4 t = textureLod(uPano, uv, max(log2(px * 512.0 / (2.16 * R)), 0.0));
    vec3 c = t.rgb / max(t.a, 0.01); c = c * c * (0.3 * c + 0.7);
    sky = mix(sky, c * 2.1, t.a * uPanoState.x);
  }
  // montagnes à l'horizon : le bas de l'image, 11,25 degrés
  float el = atan(q.y, sqrt(1.0 + q.x * q.x));
  if (el < 0.19) {
    vec4 m = texture(uPano, vec2(sphere.x / 6.2831853 + 0.5, 1.0 - max(el, 0.0006) / 0.19635 / 3.0));
    vec3 c = m.rgb / max(m.a, 0.01); c = c * c * (0.3 * c + 0.7);
    // l'image a déjà la courbe de tons du moteur : on la retire
    c = (-(0.59 * c - 0.03) - sqrt(max((0.59 * c - 0.03) * (0.59 * c - 0.03) - 0.56 * (2.43 * c - 2.51) * c, 0.0))) / (2.0 * (2.43 * c - 2.51)) / 0.72;
    sky = mix(sky, c, m.a * uPanoState.x);
  }
  return sky;
}
`,

  ground: /* glsl */ `
in vec3 vPos; in vec3 vNormal; in float vForest;
void main() {
  vec3 to = vPos - vec3(0, uCam.y, 0); float d = length(to), ax = abs(vPos.x), near = exp(-d / 16.0);
  vec2 w = vec2(vPos.x, vPos.z + uS);
  vec4 n1 = texture(uNoise, w / 12.0), n2 = texture(uNoise, w.yx / 3.0), n3 = texture(uNoise, w / 0.75);
  vec3 p = pits(w, 24.0, 0.75, 1.0) * smoothstep(9.0, 16.0, ax) + pits(w + vec2(3.0, 5.0), 8.0, 0.70, 31.0) * smoothstep(6.0, 8.0, ax) + pits(w + vec2(1.3, 0.7), 3.0, 0.60, 57.0) * 0.9 + pits(w, 1.0, 0.50, 83.0) * 0.7;
  vec2 slope = p.xy + (n1.rg - 0.5) * 0.30 + (n2.rg - 0.5) * 0.45 * exp(-d / 90.0) + (n3.rg - 0.5) * 0.55 * near;
  vec3 n = normalize(normalize(vNormal) - vec3(slope.x, 0, slope.y));
  vec3 albedo = regolith(w) * (0.86 + 0.28 * n2.b) * (1.0 + 0.35 * p.z) * mix(1.0, 0.70 + 0.60 * n3.a, 0.3 + 0.7 * near);
  float sh = sunlight(vPos, 0.0012);
  vec3 c = albedo * (SUN * dust(n, -to / d) * sh + SKY * (0.7 + 0.3 * n.y));
  color = vec4(encode(c), 1);
}`,

  road: /* glsl */ `
in vec3 vPos;
void main() {
  float x = vPos.x, ax = abs(x), s = vPos.z + uS; vec3 to = vPos - vec3(0, uCam.y, 0); float d = length(to), near = exp(-d / 16.0);
  vec2 w = vec2(x, s);
  vec4 n1 = texture(uNoise, w / 12.0), n2 = texture(uNoise, w.yx / 3.0), n3 = texture(uNoise, w / 0.75);
  float sway = (texture(uNoise, vec2(0.37, s / 96.0)).b - 0.5) * 0.7 + (texture(uNoise, vec2(0.71, s / 32.0)).b - 0.5) * 0.08;
  // quatre ornières, deux par sens ; leur fond porte les chevrons des roues
  float side = sign(x), lane = ax - 2.0 + sway * side, rut = abs(lane) - 0.86, a = abs(rut), wx = fwidth(x) * 0.8;
  float inside = 1.0 - smoothstep(0.23 - wx, 0.27 + wx, a), lip = exp(-pow((a - 0.33) / 0.07, 2.0));
  float ph = (s + abs(rut) * 1.1 * side) / 0.24, fine = 1.0 - smoothstep(0.25, 0.7, fwidth(s) / 0.24), tread = (smoothstep(0.30, 0.42, abs(fract(ph) - 0.5)) - 0.35) * inside * fine;
  vec2 slope = (n1.rg - 0.5) * 0.12 + (n2.rg - 0.5) * 0.22 * exp(-d / 90.0) + (n3.rg - 0.5) * mix(0.50, 0.20, inside) * near;
  slope.x += sign(rut) * sign(lane) * side * 0.32 * smoothstep(0.13, 0.25, a) * (1.0 - smoothstep(0.27, 0.33, a));
  slope.x -= sign(rut) * sign(lane) * side * 0.28 * smoothstep(0.31, 0.38, a) * (1.0 - smoothstep(0.38, 0.52, a));
  slope.y += cos(ph * 6.2831853) * 0.55 * inside * fine * near;
  slope += pits(w + vec2(0.4, 0.2), 1.5, 0.35, 11.0).xy * 0.5 * (1.0 - smoothstep(0.62, 0.45, a));
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  // chemin tassé, plus sombre que la poussière vierge ; les bords s'y fondent
  float trod = 1.0 - smoothstep(3.5, 4.4, ax + (n1.b - 0.5) * 1.3);
  vec3 albedo = regolith(w) * mix(1.0, 0.45, trod) * mix(1.0, 0.76, inside) * (1.0 + 0.16 * lip) * (0.86 + 0.28 * n2.b) * (1.0 - 0.18 * tread) * mix(1.0, 0.70 + 0.60 * n3.a, 0.3 + 0.7 * near);
  float sh = sunlight(vPos, 0.0012);
  vec3 c = albedo * (SUN * dust(n, -to / d) * sh + SKY);
  color = vec4(encode(c), 1.0 - smoothstep(4.25, 4.70, ax + (n2.b - 0.5) * 0.5));
}`,

  solid: /* glsl */ `
uniform float uKind;
in vec3 vPos; in vec3 vNormal; in vec3 vLocal; flat in float vTag;
void main() {
  vec3 n = normalize(vNormal), to = vPos - vec3(0, uCam.y, 0); float d = length(to);
  vec3 m = pow(abs(n), vec3(4.0)); m /= m.x + m.y + m.z; vec3 q = vLocal * (0.25 + 0.2 * uKind) + vTag * 0.137;
  vec4 a = texture(uNoise, q.yz) * m.x + texture(uNoise, q.zx) * m.y + texture(uNoise, q.xy) * m.z;
  vec4 b = texture(uNoise, q.yz * 4.0) * m.x + texture(uNoise, q.zx * 4.0) * m.y + texture(uNoise, q.xy * 4.0) * m.z;
  n = normalize(n + vec3(a.r - 0.5, b.r - 0.5, a.g - 0.5) * 0.9);
  // poussière déposée sur le dessus
  vec3 albedo = mix(vec3(0.215, 0.208, 0.200) * (0.55 + 0.9 * b.b), vec3(0.250, 0.243, 0.232), smoothstep(0.55, 0.95, n.y) * 0.7);
  float sh = sunlight(vPos + normalize(vNormal) * 0.05, 0.0012);
  vec3 c = albedo * (SUN * dust(n, -to / d) * sh + SKY * (0.7 + 0.3 * n.y));
  color = vec4(encode(c), 1);
}`,
};
